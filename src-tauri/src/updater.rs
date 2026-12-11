use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};

const GITHUB_OWNER: &str = "icexsilent";
const GITHUB_REPO: &str = "IcexIsland";
const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_name: String,
    pub release_notes: String,
    pub release_url: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_size: Option<u64>,
    pub published_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgress {
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub stage: String,
}

#[derive(Debug, Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    html_url: String,
    published_at: Option<String>,
    assets: Vec<GitHubAsset>,
}

fn parse_semver(v: &str) -> (u32, u32, u32) {
    let trimmed = v.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next().unwrap_or("");
    let mut parts = core.split('.');
    let major = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    (major, minor, patch)
}

fn is_newer_version(latest: &str, current: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

fn is_allowed_download_url(url: &str) -> bool {
    url.starts_with(&format!("https://github.com/{GITHUB_OWNER}/{GITHUB_REPO}/"))
        || url.starts_with("https://objects.githubusercontent.com/")
        || url.starts_with("https://release-assets.githubusercontent.com/")
}

#[tauri::command]
pub fn get_app_version() -> String {
    CURRENT_VERSION.to_string()
}

#[tauri::command]
pub async fn check_for_updates() -> Result<UpdateInfo, String> {
    let url = format!("https://api.github.com/repos/{GITHUB_OWNER}/{GITHUB_REPO}/releases/latest");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|e| format!("Erro ao inicializar cliente HTTP: {e}"))?;

    let resp = client
        .get(&url)
        .header("User-Agent", format!("IcexIsland/{CURRENT_VERSION}"))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Sem conexão com o GitHub: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(match status.as_u16() {
            404 => "Nenhuma release publicada encontrada no GitHub.".to_string(),
            403 => "Limite de requisições da API do GitHub atingido. Tente novamente em instantes.".to_string(),
            code => format!("GitHub retornou erro HTTP {code}."),
        });
    }

    let release = resp
        .json::<GitHubRelease>()
        .await
        .map_err(|e| format!("Erro ao interpretar resposta do GitHub: {e}"))?;

    let latest_version = release.tag_name.trim().trim_start_matches(['v', 'V']).to_string();
    let installer = release
        .assets
        .iter()
        .find(|a| a.name.to_lowercase().ends_with("-setup.exe"))
        .or_else(|| release.assets.iter().find(|a| a.name.to_lowercase().ends_with(".exe")));

    let has_update = is_newer_version(&latest_version, CURRENT_VERSION);

    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version: latest_version.clone(),
        has_update,
        release_name: release
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| format!("v{latest_version}")),
        release_notes: release.body.unwrap_or_default(),
        release_url: release.html_url,
        download_url: installer.map(|a| a.browser_download_url.clone()),
        asset_name: installer.map(|a| a.name.clone()),
        asset_size: installer.map(|a| a.size),
        published_at: release.published_at,
    })
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    download_url: String,
    version: String,
) -> Result<(), String> {
    if !is_allowed_download_url(&download_url) {
        return Err("URL de download fora dos domínios oficiais do GitHub.".to_string());
    }

    let clean_ver: String = version
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '_' || *c == '-')
        .collect();
    let clean_ver = if clean_ver.is_empty() {
        "latest".to_string()
    } else {
        clean_ver
    };

    let installer_path = std::env::temp_dir().join(format!("IcexIsland-update-{clean_ver}-setup.exe"));

    let _ = app.emit(
        "update-download-progress",
        UpdateProgress {
            downloaded: 0,
            total: 0,
            percent: 0,
            stage: "downloading".to_string(),
        },
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| format!("Erro ao inicializar download: {e}"))?;

    let mut resp = client
        .get(&download_url)
        .header("User-Agent", format!("IcexIsland/{CURRENT_VERSION}"))
        .send()
        .await
        .map_err(|e| format!("Erro ao baixar atualização: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Falha no download (HTTP {}).", resp.status().as_u16()));
    }

    let total = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let mut last_percent: u8 = 0;
    let mut last_emitted_bytes: u64 = 0;
    let mut verified_mz = false;

    {
        let mut file = File::create(&installer_path)
            .map_err(|e| format!("Erro ao criar arquivo temporário do instalador: {e}"))?;

        while let Some(chunk) = resp
            .chunk()
            .await
            .map_err(|e| format!("Erro durante transferência da atualização: {e}"))?
        {
            if !verified_mz {
                if chunk.len() < 2 || &chunk[..2] != b"MZ" {
                    let _ = std::fs::remove_file(&installer_path);
                    return Err("Arquivo baixado inválido (não é um executável Windows válido).".to_string());
                }
                verified_mz = true;
            }

            file.write_all(&chunk)
                .map_err(|e| format!("Erro ao gravar instalador em disco: {e}"))?;

            downloaded = downloaded.saturating_add(chunk.len() as u64);
            let percent = if total > 0 {
                ((downloaded.saturating_mul(100)) / total).min(99) as u8
            } else {
                0
            };

            if percent > last_percent || downloaded.saturating_sub(last_emitted_bytes) >= 65_536 {
                last_percent = percent;
                last_emitted_bytes = downloaded;
                let _ = app.emit(
                    "update-download-progress",
                    UpdateProgress {
                        downloaded,
                        total,
                        percent,
                        stage: "downloading".to_string(),
                    },
                );
            }
        }

        if !verified_mz {
            let _ = std::fs::remove_file(&installer_path);
            return Err("Download vazio recebido do GitHub.".to_string());
        }

        file.flush()
            .map_err(|e| format!("Erro ao finalizar gravação do instalador: {e}"))?;
    }

    let _ = app.emit(
        "update-download-progress",
        UpdateProgress {
            downloaded,
            total: total.max(downloaded),
            percent: 100,
            stage: "installing".to_string(),
        },
    );

    let fallback_exe: PathBuf = std::env::current_exe().unwrap_or_else(|_| {
        std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("C:\\Program Files"))
            .join("IcexIsland")
            .join("icex-island.exe")
    });

    let ps_escape = |s: &str| s.replace('\'', "''");
    let inst_str = ps_escape(&installer_path.to_string_lossy());
    let fb_str = ps_escape(&fallback_exe.to_string_lossy());

    let script = format!(
        "Start-Sleep -Milliseconds 1200; \
         Stop-Process -Name 'icex-island' -Force -ErrorAction SilentlyContinue; \
         Start-Sleep -Milliseconds 400; \
         Start-Process -FilePath '{inst_str}' -ArgumentList '/S' -Wait; \
         $exe = Join-Path $env:LOCALAPPDATA 'IcexIsland\\icex-island.exe'; \
         if (-not (Test-Path $exe)) {{ $exe = '{fb_str}' }}; \
         if (Test-Path $exe) {{ Start-Process -FilePath $exe }}; \
         Remove-Item -Path '{inst_str}' -Force -ErrorAction SilentlyContinue"
    );

    std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Falha ao iniciar instalador da atualização: {e}"))?;

    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(300));
        app_handle.exit(0);
    });

    Ok(())
}
