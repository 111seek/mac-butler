//! 通用工具：路径、目录体积统计、安全校验、shell 调用。

use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::process::Command;

/// window-vibrancy 给原生毛玻璃视图设置的标识。
pub(crate) const BLUR_VIEW_TAG: isize = 91376254;

/// 降低主窗口原生材质的覆盖度，让桌面透过毛玻璃显现。
#[tauri::command]
pub fn set_main_glass_transparency(window: tauri::WebviewWindow, transparency: u32) -> Result<(), String> {
    if window.label() != "main" {
        return Err("仅主窗口支持此透明度设置".into());
    }
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::NSWindow;
        let w = window.clone();
        let alpha = 1.0 - f64::from(transparency.min(90)) * 0.008;
        window.run_on_main_thread(move || {
            if let Ok(p) = w.ns_window() {
                // 窗口指针只在主线程回调内使用。
                let nsw = unsafe { &*p.cast::<NSWindow>() };
                if let Some(blur) = nsw.contentView().and_then(|v| v.viewWithTag(BLUR_VIEW_TAG)) {
                    blur.setAlphaValue(alpha);
                } else {
                    eprintln!("[main] 未找到原生毛玻璃视图");
                }
            }
        }).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 桌面上的窗口（集合 / 小组件 / 菜单栏面板）固定使用深色外观。
///
/// tao 的 `Window::set_theme` 在 macOS 上设置的是整个应用的 `NSApp.appearance`，
/// 主窗口切换白天 / 夜间时会连带把这里的 `NSVisualEffectView` 材质也变亮，
/// 而集合背景只有一层很淡的深色叠层，看起来就整块发白了。
/// 给窗口单独指定 `NSAppearanceNameDarkAqua` 可以覆盖应用级外观。
#[cfg(target_os = "macos")]
pub fn force_dark_appearance(w: &tauri::WebviewWindow) {
    use objc2_app_kit::{NSAppearance, NSAppearanceCustomization, NSAppearanceNameDarkAqua, NSWindow};
    let w2 = w.clone();
    let _ = w.run_on_main_thread(move || unsafe {
        let Ok(p) = w2.ns_window() else { return };
        let nsw: &NSWindow = &*(p as *const NSWindow);
        if let Some(app) = NSAppearance::appearanceNamed(&NSAppearanceNameDarkAqua) {
            nsw.setAppearance(Some(&app));
        }
    });
}

#[cfg(not(target_os = "macos"))]
pub fn force_dark_appearance(_w: &tauri::WebviewWindow) {}

pub fn home() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_else(|_| "/".into()))
}

/// 统计路径占用的磁盘空间（按实际分配块计算，不跟随符号链接）。
/// 遇到无权限的目录直接跳过；`limit` 用于限制遍历的条目数，避免卡死。
pub fn disk_usage(path: &Path) -> u64 {
    let mut total = 0u64;
    let mut stack = vec![path.to_path_buf()];
    let mut visited = 0usize;
    while let Some(p) = stack.pop() {
        visited += 1;
        if visited > 2_000_000 {
            break;
        }
        let Ok(meta) = fs::symlink_metadata(&p) else { continue };
        total += meta.blocks() * 512;
        if meta.is_dir() {
            if let Ok(rd) = fs::read_dir(&p) {
                for e in rd.flatten() {
                    stack.push(e.path());
                }
            }
        }
    }
    total
}

/// 判断目录是否可读（用于提示「完全磁盘访问权限」）。
pub fn readable(path: &Path) -> bool {
    fs::read_dir(path).is_ok()
}

/// 校验 `target` 必须位于 `roots` 中某个根目录之下（且不等于根本身），
/// 防止前端传入任意路径导致误删。
pub fn ensure_within(target: &Path, roots: &[PathBuf]) -> Result<PathBuf, String> {
    let canon = target
        .canonicalize()
        .map_err(|e| format!("路径无效 {}: {e}", target.display()))?;
    for r in roots {
        if let Ok(rc) = r.canonicalize() {
            if canon.starts_with(&rc) && canon != rc {
                return Ok(canon);
            }
        }
    }
    Err(format!("拒绝操作白名单之外的路径：{}", canon.display()))
}

pub fn run(cmd: &str, args: &[&str]) -> Result<String, String> {
    let out = Command::new(cmd)
        .args(args)
        .output()
        .map_err(|e| format!("执行 {cmd} 失败: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn modified_secs(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0)
}
