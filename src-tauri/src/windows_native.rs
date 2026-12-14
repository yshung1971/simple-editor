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
            GetCursorPos, GetParent, GetSystemMenu, IsWindow, PostMessageW, RegisterClassExW,
            SendMessageW, SetForegroundWindow, SetWindowPos, ShowWindow, TrackPopupMenu,
            CREATESTRUCTW, CS_HREDRAW, CS_VREDRAW, HTBOTTOM, HTBOTTOMLEFT, HTBOTTOMRIGHT, HTLEFT,
            HTCAPTION, HTMAXBUTTON, HTRIGHT, HTTOP, HTTOPLEFT, HTTOPRIGHT, HWND_TOP, MA_ACTIVATE,
            SWP_ASYNCWINDOWPOS, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE, TPM_RETURNCMD,
            TPM_RIGHTBUTTON, WM_CLOSE, WM_CREATE, WM_DPICHANGED, WM_ENTERSIZEMOVE,
            WM_EXITSIZEMOVE, WM_MOUSEACTIVATE, WM_NCHITTEST, WM_NCLBUTTONDBLCLK,
            WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSELEAVE, WM_NCMOUSEMOVE, WM_NCRBUTTONUP,
            WM_RBUTTONUP, WM_SIZE, WM_SYSCOMMAND, WM_APP, WNDCLASSEXW, WS_CHILD,
            WS_CLIPSIBLINGS, WS_OVERLAPPED, WS_VISIBLE,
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
const WM_RESTORE_RESIZE_CHILD: u32 = WM_APP + 0x51;
const TITLEBAR_HEIGHT: u32 = 36;
const BUTTON_WIDTH: u32 = 38;
const COMPACT_BREAKPOINT: u32 = 540;
const COMPACT_BUTTON_WIDTH: u32 = 30;
const MAXIMIZE_RIGHT_INDEX: u32 = 1;

const EVENT_MOUSEENTER: &str = "simple-editor://snap/mouseenter";
const EVENT_MOUSELEAVE: &str = "simple-editor://snap/mouseleave";
const EVENT_CLICK: &str = "simple-editor://snap/click";
const EVENT_WINDOW_DRAG_DOUBLE_CLICK: &str = "simple-editor://window-drag/double-click";
const DRAG_REGION_CLASS_NAME: &str = "SimpleEditorDragRegion";

static SNAP_WINDOWS: LazyLock<Mutex<HashMap<isize, SnapState>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

struct SnapState {
    overlay: HWND,
    drag_region: HWND,
    manual_bounds: Option<(i32, i32, i32, i32)>,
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
            show_system_menu(hwnd as HWND);
        })
        .map_err(|error| error.to_string())
}

