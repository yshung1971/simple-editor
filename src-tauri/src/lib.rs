use base64::Engine as _;
use chardetng::EncodingDetector;
use encoding_rs::{Encoding, UTF_16BE, UTF_16LE, UTF_8};
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

#[cfg(windows)]
mod windows_native;

const MAX_FILE_SIZE: u64 = 32 * 1024 * 1024;
const MAX_MARKDOWN_IMAGE_SIZE: u64 = 16 * 1024 * 1024;
const APP_IDENTIFIER: &str = "com.yshung.simpleeditor";
const SINGLE_INSTANCE_FILES_EVENT: &str = "single-instance-files-pending";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TextFilePayload {
    path: String,
    name: String,
    content: String,
    encoding: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SystemFontInfo {
    family: String,
    monospace: bool,
}

#[derive(Default)]
struct PendingInstanceFiles(Mutex<Vec<String>>);

#[derive(Clone, Debug, PartialEq, Eq)]
enum TextEncoding {
    Utf8,
    Utf8Bom,
    Utf16Le,
    Utf16Be,
    Utf32Le,
    Utf32Be,
    Legacy(String),
}

impl TextEncoding {
    fn label(&self) -> &str {
        match self {
            Self::Utf8 => "UTF-8",
            Self::Utf8Bom => "UTF-8 with BOM",
            Self::Utf16Le => "UTF-16 LE",
            Self::Utf16Be => "UTF-16 BE",
            Self::Utf32Le => "UTF-32 LE",
            Self::Utf32Be => "UTF-32 BE",
            Self::Legacy(label) => label,
        }
    }

    fn from_label(label: &str) -> Result<Self, String> {
        let normalized = label.trim().to_ascii_lowercase();
        match normalized.replace('_', "-").as_str() {
            "" | "utf-8" | "utf8" => return Ok(Self::Utf8),
            "utf-8 with bom" | "utf-8-bom" | "utf8-bom" => {
                return Ok(Self::Utf8Bom);
            }
            "utf-16 le" | "utf-16-le" | "utf-16le" => return Ok(Self::Utf16Le),
            "utf-16 be" | "utf-16-be" | "utf-16be" => return Ok(Self::Utf16Be),
            "utf-32 le" | "utf-32-le" | "utf-32le" => return Ok(Self::Utf32Le),
            "utf-32 be" | "utf-32-be" | "utf-32be" => return Ok(Self::Utf32Be),
            "ansi" | "cp1252" | "windows1252" => {
                return Ok(Self::Legacy("windows-1252".to_string()));
            }
            _ => {}
        }

        Encoding::for_label(label.as_bytes())
            .map(Self::from_encoding)
            .ok_or_else(|| format!("Unsupported text encoding: {label}"))
    }

    fn from_encoding(encoding: &'static Encoding) -> Self {
        if encoding == UTF_8 {
            Self::Utf8
        } else if encoding == UTF_16LE {
            Self::Utf16Le
        } else if encoding == UTF_16BE {
            Self::Utf16Be
        } else {
            Self::Legacy(encoding.name().to_string())
        }
    }

    fn encode(&self, content: &str) -> Result<Vec<u8>, String> {
        match self {
            Self::Utf8 => Ok(content.as_bytes().to_vec()),
            Self::Utf8Bom => {
                let mut bytes = vec![0xEF, 0xBB, 0xBF];
                bytes.extend_from_slice(content.as_bytes());
                Ok(bytes)
            }
            Self::Utf16Le => Ok(encode_utf16(content, true)),
            Self::Utf16Be => Ok(encode_utf16(content, false)),
            Self::Utf32Le => encode_utf32(content, true),
            Self::Utf32Be => encode_utf32(content, false),
            Self::Legacy(label) => {
                let encoding = Encoding::for_label(label.as_bytes())
                    .ok_or_else(|| format!("Unsupported text encoding: {label}"))?;
                let (bytes, _, had_errors) = encoding.encode(content);
                if had_errors {
                    return Err(format!(
                        "The edited text contains characters that cannot be represented as {label}"
                    ));
                }
                Ok(bytes.into_owned())
            }
        }
    }
}

fn command_error(context: &str, error: impl std::fmt::Display) -> String {
    format!("{context}: {error}")
}

fn encode_utf16(content: &str, little_endian: bool) -> Vec<u8> {
    let mut bytes = if little_endian {
        vec![0xFF, 0xFE]
    } else {
        vec![0xFE, 0xFF]
    };
    for unit in content.encode_utf16() {
        let encoded = if little_endian {
            unit.to_le_bytes()
        } else {
            unit.to_be_bytes()
        };
        bytes.extend_from_slice(&encoded);
    }
    bytes
}

fn encode_utf32(content: &str, little_endian: bool) -> Result<Vec<u8>, String> {
    let mut bytes = if little_endian {
        vec![0xFF, 0xFE, 0x00, 0x00]
    } else {
        vec![0x00, 0x00, 0xFE, 0xFF]
    };
    for character in content.chars() {
        let codepoint = u32::from(character);
        let encoded = if little_endian {
            codepoint.to_le_bytes()
        } else {
            codepoint.to_be_bytes()
        };
        bytes.extend_from_slice(&encoded);
    }
    Ok(bytes)
}

fn decode_utf16(bytes: &[u8], little_endian: bool) -> Result<String, String> {
    if bytes.len() % 2 != 0 {
        return Err("The UTF-16 file contains an incomplete code unit".to_string());
    }
    let units = bytes
        .chunks_exact(2)
        .map(|chunk| {
            if little_endian {
                u16::from_le_bytes([chunk[0], chunk[1]])
            } else {
                u16::from_be_bytes([chunk[0], chunk[1]])
            }
        })
        .collect::<Vec<_>>();
    String::from_utf16(&units).map_err(|error| format!("Invalid UTF-16 text: {error}"))
}

fn decode_utf32(bytes: &[u8], little_endian: bool) -> Result<String, String> {
    if bytes.len() % 4 != 0 {
        return Err("The UTF-32 file contains an incomplete code point".to_string());
    }
    let mut content = String::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(4) {
        let codepoint = if little_endian {
            u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]])
        } else {
            u32::from_be_bytes([chunk[0], chunk[1], chunk[2], chunk[3]])
        };
        let character = char::from_u32(codepoint)
            .ok_or_else(|| format!("Invalid UTF-32 code point: U+{codepoint:04X}"))?;
        content.push(character);
    }
    Ok(content)
}

