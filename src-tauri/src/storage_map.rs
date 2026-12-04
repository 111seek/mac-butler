//! 只读的启动盘数据卷空间统计，不跟随链接或跨卷。
use serde::Serialize;
use std::{
    collections::HashSet,
    fs::{self, ReadDir},
    io,
    os::unix::fs::MetadataExt,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use tauri::ipc::Channel;

const VISIBLE_DEPTH: usize = 3;
static SCANNING: AtomicBool = AtomicBool::new(false);

#[derive(Serialize)]
pub struct Node {
    name: String,
    size: u64,
    children: Vec<Node>,
}

#[derive(Serialize)]
pub struct StorageMap {
    root: Node,
    visited: u64,
    denied: u64,
    errors: u64,
}

#[derive(Clone, Copy, Default, Serialize)]
pub struct ScanProgress {
    visited: u64,
    bytes: u64,
}

struct Frame {
    entries: ReadDir,
    name: Option<String>,
    bytes: u64,
    children: Vec<Node>,
}

fn count_error(error: &io::Error, denied: &mut u64, other: &mut u64) {
    if error.kind() == io::ErrorKind::PermissionDenied {
        *denied += 1;
    } else {
        *other += 1;
    }
}

fn scan_volume(root: &Path, mut report: impl FnMut(ScanProgress)) -> io::Result<StorageMap> {
    let meta = fs::symlink_metadata(root)?;
    let dev = meta.dev();
    let mut frames = vec![Frame { entries: fs::read_dir(root)?, name: None, bytes: 0, children: Vec::new() }];
    let mut links = HashSet::new();
    let (mut denied, mut errors) = (0, 0);
    let mut progress = ScanProgress::default();
    let mut last_report = Instant::now();
    // 深度只限制地图显示。所有可访问条目都计入所属目录，不在内存中保留深层节点。
    loop {
        let visible = frames.len() <= VISIBLE_DEPTH;
        let parent = frames.last_mut().unwrap();
        match parent.entries.next() {
            Some(entry) => {
                progress.visited += 1;
                if progress.visited % 256 == 0 && last_report.elapsed() >= Duration::from_millis(350) {
                    report(progress);
                    last_report = Instant::now();
                }
                let (entry, meta) = match entry.and_then(|e| fs::symlink_metadata(e.path()).map(|m| (e, m))) {
                    Ok(info) => info,
                    Err(error) => { count_error(&error, &mut denied, &mut errors); continue; }
                };
                if meta.dev() != dev || meta.is_symlink() { continue; }
                if !meta.is_dir() && meta.nlink() > 1 && !links.insert(meta.ino()) { continue; }

                let bytes = meta.blocks().saturating_mul(512);
                progress.bytes = progress.bytes.saturating_add(bytes);
                let name = visible.then(|| entry.file_name().to_string_lossy().into_owned());
                if meta.is_dir() {
                    match fs::read_dir(entry.path()) {
                        Ok(entries) => {
                            frames.push(Frame { entries, name, bytes, children: Vec::new() });
                            continue;
                        }
                        Err(error) => count_error(&error, &mut denied, &mut errors),
                    }
                }
                parent.bytes = parent.bytes.saturating_add(bytes);
                if let Some(name) = name.filter(|_| bytes > 0) {
                    parent.children.push(Node { name, size: bytes, children: Vec::new() });
                }
            }
            None => {
                let Frame { name, bytes, mut children, .. } = frames.pop().unwrap();
                let Some(parent) = frames.last_mut() else {
                    sort_children(&mut children);
                    return Ok(StorageMap {
                        root: Node { name: "启动盘数据卷".into(), size: bytes, children },
                        visited: progress.visited,
                        denied,
                        errors,
                    });
                };
                parent.bytes = parent.bytes.saturating_add(bytes);
                if let Some(name) = name.filter(|_| bytes > 0) {
                    sort_children(&mut children);
                    parent.children.push(Node { name, size: bytes, children });
                }
            }
        }
    }
}

fn sort_children(children: &mut Vec<Node>) {
    children.sort_unstable_by(|a, b| b.size.cmp(&a.size).then_with(|| a.name.cmp(&b.name)));
    if children.len() > 12 {
        let size = children.drain(12..).fold(0u64, |sum, node| sum.saturating_add(node.size));
        children.push(Node { name: "其他项目".into(), size, children: Vec::new() });
    }
}

#[tauri::command]
pub async fn scan_storage_map(on_progress: Channel<ScanProgress>) -> Result<StorageMap, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if SCANNING.swap(true, Ordering::AcqRel) {
            return Err("已有磁盘统计正在后台进行，请稍后重试。".into());
        }
        struct ScanGuard;
        impl Drop for ScanGuard {
            fn drop(&mut self) { SCANNING.store(false, Ordering::Release); }
        }
        let _guard = ScanGuard;
        let root = if cfg!(target_os = "macos") { Path::new("/System/Volumes/Data") } else { Path::new("/") };
        scan_volume(root, |progress| { let _ = on_progress.send(progress); }).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;

    #[test]
    fn totals_hidden_descendants_once_without_following_symlinks() {
        let root = std::env::temp_dir().join(format!("mac-butler-map-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        struct Cleanup<'a>(&'a Path);
        impl Drop for Cleanup<'_> {
            fn drop(&mut self) { let _ = fs::remove_dir_all(self.0); }
        }
        let _cleanup = Cleanup(&root);
        let dirs = ["a", "a/b", "a/b/c", "a/b/c/d"];
        for dir in dirs { fs::create_dir(root.join(dir)).unwrap(); }
        let file = root.join("a/b/c/d/file");
        fs::write(&file, vec![0x61; 8192]).unwrap();
        fs::hard_link(&file, root.join("a/b/c/d/alias")).unwrap();
        symlink(&root, root.join("a/b/c/d/loop")).unwrap();

        let blocks = |p: &Path| fs::symlink_metadata(p).unwrap().blocks() * 512;
        let scanned = scan_volume(&root, |_| {}).unwrap();
        assert_eq!(scanned.visited, 7);
        assert_eq!((scanned.denied, scanned.errors), (0, 0));
        assert_eq!(scanned.root.size, dirs.iter().map(|d| blocks(&root.join(d))).sum::<u64>() + blocks(&file));
        let hidden_parent = &scanned.root.children[0].children[0].children[0];
        assert!(hidden_parent.children.is_empty());
        assert_eq!(hidden_parent.size, blocks(&root.join("a/b/c")) + blocks(&root.join("a/b/c/d")) + blocks(&file));
    }
}
