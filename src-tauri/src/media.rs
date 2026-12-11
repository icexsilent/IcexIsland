use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MediaInfo {
    pub has_media: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub thumbnail_base64: Option<String>,
    pub app_id: String,
    pub updated_at_ms: i64,
}

impl Default for MediaInfo {
    fn default() -> Self {
        Self {
            has_media: false,
            title: String::new(),
            artist: String::new(),
            album: String::new(),
            is_playing: false,
            position_secs: 0.0,
            duration_secs: 0.0,
            thumbnail_base64: None,
            app_id: String::new(),
            updated_at_ms: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VolumeInfo {
    pub level: f32,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricLine {
    pub time_secs: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsResult {
    pub found: bool,
    pub synced: Vec<LyricLine>,
    pub plain_lyrics: Option<String>,
}

pub struct MediaCache {
    pub thumbnails: Mutex<HashMap<(String, String), Option<String>>>,
    pub lyrics: Mutex<HashMap<String, LyricsResult>>,
}

impl Default for MediaCache {
    fn default() -> Self {
        Self {
            thumbnails: Mutex::new(HashMap::new()),
            lyrics: Mutex::new(HashMap::new()),
        }
    }
}

fn ensure_com_init() {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

pub fn query_media_sync(cache: &MediaCache) -> MediaInfo {
    ensure_com_init();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let Ok(manager_op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() else {
        return MediaInfo {
            updated_at_ms: now_ms,
            ..Default::default()
        };
    };
    let Ok(manager) = manager_op.get() else {
        return MediaInfo {
            updated_at_ms: now_ms,
            ..Default::default()
        };
    };

    let session = match manager.GetCurrentSession() {
        Ok(s) => s,
        Err(_) => {
            return MediaInfo {
                updated_at_ms: now_ms,
                ..Default::default()
            }
        }
    };

    let app_id = session
        .SourceAppUserModelId()
        .map(|s| s.to_string())
        .unwrap_or_default();

    let Ok(props_op) = session.TryGetMediaPropertiesAsync() else {
        return MediaInfo {
            updated_at_ms: now_ms,
            ..Default::default()
        };
    };
    let Ok(props) = props_op.get() else {
        return MediaInfo {
            updated_at_ms: now_ms,
            ..Default::default()
        };
    };

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props
        .AlbumTitle()
        .map(|s| s.to_string())
        .unwrap_or_default();

    if title.is_empty() && artist.is_empty() {
        return MediaInfo {
            updated_at_ms: now_ms,
            ..Default::default()
        };
    }

    let is_playing = session
        .GetPlaybackInfo()
        .and_then(|p| p.PlaybackStatus())
        .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    let (position_secs, duration_secs) = match session.GetTimelineProperties() {
        Ok(tl) => {
            let pos = tl
                .Position()
                .map(|t| (t.Duration as f64) / 10_000_000.0)
                .unwrap_or(0.0)
                .max(0.0);
            let dur = tl
                .EndTime()
                .map(|t| (t.Duration as f64) / 10_000_000.0)
                .unwrap_or(0.0)
                .max(0.0);
            (pos, dur)
        }
        Err(_) => (0.0, 0.0),
    };

    let key = (title.clone(), artist.clone());
    let cached_thumb = cache
        .thumbnails
        .lock()
        .ok()
        .and_then(|map| map.get(&key).cloned());

    let thumbnail_base64 = if let Some(thumb) = cached_thumb {
        thumb
    } else {
        let fetched = read_thumbnail_base64(&props);
        if let Ok(mut map) = cache.thumbnails.lock() {
            if map.len() > 30 {
                map.clear();
            }
            map.insert(key, fetched.clone());
        }
        fetched
    };

    MediaInfo {
        has_media: true,
        title,
        artist,
        album,
        is_playing,
        position_secs,
        duration_secs,
        thumbnail_base64,
        app_id,
        updated_at_ms: now_ms,
    }
}

fn read_thumbnail_base64(
    props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
    let size_u64 = stream.Size().ok()?;
    if size_u64 == 0 || size_u64 > 2_000_000 {
        return None;
    }
    let size = size_u64 as u32;
    let input_stream = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input_stream).ok()?;
    reader.LoadAsync(size).ok()?.get().ok()?;
    let mut buf = vec![0u8; size as usize];
    reader.ReadBytes(&mut buf).ok()?;
    Some(format!("data:image/png;base64,{}", BASE64.encode(buf)))
}

#[tauri::command]
pub async fn get_media_state(
    cache: tauri::State<'_, std::sync::Arc<MediaCache>>,
) -> Result<MediaInfo, String> {
    let cache = cache.inner().clone();
    tokio::task::spawn_blocking(move || query_media_sync(&cache))
        .await
        .map_err(|e| format!("Erro SMTC: {e}"))
}

#[tauri::command]
pub async fn media_play_pause() -> Result<(), String> {
    tokio::task::spawn_blocking(|| {
        ensure_com_init();
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        let session = manager
            .GetCurrentSession()
            .map_err(|_| "Nenhuma sessão de mídia ativa".to_string())?;
        session
            .TryTogglePlayPauseAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("{e}"))?
}

#[tauri::command]
pub async fn media_next() -> Result<(), String> {
    tokio::task::spawn_blocking(|| {
        ensure_com_init();
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        let session = manager
            .GetCurrentSession()
            .map_err(|_| "Nenhuma sessão de mídia ativa".to_string())?;
        session
            .TrySkipNextAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("{e}"))?
}

#[tauri::command]
pub async fn media_previous() -> Result<(), String> {
    tokio::task::spawn_blocking(|| {
        ensure_com_init();
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        let session = manager
            .GetCurrentSession()
            .map_err(|_| "Nenhuma sessão de mídia ativa".to_string())?;
        session
            .TrySkipPreviousAsync()
            .map_err(|e| format!("{e}"))?
            .get()
            .map_err(|e| format!("{e}"))?;
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("{e}"))?
}

fn with_endpoint_volume<F, R>(f: F) -> Result<R, String>
where
    F: FnOnce(&IAudioEndpointVolume) -> Result<R, String>,
{
    ensure_com_init();
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("MMDeviceEnumerator erro: {e}"))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| format!("AudioEndpoint erro: {e}"))?;
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("IAudioEndpointVolume erro: {e}"))?;
        f(&endpoint)
    }
}

pub fn query_volume_sync() -> Result<VolumeInfo, String> {
    with_endpoint_volume(|ep| unsafe {
        let scalar = ep
            .GetMasterVolumeLevelScalar()
            .map_err(|e| format!("Erro ao ler volume: {e}"))?;
        let muted = ep
            .GetMute()
            .map_err(|e| format!("Erro ao ler mute: {e}"))?
            .as_bool();
        Ok(VolumeInfo {
            level: (scalar * 100.0).round().clamp(0.0, 100.0),
            muted,
        })
    })
}

#[tauri::command]
pub async fn get_volume() -> Result<VolumeInfo, String> {
    tokio::task::spawn_blocking(query_volume_sync)
        .await
        .map_err(|e| format!("{e}"))?
}

#[tauri::command]
pub async fn set_volume(level: f32) -> Result<VolumeInfo, String> {
    let clamped = (level / 100.0).clamp(0.0, 1.0);
    tokio::task::spawn_blocking(move || {
        with_endpoint_volume(|ep| unsafe {
            ep.SetMasterVolumeLevelScalar(clamped, std::ptr::null())
                .map_err(|e| format!("Erro ao definir volume: {e}"))?;
            if clamped > 0.0 {
                let _ = ep.SetMute(false, std::ptr::null());
            }
            let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            Ok(VolumeInfo {
                level: (clamped * 100.0).round(),
                muted,
            })
        })
    })
    .await
    .map_err(|e| format!("{e}"))?
}

#[tauri::command]
pub async fn toggle_mute() -> Result<VolumeInfo, String> {
    tokio::task::spawn_blocking(|| {
        with_endpoint_volume(|ep| unsafe {
            let current = ep
                .GetMute()
                .map_err(|e| format!("Erro ao ler mute: {e}"))?
                .as_bool();
            let next = !current;
            ep.SetMute(next, std::ptr::null())
                .map_err(|e| format!("Erro ao alternar mute: {e}"))?;
            let scalar = ep.GetMasterVolumeLevelScalar().unwrap_or(0.5);
            Ok(VolumeInfo {
                level: (scalar * 100.0).round().clamp(0.0, 100.0),
                muted: next,
            })
        })
    })
    .await
    .map_err(|e| format!("{e}"))?
}

#[derive(Debug, Deserialize)]
struct LrclibResponse {
    #[serde(rename = "syncedLyrics")]
    synced_lyrics: Option<String>,
    #[serde(rename = "plainLyrics")]
    plain_lyrics: Option<String>,
}

fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with('[') {
            continue;
        }
        if let Some(end_bracket) = trimmed.find(']') {
            let timestamp = &trimmed[1..end_bracket];
            let text = trimmed[end_bracket + 1..].trim().to_string();
            if let Some((mm_str, ss_str)) = timestamp.split_once(':') {
                if let (Ok(mm), Ok(ss)) = (mm_str.parse::<f64>(), ss_str.parse::<f64>()) {
                    let secs = mm * 60.0 + ss;
                    lines.push(LyricLine {
                        time_secs: secs,
                        text,
                    });
                }
            }
        }
    }
    lines.sort_by(|a, b| {
        a.time_secs
            .partial_cmp(&b.time_secs)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    lines
}

#[tauri::command]
pub async fn fetch_lyrics(
    artist: String,
    title: String,
    album: String,
    duration: f64,
    cache: tauri::State<'_, std::sync::Arc<MediaCache>>,
) -> Result<LyricsResult, String> {
    if title.trim().is_empty() {
        return Ok(LyricsResult {
            found: false,
            synced: vec![],
            plain_lyrics: None,
        });
    }

    let cache_key = format!(
        "{}|{}|{}",
        artist.trim().to_lowercase(),
        title.trim().to_lowercase(),
        album.trim().to_lowercase()
    );
    if let Ok(map) = cache.lyrics.lock() {
        if let Some(hit) = map.get(&cache_key) {
            return Ok(hit.clone());
        }
    }

    let client = reqwest::Client::builder()
        .user_agent("IcexIsland/0.1.0")
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .map_err(|e| format!("{e}"))?;

    let mut params: Vec<(&str, String)> = vec![
        ("track_name", title.trim().to_string()),
        ("artist_name", artist.trim().to_string()),
    ];
    if !album.trim().is_empty() {
        params.push(("album_name", album.trim().to_string()));
    }
    if duration > 5.0 {
        params.push(("duration", format!("{}", duration.round() as u64)));
    }

    let mut result = LyricsResult {
        found: false,
        synced: vec![],
        plain_lyrics: None,
    };

    let resp = client
        .get("https://lrclib.net/api/get")
        .query(&params)
        .send()
        .await;

    let mut matched: Option<LrclibResponse> = None;
    if let Ok(r) = resp {
        if r.status().is_success() {
            if let Ok(parsed) = r.json::<LrclibResponse>().await {
                matched = Some(parsed);
            }
        }
    }

    if matched.is_none() {
        let q = if artist.trim().is_empty() {
            title.trim().to_string()
        } else {
            format!("{} {}", artist.trim(), title.trim())
        };
        if let Ok(r) = client
            .get("https://lrclib.net/api/search")
            .query(&[("q", q)])
            .send()
            .await
        {
            if r.status().is_success() {
                if let Ok(list) = r.json::<Vec<LrclibResponse>>().await {
                    matched = list
                        .into_iter()
                        .find(|item| item.synced_lyrics.is_some() || item.plain_lyrics.is_some());
                }
            }
        }
    }

    if let Some(entry) = matched {
        let synced = entry
            .synced_lyrics
            .as_deref()
            .map(parse_lrc)
            .unwrap_or_default();
        let found = !synced.is_empty() || entry.plain_lyrics.is_some();
        result = LyricsResult {
            found,
            synced,
            plain_lyrics: entry.plain_lyrics,
        };
    }

    if let Ok(mut map) = cache.lyrics.lock() {
        if map.len() > 50 {
            map.clear();
        }
        map.insert(cache_key, result.clone());
    }

    Ok(result)
}