fn zero_byte_ratio(bytes: &[u8], residue: usize) -> f32 {
    let mut total = 0;
    let mut zeroes = 0;
    for byte in bytes.iter().skip(residue).step_by(4) {
        total += 1;
        if *byte == 0 {
            zeroes += 1;
        }
    }
    if total == 0 {
        return 0.0;
    }
    zeroes as f32 / total as f32
}

fn looks_like_utf16(bytes: &[u8], little_endian: bool) -> bool {
    if bytes.len() < 8 || bytes.len() % 2 != 0 {
        return false;
    }
    let start = if little_endian { 1 } else { 0 };
    let mut zero_count = 0;
    for index in (start..bytes.len()).step_by(2) {
        if bytes[index] == 0 {
            zero_count += 1;
        }
    }
    let high_byte_count = bytes.len() / 2;
    zero_count * 2 >= high_byte_count
}

fn looks_like_utf32(bytes: &[u8], little_endian: bool) -> bool {
    if bytes.len() < 16 || bytes.len() % 4 != 0 {
        return false;
    }
    if little_endian {
        zero_byte_ratio(bytes, 1) > 0.8
            && zero_byte_ratio(bytes, 2) > 0.8
            && zero_byte_ratio(bytes, 3) > 0.8
    } else {
        zero_byte_ratio(bytes, 0) > 0.8
            && zero_byte_ratio(bytes, 1) > 0.8
            && zero_byte_ratio(bytes, 2) > 0.8
    }
}

