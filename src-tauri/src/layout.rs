//! Windows keyboard layouts: which are installed, and switching after wrongly typed text was converted.

#[cfg(windows)]
fn installed() -> Vec<(&'static str, windows_sys::Win32::UI::Input::KeyboardAndMouse::HKL)> {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetKeyboardLayoutList;
    let mut list = [std::ptr::null_mut(); 32];
    let n = unsafe { GetKeyboardLayoutList(list.len() as i32, list.as_mut_ptr()) }.max(0) as usize;
    list[..n.min(list.len())]
        .iter()
        .filter_map(|&h| {
            // the low word is the language id, its low 10 bits the primary language
            let lang = match (h as usize) & 0x3ff {
                0x09 => "en",
                0x19 => "ru",
                0x22 => "uk",
                _ => return None,
            };
            Some((lang, h))
        })
        .collect()
}

#[tauri::command]
pub fn layout_list() -> Vec<&'static str> {
    #[cfg(windows)]
    return installed().into_iter().map(|x| x.0).collect();
    #[cfg(not(windows))]
    Vec::new()
}

/// Switches the window that has the keyboard to the layout of that language, when it is installed.
#[tauri::command]
pub fn layout_set(lang: String) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetGUIThreadInfo, PostMessageW, GUITHREADINFO, WM_INPUTLANGCHANGEREQUEST,
        };
        let Some((_, hkl)) = installed().into_iter().find(|x| x.0 == lang) else { return };
        unsafe {
            // the focused window belongs to the webview process, not to ours
            let mut info: GUITHREADINFO = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
            let mut target = GetForegroundWindow();
            if GetGUIThreadInfo(0, &mut info) != 0 && !info.hwndFocus.is_null() {
                target = info.hwndFocus;
            }
            PostMessageW(target, WM_INPUTLANGCHANGEREQUEST, 0, hkl as isize);
        }
    }
    #[cfg(not(windows))]
    let _ = lang;
}

// Five presses of Shift in a row open the Windows "Sticky Keys" question, and a few double taps are that many.
// While our window has the keyboard the shortcut is off (as games do it): in memory only, never written to the profile.
#[cfg(windows)]
static STICKY: std::sync::Mutex<Option<u32>> = std::sync::Mutex::new(None);

#[cfg(windows)]
fn sticky_keys(on: bool) {
    use windows_sys::Win32::UI::Accessibility::{SKF_CONFIRMHOTKEY, SKF_HOTKEYACTIVE, SKF_STICKYKEYSON, STICKYKEYS};
    use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETSTICKYKEYS, SPI_SETSTICKYKEYS};
    let mut saved = STICKY.lock().unwrap_or_else(|e| e.into_inner());
    let size = std::mem::size_of::<STICKYKEYS>() as u32;
    let mut sk = STICKYKEYS { cbSize: size, dwFlags: 0 };
    let ptr = &mut sk as *mut STICKYKEYS as *mut core::ffi::c_void;
    if unsafe { SystemParametersInfoW(SPI_GETSTICKYKEYS, size, ptr, 0) } == 0 {
        return;
    }
    if on {
        // somebody who uses Sticky Keys keeps everything as it is
        if saved.is_some() || sk.dwFlags & SKF_STICKYKEYSON != 0 || sk.dwFlags & SKF_HOTKEYACTIVE == 0 {
            return;
        }
        *saved = Some(sk.dwFlags);
        sk.dwFlags &= !(SKF_HOTKEYACTIVE | SKF_CONFIRMHOTKEY);
    } else {
        let Some(flags) = saved.take() else { return };
        sk.dwFlags = flags;
    }
    // a fresh pointer: the one above was taken before the flags were changed
    unsafe { SystemParametersInfoW(SPI_SETSTICKYKEYS, size, &mut sk as *mut STICKYKEYS as *mut core::ffi::c_void, 0) };
}

/// `on`: keep the Sticky Keys shortcut from opening; off: put the user's setting back.
#[tauri::command]
pub fn sticky_guard(on: bool) {
    #[cfg(windows)]
    sticky_keys(on);
    #[cfg(not(windows))]
    let _ = on;
}