pub fn set_window_drag_region_bounds(
    window: &WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> Result<(), String> {
    let hwnd = window_hwnd(window)? as isize;

    window
        .run_on_main_thread(move || unsafe {
            let hwnd = hwnd as HWND;
            let state = SNAP_WINDOWS
                .lock()
                .expect("snap state poisoned")
                .get(&(hwnd as isize))
                .map(|state| (state.drag_region, state.resize_child));
            let Some((drag_region, resize_child)) = state else {
                return;
            };
            if IsWindow(drag_region) == 0 {
                return;
            }
            if width <= 0 || height <= 0 {
                ShowWindow(drag_region, SW_HIDE);
                return;
            }
            let insert_after = resize_child
                .filter(|child| IsWindow(*child) != 0)
                .unwrap_or(HWND_TOP);
            SetWindowPos(
                drag_region,
                insert_after,
                x,
                y,
                width,
                height,
                SWP_ASYNCWINDOWPOS | SWP_SHOWWINDOW,
            );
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
            let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
            if let Some(state) = states.get_mut(&(hwnd as isize)) {
                state.manual_bounds = Some((x, y, width, height));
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
    register_drag_region_class();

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
    let drag_region_class = wide_null(DRAG_REGION_CLASS_NAME);
    let drag_region = CreateWindowExW(
        0,
        drag_region_class.as_ptr(),
        drag_region_class.as_ptr(),
        WS_CHILD | WS_CLIPSIBLINGS,
        0,
        0,
        0,
        0,
        hwnd,
        std::ptr::null_mut(),
        module_instance(),
        std::ptr::null_mut(),
    );

    let mut states = SNAP_WINDOWS.lock().expect("snap state poisoned");
    if let Some(previous) = states.remove(&(hwnd as isize)) {
        RemoveWindowSubclass(hwnd, Some(parent_subclass_proc), SUBCLASS_ID);
        DestroyWindow(previous.overlay);
        DestroyWindow(previous.drag_region);
    }
    states.insert(
        hwnd as isize,
        SnapState {
            overlay,
            drag_region,
            manual_bounds: None,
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

unsafe fn register_drag_region_class() {
    let class_name = wide_null(DRAG_REGION_CLASS_NAME);
    let class = WNDCLASSEXW {
        cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
        style: CS_HREDRAW | CS_VREDRAW,
        lpfnWndProc: Some(drag_region_proc),
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance: module_instance(),
        hIcon: std::ptr::null_mut(),
        hCursor: std::ptr::null_mut(),
        hbrBackground: GetStockObject(NULL_BRUSH) as HBRUSH,
        lpszMenuName: std::ptr::null(),
        lpszClassName: class_name.as_ptr(),
        hIconSm: std::ptr::null_mut(),
    };
    RegisterClassExW(&class);
}

fn wide_null(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe fn module_instance() -> HINSTANCE {
    GetModuleHandleW(std::ptr::null())
}

unsafe fn update_overlay_position(hwnd: HWND) {
    let states = SNAP_WINDOWS.lock().expect("snap state poisoned");
    let Some(state) = states.get(&(hwnd as isize)) else {
        return;
    };

    let mut rect = std::mem::zeroed();
    if GetClientRect(hwnd, &mut rect) == 0 {
        return;
    }

    let (x, y, width, height) = if let Some(bounds) = state.manual_bounds {
        let width = bounds.2.min(rect.right).max(1);
        let height = bounds.3.min(rect.bottom).max(1);
        (
            bounds.0.clamp(0, rect.right - width),
            bounds.1.clamp(0, rect.bottom - height),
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

    SetWindowPos(
        state.overlay,
        HWND_TOP,
        x,
        y,
        width,
        height,
        SWP_ASYNCWINDOWPOS | SWP_SHOWWINDOW,
    );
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
        DestroyWindow(state.drag_region);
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

unsafe fn set_resize_child_visible(parent: HWND, visible: bool) {
    let child = SNAP_WINDOWS
        .lock()
        .expect("snap state poisoned")
        .get(&(parent as isize))
        .and_then(|state| state.resize_child);
    if let Some(child) = child {
        if IsWindow(child) != 0 {
            ShowWindow(
                child,
                if visible {
                    SW_SHOWNOACTIVATE
                } else {
                    SW_HIDE
                },
            );
        }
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
        WM_MOUSEACTIVATE => {
            SetForegroundWindow(hwnd);
            let _ = DefSubclassProc(hwnd, message, wparam, lparam);
            return MA_ACTIVATE as LRESULT;
        }
        WM_NCLBUTTONDOWN if is_resize_hit_test(wparam as u32) => {
            SetForegroundWindow(hwnd);
        }
        WM_ENTERSIZEMOVE => {
            SetForegroundWindow(hwnd);
            set_resize_child_visible(hwnd, false);
        }
        WM_RESTORE_RESIZE_CHILD => {
            set_resize_child_visible(hwnd, true);
            return 0;
        }
        WM_CLOSE => remove(hwnd),
        _ => {}
    }

    let result = DefSubclassProc(hwnd, message, wparam, lparam);
    if message == WM_EXITSIZEMOVE {
        PostMessageW(hwnd, WM_RESTORE_RESIZE_CHILD, 0, 0);
    }
    result
}

unsafe extern "system" fn resize_child_subclass_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _subclass_id: usize,
    _ref_data: usize,
) -> LRESULT {
    if message == WM_NCLBUTTONDOWN {
        let parent = GetParent(hwnd);
        if !parent.is_null() {
            SetForegroundWindow(parent);
        }
    }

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

fn is_resize_hit_test(hit_test: u32) -> bool {
    matches!(
        hit_test,
        HTLEFT
            | HTRIGHT
            | HTTOP
            | HTBOTTOM
            | HTTOPLEFT
            | HTTOPRIGHT
            | HTBOTTOMLEFT
            | HTBOTTOMRIGHT
    )
}

unsafe fn show_system_menu(hwnd: HWND) {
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
}

unsafe extern "system" fn drag_region_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let parent = GetParent(hwnd);
    match message {
        WM_NCHITTEST => return HTCAPTION as LRESULT,
        WM_NCLBUTTONDOWN if !parent.is_null() => {
            SetForegroundWindow(parent);
            PostMessageW(parent, WM_NCLBUTTONDOWN, wparam, lparam);
            return 0;
        }
        WM_NCLBUTTONDBLCLK if !parent.is_null() => {
            emit(parent, EVENT_WINDOW_DRAG_DOUBLE_CLICK);
            return 0;
        }
        WM_NCRBUTTONUP | WM_RBUTTONUP if !parent.is_null() => {
            show_system_menu(parent);
            return 0;
        }
        _ => {}
    }

    DefWindowProcW(hwnd, message, wparam, lparam)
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

    #[test]
    fn recognizes_all_resize_hit_tests() {
        for hit_test in [
            HTLEFT,
            HTRIGHT,
            HTTOP,
            HTBOTTOM,
            HTTOPLEFT,
            HTTOPRIGHT,
            HTBOTTOMLEFT,
            HTBOTTOMRIGHT,
        ] {
            assert!(is_resize_hit_test(hit_test));
        }
        assert!(!is_resize_hit_test(HTMAXBUTTON));
    }
}
