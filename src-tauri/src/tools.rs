use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber, OpenClipboard,
    SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::UI::Shell::{FOLDERID_Desktop, SHGetKnownFolderPath, KNOWN_FOLDER_FLAG};

const CF_UNICODETEXT_ID: u32 = 13;

pub fn get_clipboard_seq() -> u32 {
    unsafe { GetClipboardSequenceNumber() }
}

pub fn read_clipboard_text() -> Option<String> {
    unsafe {
        if OpenClipboard(HWND::default()).is_err() {
            return None;
        }
        let result = (|| {
            let handle = GetClipboardData(CF_UNICODETEXT_ID).ok()?;
            if handle.0.is_null() {
                return None;
            }
            let hglobal = HGLOBAL(handle.0);
            let ptr = GlobalLock(hglobal) as *const u16;
            if ptr.is_null() {
                return None;
            }
            let mut len = 0usize;
            while len < 16_384 && *ptr.add(len) != 0 {
                len += 1;
            }
            let slice = std::slice::from_raw_parts(ptr, len);
            let text = String::from_utf16_lossy(slice);
            let _ = GlobalUnlock(hglobal);

            let trimmed = text.trim();
            if trimmed.is_empty() || text.chars().count() > 8_000 {
                None
            } else {
                Some(text)
            }
        })();
        let _ = CloseClipboard();
        result
    }
}

#[tauri::command]
pub fn set_clipboard_text(text: String) -> Result<(), String> {
    unsafe {
        OpenClipboard(HWND::default())
            .map_err(|e| format!("Não foi possível abrir a área de transferência: {e}"))?;

        let res = (|| -> Result<(), String> {
            EmptyClipboard().map_err(|e| format!("Erro ao limpar clipboard: {e}"))?;
            let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
            let byte_len = wide.len() * 2;
            let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len)
                .map_err(|e| format!("Erro ao alocar memória para clipboard: {e}"))?;
            let ptr = GlobalLock(hmem) as *mut u16;
            if ptr.is_null() {
                return Err("GlobalLock retornou ponteiro nulo".to_string());
            }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
            let _ = GlobalUnlock(hmem);
            SetClipboardData(CF_UNICODETEXT_ID, HANDLE(hmem.0))
                .map_err(|e| format!("Erro ao gravar clipboard: {e}"))?;
            Ok(())
        })();

        let _ = CloseClipboard();
        res
    }
}

fn resolve_desktop_dir() -> Result<PathBuf, String> {
    unsafe {
        if let Ok(pwstr) = SHGetKnownFolderPath(&FOLDERID_Desktop, KNOWN_FOLDER_FLAG(0), None) {
            let path_opt = pwstr.to_string().ok();
            CoTaskMemFree(Some(pwstr.0 as *const _));
            if let Some(p) = path_opt {
                let pb = PathBuf::from(p);
                if pb.exists() {
                    return Ok(pb);
                }
            }
        }
    }
    if let Some(home) = std::env::var_os("USERPROFILE") {
        let pb = PathBuf::from(home).join("Desktop");
        if pb.exists() {
            return Ok(pb);
        }
    }
    Err("Não foi possível localizar a pasta Área de Trabalho".to_string())
}

fn undo_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Falha ao resolver app_data_dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Erro ao criar app_data_dir: {e}"))?;
    }
    Ok(dir.join("desktop_undo.json"))
}

fn classify_extension(ext_lower: &str) -> &'static str {
    match ext_lower {
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" | "bmp" | "ico" | "heic" | "avif" => {
            "Imagens"
        }
        "pdf" | "doc" | "docx" | "txt" | "md" | "rtf" | "odt" | "xls" | "xlsx" | "csv" | "ppt"
        | "pptx" | "epub" => "Documentos",
        "mp4" | "mkv" | "mov" | "avi" | "webm" | "wmv" | "flv" => "Vídeos",
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" | "wma" => "Áudios",
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" => "Compactados",
        "exe" | "msi" | "msix" | "appx" | "bat" | "cmd" => "Instaladores",
        "ts" | "tsx" | "js" | "jsx" | "py" | "rs" | "go" | "java" | "c" | "cpp" | "h" | "cs"
        | "html" | "css" | "json" | "yaml" | "yml" | "toml" | "sql" | "sh" | "ps1" => "Código",
        _ => "Outros",
    }
}