fn decode_text_bytes(bytes: &[u8]) -> Result<(String, TextEncoding), String> {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8(bytes[3..].to_vec())
            .map(|content| (content, TextEncoding::Utf8Bom))
            .map_err(|error| format!("Invalid UTF-8 text: {error}"));
    }
    if bytes.starts_with(&[0xFF, 0xFE, 0x00, 0x00]) {
        return decode_utf32(&bytes[4..], true).map(|text| (text, TextEncoding::Utf32Le));
    }
    if bytes.starts_with(&[0x00, 0x00, 0xFE, 0xFF]) {
        return decode_utf32(&bytes[4..], false).map(|text| (text, TextEncoding::Utf32Be));
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        return decode_utf16(&bytes[2..], true).map(|text| (text, TextEncoding::Utf16Le));
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        return decode_utf16(&bytes[2..], false).map(|text| (text, TextEncoding::Utf16Be));
    }
    if looks_like_utf32(bytes, true) {
        return decode_utf32(bytes, true).map(|text| (text, TextEncoding::Utf32Le));
    }
    if looks_like_utf32(bytes, false) {
        return decode_utf32(bytes, false).map(|text| (text, TextEncoding::Utf32Be));
    }
    if looks_like_utf16(bytes, true) {
        return decode_utf16(bytes, true).map(|text| (text, TextEncoding::Utf16Le));
    }
    if looks_like_utf16(bytes, false) {
        return decode_utf16(bytes, false).map(|text| (text, TextEncoding::Utf16Be));
    }
    if let Ok(content) = std::str::from_utf8(bytes) {
        return Ok((content.to_string(), TextEncoding::Utf8));
    }

    let mut detector = EncodingDetector::new();
    detector.feed(bytes, true);
    let encoding = detector.guess(None, true);
    let (content, had_errors) = encoding.decode_without_bom_handling(bytes);
    if !had_errors {
        return Ok((content.into_owned(), TextEncoding::from_encoding(encoding)));
    }

    let (content, _) = encoding_rs::WINDOWS_1252.decode_without_bom_handling(bytes);
    Ok((
        content.into_owned(),
        TextEncoding::Legacy("windows-1252".to_string()),
    ))
}

fn atomic_write_bytes(path: &Path, content: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("Could not resolve parent folder for {}", path.display()))?;
    fs::create_dir_all(parent)
        .map_err(|error| command_error("Could not create destination folder", error))?;

    let mut temp =
        tempfile::NamedTempFile::new_in(parent).map_err(|error| {
            command_error("Could not create temporary file", error)
        })?;
    if let Ok(metadata) = fs::metadata(path) {
        temp.as_file()
            .set_permissions(metadata.permissions())
            .map_err(|error| {
                command_error("Could not preserve file permissions", error)
            })?;
    }
    temp.write_all(content)
        .map_err(|error| command_error("Could not write temporary file", error))?;
    temp.as_file()
        .sync_all()
        .map_err(|error| command_error("Could not flush temporary file", error))?;
    temp.persist(path)
        .map_err(|error| command_error("Could not replace text file", error.error))?;
    Ok(())
}

fn atomic_write_text(path: &Path, content: &str) -> Result<(), String> {
    atomic_write_bytes(path, content.as_bytes())
}

fn single_instance_enabled() -> bool {
    let Some(app_data) = std::env::var_os("APPDATA") else {
        return false;
    };
    let settings_path = PathBuf::from(app_data)
        .join(APP_IDENTIFIER)
        .join("settings.json");
    let Ok(content) = fs::read_to_string(settings_path) else {
        return false;
    };
    let Ok(settings) = serde_json::from_str::<serde_json::Value>(&content) else {
        return false;
    };

    settings
        .pointer("/behavior/instanceMode")
        .and_then(serde_json::Value::as_str)
        == Some("single")
}

fn canonical_file_arguments<I>(arguments: I, cwd: Option<&Path>) -> Vec<String>
where
    I: IntoIterator<Item = String>,
{
    arguments
        .into_iter()
        .filter(|argument| !argument.starts_with('-'))
        .filter_map(|argument| {
            let path = PathBuf::from(argument);
            let candidate = if path.is_absolute() {
                path
            } else if let Some(cwd) = cwd {
                cwd.join(path)
            } else {
                path
            };
            let canonical = fs::canonicalize(candidate).ok()?;
            canonical
                .is_file()
                .then(|| canonical.to_string_lossy().into_owned())
        })
        .collect()
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(windows)]
fn configure_webview2(webview: &tauri::webview::PlatformWebview) -> windows_core::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows_core::Interface;

    unsafe {
        let core_webview = webview.controller().CoreWebView2()?;
        let settings = core_webview.Settings()?;
        settings
            .cast::<ICoreWebView2Settings3>()?
            .SetAreBrowserAcceleratorKeysEnabled(false)
    }
}

