use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex},
};
use tauri::{Emitter, WebviewWindow};
use windows_sys::Win32::{
    Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, POINT, WPARAM},
    Graphics::Gdi::{GetStockObject, HBRUSH, NULL_BRUSH},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        HiDpi::GetDpiForWindow,
        Input::KeyboardAndMouse::{TrackMouseEvent, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT},
        WindowsAndMessaging::{
            CreateWindowExW, DefWindowProcW, DestroyWindow, FindWindowExW, GetClientRect,
            GetCursorPos, GetParent, GetSystemMenu, PostMessageW, RegisterClassExW, SendMessageW,
            SetForegroundWindow, SetWindowPos, TrackPopupMenu, CREATESTRUCTW, CS_HREDRAW,
            CS_VREDRAW, HTBOTTOM, HTMAXBUTTON, HTTOP, HWND_TOP, SWP_ASYNCWINDOWPOS,
            SWP_SHOWWINDOW, TPM_RETURNCMD, TPM_RIGHTBUTTON, WM_CLOSE, WM_CREATE, WM_DPICHANGED,
            WM_NCHITTEST, WM_NCLBUTTONDBLCLK, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSELEAVE,
            WM_NCMOUSEMOVE, WM_SIZE, WM_SYSCOMMAND, WNDCLASSEXW, WS_CHILD, WS_CLIPSIBLINGS,
            WS_OVERLAPPED, WS_VISIBLE,
        },
    },
};

const SNAP_CLASS: &[u16] = &[
    b'S' as u16,
    b'i' as u16,
    b'm' as u16,
    b'p' as u16,
    b'l' as u16,
    b'e' as u16,
    b'E' as u16,
    b'd' as u16,
    b'i' as u16,
    b't' as u16,
    b'o' as u16,
    b'r' as u16,
    b'S' as u16,
    b'n' as u16,
    b'a' as u16,
    b'p' as u16,
    0,
];
const RESIZE_CHILD_CLASS: &[u16] = &[
    b'T' as u16,
    b'A' as u16,
    b'U' as u16,
    b'R' as u16,
    b'I' as u16,
    b'_' as u16,
    b'D' as u16,
    b'R' as u16,
    b'A' as u16,
    b'G' as u16,
    b'_' as u16,
    b'R' as u16,
    b'E' as u16,
    b'S' as u16,
    b'I' as u16,
    b'Z' as u16,
    b'E' as u16,
    b'_' as u16,
    b'B' as u16,
    b'O' as u16,
    b'R' as u16,
    b'D' as u16,
    b'E' as u16,
    b'R' as u16,
    b'S' as u16,
    0,
];
const SUBCLASS_ID: usize = 0x7365_6469_746f_7201;
const RESIZE_CHILD_SUBCLASS_ID: usize = 0x7365_6469_746f_7202;
const TITLEBAR_HEIGHT: u32 = 36;
const BUTTON_WIDTH: u32 = 38;
const COMPACT_BREAKPOINT: u32 = 540;
const COMPACT_BUTTON_WIDTH: u32 = 30;
const MAXIMIZE_RIGHT_INDEX: u32 = 1;

const EVENT_MOUSEENTER: &str = "simple-editor://snap/mouseenter";
const EVENT_MOUSELEAVE: &str = "simple-editor://snap/mouseleave";
const EVENT_CLICK: &str = "simple-editor://snap/click";

static SNAP_WINDOWS: LazyLock<Mutex<HashMap<isize, SnapState>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct OverlayBounds {
    right_offset: i32,
    y: i32,
    width: i32,
    height: i32,
}