fn collect_loose_files(desktop: &Path, keep_shortcuts: bool) -> Result<Vec<(PathBuf, String)>, String> {
    let entries = fs::read_dir(desktop)
        .map_err(|e| format!("Erro ao ler Área de Trabalho: {e}"))?;
    let mut items = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(fname) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let lower_name = fname.to_lowercase();
        if lower_name == "desktop.ini" || lower_name == "thumbs.db" {
            continue;
        }
        let ext_lower = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_lowercase())
            .unwrap_or_default();
        if keep_shortcuts && (ext_lower == "lnk" || ext_lower == "url" || ext_lower == "ini") {
            continue;
        }
        let category = classify_extension(&ext_lower).to_string();
        items.push((path, category));
    }
    Ok(items)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesktopCategoryPreview {
    pub category: String,
    pub count: usize,
    pub sample_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesktopPreview {
    pub desktop_path: String,
    pub total_files: usize,
    pub categories: Vec<DesktopCategoryPreview>,
    pub can_undo: bool,
    pub last_organized_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct MoveRecord {
    from: String,
    to: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UndoManifest {
    organized_at: i64,
    moves: Vec<MoveRecord>,
    created_dirs: Vec<String>,
}

fn read_undo_manifest(app: &AppHandle) -> Option<UndoManifest> {
    let path = undo_file_path(app).ok()?;
    if !path.exists() {
        return None;
    }
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

#[tauri::command]
pub fn preview_desktop_organize(
    app: AppHandle,
    keep_shortcuts: bool,
) -> Result<DesktopPreview, String> {
    let desktop = resolve_desktop_dir()?;
    let loose = collect_loose_files(&desktop, keep_shortcuts)?;
    let mut grouped: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (path, cat) in &loose {
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            grouped.entry(cat.clone()).or_default().push(name.to_string());
        }
    }

    let categories = grouped
        .into_iter()
        .map(|(category, mut files)| {
            files.sort();
            let count = files.len();
            let sample_files = files.into_iter().take(4).collect();
            DesktopCategoryPreview {
                category,
                count,
                sample_files,
            }
        })
        .collect();

    let undo = read_undo_manifest(&app);

    Ok(DesktopPreview {
        desktop_path: desktop.to_string_lossy().to_string(),
        total_files: loose.len(),
        categories,
        can_undo: undo.as_ref().map_or(false, |u| !u.moves.is_empty()),
        last_organized_at: undo.map(|u| u.organized_at),
    })
}

fn unique_dest_path(dir: &Path, file_name: &str) -> PathBuf {
    let candidate = dir.join(file_name);
    if !candidate.exists() {
        return candidate;
    }
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("arquivo");
    let ext = Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("");
    for idx in 1..1000 {
        let alt_name = if ext.is_empty() {
            format!("{stem} ({idx})")
        } else {
            format!("{stem} ({idx}).{ext}")
        };
        let alt = dir.join(alt_name);
        if !alt.exists() {
            return alt;
        }
    }
    candidate
}

#[tauri::command]
pub fn organize_desktop(app: AppHandle, keep_shortcuts: bool) -> Result<usize, String> {
    let desktop = resolve_desktop_dir()?;
    let loose = collect_loose_files(&desktop, keep_shortcuts)?;
    if loose.is_empty() {
        return Ok(0);
    }

    let mut moves = Vec::new();
    let mut created_dirs = Vec::new();

    for (src, category) in loose {
        let Some(fname) = src.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let target_dir = desktop.join(&category);
        if !target_dir.exists() {
            fs::create_dir_all(&target_dir)
                .map_err(|e| format!("Erro ao criar pasta {category}: {e}"))?;
            created_dirs.push(target_dir.to_string_lossy().to_string());
        }
        let dest = unique_dest_path(&target_dir, fname);
        if fs::rename(&src, &dest).is_ok() {
            moves.push(MoveRecord {
                from: src.to_string_lossy().to_string(),
                to: dest.to_string_lossy().to_string(),
            });
        }
    }

    if !moves.is_empty() {
        let manifest = UndoManifest {
            organized_at: chrono::Utc::now().timestamp_millis(),
            moves: moves.clone(),
            created_dirs,
        };
        let undo_path = undo_file_path(&app)?;
        let json = serde_json::to_string_pretty(&manifest)
            .map_err(|e| format!("Erro ao serializar histórico: {e}"))?;
        fs::write(undo_path, json).map_err(|e| format!("Erro ao salvar histórico: {e}"))?;
    }

    Ok(moves.len())
}

#[tauri::command]
pub fn undo_desktop_organize(app: AppHandle) -> Result<usize, String> {
    let undo_path = undo_file_path(&app)?;
    let Some(manifest) = read_undo_manifest(&app) else {
        return Ok(0);
    };

    let mut restored = 0usize;
    for rec in &manifest.moves {
        let to_path = PathBuf::from(&rec.to);
        let from_path = PathBuf::from(&rec.from);
        if to_path.exists() && !from_path.exists() {
            if fs::rename(&to_path, &from_path).is_ok() {
                restored += 1;
            }
        }
    }

    for dir_str in &manifest.created_dirs {
        let dir_path = PathBuf::from(dir_str);
        if dir_path.exists() {
            if let Ok(mut entries) = fs::read_dir(&dir_path) {
                if entries.next().is_none() {
                    let _ = fs::remove_dir(&dir_path);
                }
            }
        }
    }

    let _ = fs::remove_file(undo_path);
    Ok(restored)
}