fn queue_instance_files(app: &AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }

    if let Ok(mut pending) = app.state::<PendingInstanceFiles>().0.lock() {
        pending.extend(paths);
    }
    let _ = app.emit(SINGLE_INSTANCE_FILES_EVENT, ());
}

fn session_path(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| command_error("Could not resolve app data directory", error))?;
    fs::create_dir_all(&directory)
        .map_err(|error| command_error("Could not create app data directory", error))?;
    Ok(directory.join("workspace-session.json"))
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| command_error("Could not resolve app data directory", error))?;
    fs::create_dir_all(&directory)
        .map_err(|error| command_error("Could not create app data directory", error))?;
    Ok(directory.join("settings.json"))
}

fn read_text_file_sync(path: String) -> Result<TextFilePayload, String> {
    let canonical = fs::canonicalize(&path)
        .map_err(|error| command_error(&format!("Could not access {path}"), error))?;
    let metadata = fs::metadata(&canonical)
        .map_err(|error| command_error(&format!("Could not inspect {path}"), error))?;

    if !metadata.is_file() {
        return Err(format!("{path} is not a regular file"));
    }
    if metadata.len() > MAX_FILE_SIZE {
        return Err(format!(
            "{} is larger than the {} MB text-file limit",
            canonical.display(),
            MAX_FILE_SIZE / 1024 / 1024
        ));
    }

    let bytes = fs::read(&canonical)
        .map_err(|error| command_error("Could not read text file", error))?;
    let (content, encoding) = decode_text_bytes(&bytes)
        .map_err(|error| command_error("Could not decode text file", error))?;
    let name = canonical
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("untitled")
        .to_string();

    Ok(TextFilePayload {
        path: canonical.to_string_lossy().into_owned(),
        name,
        content,
        encoding: encoding.label().to_string(),
    })
}

#[tauri::command]
async fn read_text_file(path: String) -> Result<TextFilePayload, String> {
    tauri::async_runtime::spawn_blocking(move || read_text_file_sync(path))
        .await
        .map_err(|error| command_error("Could not read text file", error))?
}

#[tauri::command]
fn write_text_file(path: String, content: String, encoding: String) -> Result<(), String> {
    let target = Path::new(&path);
    let encoding = TextEncoding::from_label(&encoding)?;
    let bytes = encoding.encode(&content)?;
    atomic_write_bytes(target, &bytes)
        .map_err(|error| command_error("Could not write text file", error))
}

#[tauri::command]
fn list_system_fonts() -> Result<Vec<SystemFontInfo>, String> {
    #[cfg(windows)]
    {
        windows_native::list_system_fonts()
    }

    #[cfg(not(windows))]
    {
        Err("System font enumeration is only implemented on Windows.".to_string())
    }
}

fn markdown_image_mime(path: &Path) -> Option<&'static str> {
    match path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "avif" => Some("image/avif"),
        "bmp" => Some("image/bmp"),
        "gif" => Some("image/gif"),
        "ico" => Some("image/x-icon"),
        "jpeg" | "jpg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "svg" => Some("image/svg+xml"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

fn markdown_image_root(markdown: &Path) -> Result<PathBuf, String> {
    let start = markdown
        .parent()
        .ok_or_else(|| "Could not resolve the Markdown file folder".to_string())?;
    let mut current = start;
    loop {
        if current.join(".git").exists() {
            return Ok(current.to_path_buf());
        }
        let Some(parent) = current.parent() else {
            return Ok(start.to_path_buf());
        };
        current = parent;
    }
}