struct SnapState {
    overlay: HWND,
    manual_bounds: Option<OverlayBounds>,
    last_bounds: Option<(i32, i32, i32, i32)>,
    resize_child: Option<HWND>,
    hovering: bool,
    pressing: bool,
    emit: Box<dyn Fn(&'static str) + Send>,
}

unsafe impl Send for SnapState {}

pub fn install_snap_overlay(window: &WebviewWindow) -> Result<(), String> {
    let hwnd = window_hwnd(window)? as isize;
    let event_window = window.clone();

    window
        .run_on_main_thread(move || unsafe {
            install_hwnd(
                hwnd as HWND,
                Box::new(move |event| {
                    let _ = event_window.emit(event, ());
                }),
            );
        })
        .map_err(|error| error.to_string())
}

pub fn show_window_system_menu(window: &WebviewWindow) -> Result<(), String> {
    let hwnd = window_hwnd(window)? as isize;

    window
        .run_on_main_thread(move || unsafe {
            let hwnd = hwnd as HWND;
            let mut cursor = POINT { x: 0, y: 0 };
            if GetCursorPos(&mut cursor) == 0 {
                return;
            }

            let menu = GetSystemMenu(hwnd, 0);
            if menu.is_null() {
                return;
            }

            SetForegroundWindow(hwnd);
            let command = TrackPopupMenu(
                menu,
                TPM_RETURNCMD | TPM_RIGHTBUTTON,
                cursor.x,
                cursor.y,
                0,
                hwnd,
                std::ptr::null(),
            );
            if command != 0 {
                PostMessageW(hwnd, WM_SYSCOMMAND, command as WPARAM, 0);
            }
        })
        .map_err(|error| error.to_string())
}

pub fn set_snap_overlay_bounds(
    window: &WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> Result<(), String> {
    if width <= 0 || height <= 0 {
        return Err("Snap overlay bounds must be positive.".to_string());
    }
    let hwnd = window_hwnd(window)? as isize;

    window
        .run_on_main_thread(move || unsafe {
            let hwnd = hwnd as HWND;
            let mut client_rect = std::mem::zeroed();
            if GetClientRect(hwnd, &mut client_rect) == 0 {
                return;
            }

            let width = width.clamp(1, client_rect.right.max(1));
            let height = height.clamp(1, client_rect.bottom.max(1));
            let x = x.clamp(0, client_rect.right.saturating_sub(width));
            let y = y.clamp(0, client_rect.bottom.saturating_sub(height));
            let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
            if let Some(state) = states.get_mut(&(hwnd as isize)) {
                state.manual_bounds = Some(OverlayBounds {
                    right_offset: client_rect.right.saturating_sub(x + width),
                    y,
                    width,
                    height,
                });
            }
            drop(states);
            update_overlay_position(hwnd);
        })
        .map_err(|error| error.to_string())
}

fn window_hwnd(window: &impl HasWindowHandle) -> Result<HWND, String> {
    let handle = window
        .window_handle()
        .map_err(|error| error.to_string())?;
    match handle.as_raw() {
        RawWindowHandle::Win32(handle) => Ok(handle.hwnd.get() as HWND),
        _ => Err("The main window does not have a Win32 handle.".to_string()),
    }
}

unsafe fn install_hwnd(hwnd: HWND, emit: Box<dyn Fn(&'static str) + Send>) {
    register_class();

    let overlay = CreateWindowExW(
        0,
        SNAP_CLASS.as_ptr(),
        SNAP_CLASS.as_ptr(),
        WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_OVERLAPPED,
        0,
        0,
        0,
        0,
        hwnd,
        std::ptr::null_mut(),
        module_instance(),
        std::ptr::null_mut(),
    );
    if overlay.is_null() {
        return;
    }

    let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
    if let Some(previous) = states.remove(&(hwnd as isize)) {
        RemoveWindowSubclass(hwnd, Some(parent_subclass_proc), SUBCLASS_ID);
        DestroyWindow(previous.overlay);
    }
    states.insert(
        hwnd as isize,
        SnapState {
            overlay,
            manual_bounds: None,
            last_bounds: None,
            resize_child: None,
            hovering: false,
            pressing: false,
            emit,
        },
    );
    drop(states);

    SetWindowSubclass(hwnd, Some(parent_subclass_proc), SUBCLASS_ID, 0);
    attach_resize_child(hwnd);
    update_overlay_position(hwnd);
}

unsafe fn register_class() {
    let class = WNDCLASSEXW {
        cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
        style: CS_HREDRAW | CS_VREDRAW,
        lpfnWndProc: Some(overlay_proc),
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance: module_instance(),
        hIcon: std::ptr::null_mut(),
        hCursor: std::ptr::null_mut(),
        hbrBackground: GetStockObject(NULL_BRUSH) as HBRUSH,
        lpszMenuName: std::ptr::null(),
        lpszClassName: SNAP_CLASS.as_ptr(),
        hIconSm: std::ptr::null_mut(),
    };
    RegisterClassExW(&class);
}

unsafe fn module_instance() -> HINSTANCE {
    GetModuleHandleW(std::ptr::null())
}

unsafe fn update_overlay_position(hwnd: HWND) {
    let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
    let Some(state) = states.get_mut(&(hwnd as isize)) else {
        return;
    };

    let mut rect = std::mem::zeroed();
    if GetClientRect(hwnd, &mut rect) == 0 {
        return;
    }

    let (x, y, width, height) = if let Some(bounds) = state.manual_bounds {
        let width = bounds.width.min(rect.right.max(1)).max(1);
        let height = bounds.height.min(rect.bottom.max(1)).max(1);
        (
            rect.right
                .saturating_sub(bounds.right_offset)
                .saturating_sub(width)
                .clamp(0, rect.right.saturating_sub(width)),
            bounds
                .y
                .clamp(0, rect.bottom.saturating_sub(height)),
            width,
            height,
        )
    } else {
        let scale = GetDpiForWindow(hwnd) as u64;
        let compact = rect.right <= scaled(COMPACT_BREAKPOINT, scale);
        let button_width = scaled(
            if compact {
                COMPACT_BUTTON_WIDTH
            } else {
                BUTTON_WIDTH
            },
            scale,
        );
        (
            rect.right - button_width * (MAXIMIZE_RIGHT_INDEX as i32 + 1),
            0,
            button_width,
            scaled(TITLEBAR_HEIGHT, scale),
        )
    };

    let bounds = (x, y, width, height);
    if state.last_bounds == Some(bounds) {
        return;
    }

    SetWindowPos(
        state.overlay,
        HWND_TOP,
        x,
        y,
        width,
        height,
        SWP_ASYNCWINDOWPOS | SWP_SHOWWINDOW,
    );
    state.last_bounds = Some(bounds);
}

fn scaled(value: u32, dpi: u64) -> i32 {
    ((value as u64 * dpi + 48) / 96) as i32
}

unsafe fn remove(hwnd: HWND) {
    RemoveWindowSubclass(hwnd, Some(parent_subclass_proc), SUBCLASS_ID);
    if let Some(state) = SNAP_WINDOWS
        .lock()
        .expect("snap state poisoned")
        .remove(&(hwnd as isize))
    {
        DestroyWindow(state.overlay);
    }
}

unsafe fn attach_resize_child(parent: HWND) {
    {
        let states = SNAP_WINDOWS.lock().expect("snap state poisoned");
        if states
            .get(&(parent as isize))
            .is_none_or(|state| state.resize_child.is_some())
        {
            return;
        }
    }

    let child = FindWindowExW(
        parent,
        std::ptr::null_mut(),
        RESIZE_CHILD_CLASS.as_ptr(),
        std::ptr::null(),
    );
    if child.is_null() {
        return;
    }

    SetWindowSubclass(
        child,
        Some(resize_child_subclass_proc),
        RESIZE_CHILD_SUBCLASS_ID,
        0,
    );
    if let Some(state) = SNAP_WINDOWS
        .lock()
        .expect("snap state poisoned")
        .get_mut(&(parent as isize))
    {
        state.resize_child = Some(child);
    }
}

unsafe fn emit(hwnd: HWND, event: &'static str) {
    if let Some(state) = SNAP_WINDOWS
        .lock()
        .expect("snap state poisoned")
        .get(&(hwnd as isize))
    {
        (state.emit)(event);
    }
}

unsafe extern "system" fn parent_subclass_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _subclass_id: usize,
    _ref_data: usize,
) -> LRESULT {
    match message {
        WM_SIZE => {
            attach_resize_child(hwnd);
            update_overlay_position(hwnd);
        }
        WM_DPICHANGED => update_overlay_position(hwnd),
        WM_CLOSE => remove(hwnd),
        _ => {}
    }

    DefSubclassProc(hwnd, message, wparam, lparam)
}

unsafe extern "system" fn resize_child_subclass_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _subclass_id: usize,
    _ref_data: usize,
) -> LRESULT {
    if message == WM_NCLBUTTONDBLCLK && forwards_vertical_border_double_click(wparam as u32) {
        let parent = GetParent(hwnd);
        if !parent.is_null() {
            return SendMessageW(parent, message, wparam, lparam);
        }
    }

    DefSubclassProc(hwnd, message, wparam, lparam)
}

fn forwards_vertical_border_double_click(hit_test: u32) -> bool {
    hit_test == HTTOP || hit_test == HTBOTTOM
}

unsafe extern "system" fn overlay_proc(
    hwnd: HWND,
    message: u32,
    _wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match message {
        WM_CREATE => {
            if !(lparam as *const CREATESTRUCTW).is_null() {
                return 0;
            }
        }
        WM_NCHITTEST => return HTMAXBUTTON as LRESULT,
        WM_NCMOUSEMOVE => {
            if let Some(parent) = parent_for_overlay(hwnd) {
                let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
                if let Some(state) = states.get_mut(&(parent as isize)) {
                    if !state.hovering {
                        state.hovering = true;
                        drop(states);
                        emit(parent, EVENT_MOUSEENTER);
                    }
                }

                let mut track = TRACKMOUSEEVENT {
                    cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: hwnd,
                    dwHoverTime: 0,
                };
                TrackMouseEvent(&mut track);
            }
            return 0;
        }
        WM_NCMOUSELEAVE => {
            if let Some(parent) = parent_for_overlay(hwnd) {
                let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
                if let Some(state) = states.get_mut(&(parent as isize)) {
                    state.hovering = false;
                    state.pressing = false;
                }
                drop(states);
                emit(parent, EVENT_MOUSELEAVE);
            }
            return 0;
        }
        WM_NCLBUTTONDOWN => {
            if let Some(parent) = parent_for_overlay(hwnd) {
                let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
                if let Some(state) = states.get_mut(&(parent as isize)) {
                    state.pressing = true;
                }
            }
            return 0;
        }
        WM_NCLBUTTONUP => {
            if let Some(parent) = parent_for_overlay(hwnd) {
                let click = {
                    let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
                    states
                        .get_mut(&(parent as isize))
                        .map(|state| {
                            let click = state.pressing;
                            state.pressing = false;
                            click
                        })
                        .unwrap_or(false)
                };
                if click {
                    emit(parent, EVENT_CLICK);
                }
            }
            return 0;
        }
        _ => {}
    }

    DefWindowProcW(hwnd, message, _wparam, lparam)
}

unsafe fn parent_for_overlay(overlay: HWND) -> Option<HWND> {
    let states = SNAP_WINDOWS.lock().expect("snap state poisoned");
    states
        .iter()
        .find_map(|(parent, state)| (state.overlay == overlay).then_some(*parent as HWND))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forwards_vertical_edge_double_clicks_to_the_parent_window() {
        assert!(forwards_vertical_border_double_click(HTTOP));
        assert!(forwards_vertical_border_double_click(HTBOTTOM));
        assert!(!forwards_vertical_border_double_click(HTMAXBUTTON));
    }
}