#[tauri::command]
fn read_markdown_image(markdown_path: String, source: String) -> Result<String, String> {
    let markdown = fs::canonicalize(&markdown_path)
        .map_err(|error| command_error("Could not access the Markdown file", error))?;
    if !markdown.is_file() {
        return Err(format!("{markdown_path} is not a regular file"));
    }

    let root = markdown_image_root(&markdown)?;
    let target = fs::canonicalize(root.join(&source)).map_err(|error| {
        command_error(&format!("Could not access Markdown image {source}"), error)
    })?;
    if !target.starts_with(&root) {
        return Err("Markdown images must stay inside the project folder".to_string());
    }
    let metadata = fs::metadata(&target)
        .map_err(|error| command_error("Could not inspect the Markdown image", error))?;
    if !metadata.is_file() {
        return Err(format!("{source} is not a regular image file"));
    }
    if metadata.len() > MAX_MARKDOWN_IMAGE_SIZE {
        return Err(format!(
            "{source} is larger than the {} MB image limit",
            MAX_MARKDOWN_IMAGE_SIZE / 1024 / 1024
        ));
    }

    let mime = markdown_image_mime(&target)
        .ok_or_else(|| format!("{source} does not have a supported image extension"))?;
    let bytes = fs::read(&target)
        .map_err(|error| command_error("Could not read the Markdown image", error))?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
fn save_session(app: AppHandle, content: String) -> Result<(), String> {
    let path = session_path(&app)?;
    atomic_write_text(&path, &content)
        .map_err(|error| command_error("Could not persist editor workspace", error))
}

#[tauri::command]
fn load_session(app: AppHandle) -> Result<Option<String>, String> {
    let path = session_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path)
        .map(Some)
        .map_err(|error| command_error("Could not restore editor workspace", error))
}

#[tauri::command]
fn save_settings(app: AppHandle, content: String) -> Result<(), String> {
    let path = settings_path(&app)?;
    atomic_write_text(&path, &content)
        .map_err(|error| command_error("Could not persist editor settings", error))
}

#[tauri::command]
fn load_settings(app: AppHandle) -> Result<Option<String>, String> {
    let path = settings_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|error| command_error("Could not restore editor settings", error))
}

#[tauri::command]
fn prepare_settings_file(app: AppHandle, content: String) -> Result<TextFilePayload, String> {
    let path = settings_path(&app)?;
    if !path.exists() {
        atomic_write_text(&path, &content)
            .map_err(|error| command_error("Could not initialize settings file", error))?;
    }

    let content = fs::read_to_string(&path)
        .map_err(|error| command_error("Could not read settings file", error))?;
    let name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("settings.json")
        .to_string();

    Ok(TextFilePayload {
        path: path.to_string_lossy().into_owned(),
        name,
        content,
        encoding: TextEncoding::Utf8.label().to_string(),
    })
}

#[tauri::command]
fn rename_text_file(path: String, new_name: String) -> Result<String, String> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("The new file name cannot be empty".to_string());
    }
    if trimmed == "." || trimmed == ".." || trimmed.contains('/') || trimmed.contains('\\') {
        return Err("The new file name cannot contain path separators".to_string());
    }

    let canonical = fs::canonicalize(&path)
        .map_err(|error| command_error(&format!("Could not access {path}"), error))?;
    if !canonical.is_file() {
        return Err(format!("{path} is not a regular file"));
    }

    let parent = canonical
        .parent()
        .ok_or_else(|| format!("Could not resolve parent folder for {path}"))?;
    let target = parent.join(trimmed);
    if target.exists() {
        return Err(format!("{} already exists", target.display()));
    }

    fs::rename(&canonical, &target)
        .map_err(|error| command_error("Could not rename file", error))?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
fn startup_files() -> Vec<String> {
    let cwd = std::env::current_dir().ok();
    canonical_file_arguments(std::env::args().skip(1), cwd.as_deref())
}

#[tauri::command]
fn take_pending_instance_files(
    state: tauri::State<'_, PendingInstanceFiles>,
) -> Vec<String> {
    state
        .0
        .lock()
        .map(|mut pending| std::mem::take(&mut *pending))
        .unwrap_or_default()
}

#[tauri::command]
fn show_window_system_menu(
    window: tauri::WebviewWindow,
    keyboard: Option<bool>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        windows_native::show_window_system_menu(&window, keyboard.unwrap_or(false))
    }

    #[cfg(not(windows))]
    {
        let _ = (window, keyboard);
        Ok(())
    }
}

#[tauri::command]
fn set_snap_overlay_bounds(
    window: tauri::WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        windows_native::set_snap_overlay_bounds(&window, x, y, width, height)
    }

    #[cfg(not(windows))]
    {
        let _ = (window, x, y, width, height);
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().manage(PendingInstanceFiles::default());
    let builder = if single_instance_enabled() {
        builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            focus_main_window(app);
            let paths = canonical_file_arguments(
                argv.into_iter().skip(1),
                Some(Path::new(&cwd)),
            );
            queue_instance_files(app, paths);
        }))
    } else {
        builder
    };

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                window.with_webview(|webview| {
                    if let Err(error) = configure_webview2(&webview) {
                        eprintln!("Could not apply WebView2 settings: {error}");
                    }
                })?;
                if let Err(error) = windows_native::install_snap_overlay(&window) {
                    eprintln!("Could not install the Windows Snap Layout overlay: {error}");
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file,
            read_markdown_image,
            save_session,
            load_session,
            save_settings,
            load_settings,
            list_system_fonts,
            prepare_settings_file,
            rename_text_file,
            startup_files,
            take_pending_instance_files,
            show_window_system_menu,
            set_snap_overlay_bounds
        ])
        .run(tauri::generate_context!())
        .expect("error while running Simple Editor");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_text_creates_and_replaces_a_file() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("note.md");

        atomic_write_text(&path, "first").expect("initial write");
        assert_eq!(fs::read_to_string(&path).unwrap(), "first");

        atomic_write_text(&path, "second").expect("replacement write");
        assert_eq!(fs::read_to_string(&path).unwrap(), "second");
        assert!(
            fs::read_dir(directory.path())
                .unwrap()
                .all(|entry| entry.unwrap().path() == path)
        );
    }

    #[test]
    fn unicode_encodings_round_trip_with_their_bom() {
        let cases = [
            (TextEncoding::Utf8Bom, "Simple Editor"),
            (TextEncoding::Utf16Le, "Rainmeter 設定"),
            (TextEncoding::Utf16Be, "Simple Editor"),
            (TextEncoding::Utf32Le, "編輯器 😀"),
            (TextEncoding::Utf32Be, "Simple Editor"),
        ];

        for (expected_encoding, content) in cases {
            let bytes = expected_encoding.encode(content).expect("encode text");
            let (decoded, encoding) = decode_text_bytes(&bytes).expect("decode text");
            assert_eq!(decoded, content);
            assert_eq!(encoding, expected_encoding);
        }
    }

    #[test]
    fn legacy_encodings_can_be_written_and_detected() {
        let cases = [
            ("windows-1252", "Cafe and resume: résumé"),
            ("Big5", "繁體中文設定檔：測試內容，Rainmeter 面板。"),
        ];

        for (encoding_label, content) in cases {
            let directory = tempfile::tempdir().expect("temporary directory");
            let path = directory.path().join("legacy.txt");
            write_text_file(
                path.to_string_lossy().into_owned(),
                content.to_string(),
                encoding_label.to_string(),
            )
            .expect("write legacy text");

            let (decoded, encoding) =
                decode_text_bytes(&fs::read(&path).expect("read legacy text")).expect("decode");
            assert_eq!(decoded, content);
            assert_eq!(encoding.label().to_ascii_lowercase(), encoding_label.to_ascii_lowercase());
        }
    }

    #[test]
    fn canonical_file_arguments_keeps_only_existing_files() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let file = directory.path().join("note.txt");
        fs::write(&file, "content").expect("test file");
        let missing = directory.path().join("missing.txt");

        let result = canonical_file_arguments(
            vec![
                "--flag".to_string(),
                file.to_string_lossy().into_owned(),
                missing.to_string_lossy().into_owned(),
            ],
            Some(directory.path()),
        );

        assert_eq!(result.len(), 1);
        assert_eq!(
            PathBuf::from(&result[0]),
            fs::canonicalize(file).unwrap()
        );
    }
}

