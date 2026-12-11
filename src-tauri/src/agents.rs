use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AiAgentInfo {
    pub id: String,
    pub name: String,
    pub status: String, // "thinking" | "idle" | "done" | "waiting" | "error"
    pub source: String, // "process" | "session" | "webhook"
    pub message: String,
    pub cpu_percent: f32,
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookPayload {
    pub agent: String,
    pub status: String,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionRequest {
    pub id: String,
    pub agent: String,
    pub title: String,
    pub detail: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Deserialize)]
struct PermissionWebhookPayload {
    pub id: Option<String>,
    pub agent: String,
    pub title: String,
    pub detail: Option<String>,
}

pub struct AgentsMonitor {
    pub sys: Mutex<System>,
    pub webhook_overrides: Mutex<HashMap<String, AiAgentInfo>>,
    pub pending_permissions: Mutex<Vec<PermissionRequest>>,
    pub permission_waiters: Mutex<HashMap<String, oneshot::Sender<bool>>>,
}

impl Default for AgentsMonitor {
    fn default() -> Self {
        let mut sys = System::new();
        sys.refresh_processes(ProcessesToUpdate::All, true);
        Self {
            sys: Mutex::new(sys),
            webhook_overrides: Mutex::new(HashMap::new()),
            pending_permissions: Mutex::new(Vec::new()),
            permission_waiters: Mutex::new(HashMap::new()),
        }
    }
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").map(PathBuf::from)
}

fn latest_modified_age_secs(dir: &Path, max_depth: usize) -> Option<u64> {
    if !dir.exists() {
        return None;
    }
    let mut newest: Option<SystemTime> = None;
    let mut stack = vec![(dir.to_path_buf(), 0usize)];
    let mut scanned = 0usize;

    while let Some((current, depth)) = stack.pop() {
        if scanned > 160 {
            break;
        }
        let Ok(entries) = std::fs::read_dir(&current) else {
            continue;
        };
        for entry in entries.flatten() {
            scanned += 1;
            let path = entry.path();
            if let Ok(meta) = entry.metadata() {
                if let Ok(modified) = meta.modified() {
                    if newest.map_or(true, |n| modified > n) {
                        newest = Some(modified);
                    }
                }
                if meta.is_dir() && depth < max_depth {
                    stack.push((path, depth + 1));
                }
            }
        }
    }

    newest.and_then(|t| SystemTime::now().duration_since(t).ok().map(|d| d.as_secs()))
}

struct AgentDefinition {
    id: &'static str,
    name: &'static str,
    keywords: &'static [&'static str],
    session_rel_dir: &'static str,
}

const KNOWN_AGENTS: &[AgentDefinition] = &[
    AgentDefinition {
        id: "claude-code",
        name: "Claude Code",
        keywords: &["claude", "@anthropic-ai/claude-code"],
        session_rel_dir: ".claude\\projects",
    },
    AgentDefinition {
        id: "codex-cli",
        name: "Codex CLI",
        keywords: &["codex", "@openai/codex"],
        session_rel_dir: ".codex\\sessions",
    },
    AgentDefinition {
        id: "gemini-cli",
        name: "Gemini CLI",
        keywords: &["gemini", "@google/gemini-cli"],
        session_rel_dir: ".gemini\\tmp",
    },
    AgentDefinition {
        id: "antigravity",
        name: "Antigravity",
        keywords: &["antigravity", "agy"],
        session_rel_dir: ".gemini\\antigravity\\brain",
    },
    AgentDefinition {
        id: "aider",
        name: "Aider",
        keywords: &["aider"],
        session_rel_dir: ".aider",
    },
    AgentDefinition {
        id: "opencode",
        name: "OpenCode",
        keywords: &["opencode"],
        session_rel_dir: ".local\\share\\opencode",
    },
];

pub fn scan_ai_agents(monitor: &AgentsMonitor) -> Vec<AiAgentInfo> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let home = home_dir();

    let mut proc_matches: HashMap<&'static str, (f32, usize)> = HashMap::new();
    if let Ok(mut sys) = monitor.sys.lock() {
        sys.refresh_processes(ProcessesToUpdate::All, true);
        for process in sys.processes().values() {
            let name_lower = process.name().to_string_lossy().to_lowercase();
            let cmd_joined = process
                .cmd()
                .iter()
                .map(|c| c.to_string_lossy().to_lowercase())
                .collect::<Vec<_>>()
                .join(" ");

            if name_lower.contains("icex-island") {
                continue;
            }

            for def in KNOWN_AGENTS {
                let matched = def.keywords.iter().any(|kw| {
                    name_lower == *kw
                        || name_lower == format!("{kw}.exe")
                        || cmd_joined.contains(kw)
                });
                if matched {
                    let entry = proc_matches.entry(def.id).or_insert((0.0, 0));
                    entry.0 += process.cpu_usage();
                    entry.1 += 1;
                }
            }
        }
    }

    let mut results: HashMap<String, AiAgentInfo> = HashMap::new();

    for def in KNOWN_AGENTS {
        let proc_info = proc_matches.get(def.id).copied();
        let session_age = home
            .as_ref()
            .and_then(|h| latest_modified_age_secs(&h.join(def.session_rel_dir), 2));

        let recent_session = session_age.map_or(false, |age| age <= 120);
        let active_session = session_age.map_or(false, |age| age <= 20);

        if let Some((cpu, count)) = proc_info {
            let status = if cpu > 2.0 || active_session {
                "thinking"
            } else {
                "idle"
            };
            let msg = if status == "thinking" {
                format!("Processando tarefa ({count} proc)")
            } else {
                format!("Sessão aberta ({count} proc)")
            };
            results.insert(
                def.id.to_string(),
                AiAgentInfo {
                    id: def.id.to_string(),
                    name: def.name.to_string(),
                    status: status.to_string(),
                    source: "process".to_string(),
                    message: msg,
                    cpu_percent: cpu,
                    updated_at_ms: now_ms,
                },
            );
        } else if recent_session {
            let age = session_age.unwrap_or(0);
            let status = if active_session { "thinking" } else { "done" };
            let msg = if active_session {
                format!("Atividade de sessão há {age}s")
            } else {
                format!("Última atividade há {age}s")
            };
            results.insert(
                def.id.to_string(),
                AiAgentInfo {
                    id: def.id.to_string(),
                    name: def.name.to_string(),
                    status: status.to_string(),
                    source: "session".to_string(),
                    message: msg,
                    cpu_percent: 0.0,
                    updated_at_ms: now_ms,
                },
            );
        }
    }

    if let Ok(mut overrides) = monitor.webhook_overrides.lock() {
        overrides.retain(|_, info| now_ms - info.updated_at_ms < 300_000);
        for (id, info) in overrides.iter() {
            results.insert(id.clone(), info.clone());
        }
    }

    let mut list: Vec<AiAgentInfo> = results.into_values().collect();
    list.sort_by(|a, b| a.name.cmp(&b.name));
    list
}

#[tauri::command]
pub fn get_ai_agents(monitor: tauri::State<'_, std::sync::Arc<AgentsMonitor>>) -> Vec<AiAgentInfo> {
    scan_ai_agents(&monitor)
}

#[tauri::command]
pub fn get_pending_permissions(
    monitor: tauri::State<'_, std::sync::Arc<AgentsMonitor>>,
) -> Vec<PermissionRequest> {
    monitor
        .pending_permissions
        .lock()
        .map(|list| list.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn respond_agent_permission(
    app: AppHandle,
    monitor: tauri::State<'_, std::sync::Arc<AgentsMonitor>>,
    id: String,
    approved: bool,
) -> Result<(), String> {
    if let Ok(mut list) = monitor.pending_permissions.lock() {
        list.retain(|p| p.id != id);
    }
    if let Ok(mut waiters) = monitor.permission_waiters.lock() {
        if let Some(tx) = waiters.remove(&id) {
            let _ = tx.send(approved);
        }
    }
    let _ = app.emit(
        "agent-permission-resolved",
        serde_json::json!({ "id": id, "approved": approved }),
    );
    Ok(())
}

#[tauri::command]
pub fn trigger_test_permission(
    app: AppHandle,
    monitor: tauri::State<'_, std::sync::Arc<AgentsMonitor>>,
) -> PermissionRequest {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let req = PermissionRequest {
        id: format!("perm-{now_ms}"),
        agent: "Claude Code".to_string(),
        title: "Executar comando no terminal".to_string(),
        detail: "npm run test && git status".to_string(),
        created_at_ms: now_ms,
    };
    if let Ok(mut list) = monitor.pending_permissions.lock() {
        list.push(req.clone());
    }
    let _ = app.emit("agent-permission-request", &req);
    req
}

pub fn spawn_webhook_server(app: AppHandle, monitor: std::sync::Arc<AgentsMonitor>) {
    tauri::async_runtime::spawn(async move {
        let Ok(listener) = TcpListener::bind("127.0.0.1:47891").await else {
            return;
        };

        loop {
            let Ok((mut socket, _)) = listener.accept().await else {
                tokio::time::sleep(Duration::from_millis(100)).await;
                continue;
            };

            let app_clone = app.clone();
            let monitor_clone = monitor.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 8192];
                let Ok(n) = socket.read(&mut buf).await else {
                    return;
                };
                if n == 0 {
                    return;
                }
                let req = String::from_utf8_lossy(&buf[..n]);

                if req.starts_with("OPTIONS ") {
                    let resp = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Length: 0\r\n\r\n";
                    let _ = socket.write_all(resp.as_bytes()).await;
                    return;
                }

                let body = req.split("\r\n\r\n").nth(1).unwrap_or("").trim();

                if req.starts_with("POST /event") {
                    if let Ok(payload) = serde_json::from_str::<WebhookPayload>(body) {
                        let id = payload.agent.to_lowercase().replace(' ', "-");
                        let info = AiAgentInfo {
                            id: id.clone(),
                            name: payload.agent.clone(),
                            status: payload.status.clone(),
                            source: "webhook".to_string(),
                            message: payload
                                .message
                                .unwrap_or_else(|| format!("Status: {}", payload.status)),
                            cpu_percent: 0.0,
                            updated_at_ms: chrono::Utc::now().timestamp_millis(),
                        };

                        if let Ok(mut map) = monitor_clone.webhook_overrides.lock() {
                            map.insert(id, info.clone());
                        }

                        let _ = app_clone.emit("agent-webhook-event", &info);
                        let list = scan_ai_agents(&monitor_clone);
                        let _ = app_clone.emit("agents-update", &list);

                        let resp = "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: application/json\r\nContent-Length: 11\r\n\r\n{\"ok\":true}";
                        let _ = socket.write_all(resp.as_bytes()).await;
                    } else {
                        let resp = "HTTP/1.1 400 Bad Request\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: 0\r\n\r\n";
                        let _ = socket.write_all(resp.as_bytes()).await;
                    }
                    return;
                }

                if req.starts_with("POST /permission") {
                    if let Ok(payload) = serde_json::from_str::<PermissionWebhookPayload>(body) {
                        let now_ms = chrono::Utc::now().timestamp_millis();
                        let id = payload.id.unwrap_or_else(|| format!("perm-{now_ms}"));
                        let perm_req = PermissionRequest {
                            id: id.clone(),
                            agent: payload.agent,
                            title: payload.title,
                            detail: payload.detail.unwrap_or_default(),
                            created_at_ms: now_ms,
                        };
                        let (tx, rx) = oneshot::channel::<bool>();
                        if let Ok(mut list) = monitor_clone.pending_permissions.lock() {
                            list.push(perm_req.clone());
                        }
                        if let Ok(mut waiters) = monitor_clone.permission_waiters.lock() {
                            waiters.insert(id.clone(), tx);
                        }
                        let _ = app_clone.emit("agent-permission-request", &perm_req);

                        let (approved, timed_out) =
                            match tokio::time::timeout(Duration::from_secs(60), rx).await {
                                Ok(Ok(val)) => (val, false),
                                _ => {
                                    if let Ok(mut list) = monitor_clone.pending_permissions.lock() {
                                        list.retain(|p| p.id != id);
                                    }
                                    if let Ok(mut waiters) = monitor_clone.permission_waiters.lock() {
                                        waiters.remove(&id);
                                    }
                                    (false, true)
                                }
                            };

                        let json_body = serde_json::json!({
                            "id": id,
                            "approved": approved,
                            "timeout": timed_out
                        })
                        .to_string();
                        let resp = format!(
                            "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                            json_body.len(),
                            json_body
                        );
                        let _ = socket.write_all(resp.as_bytes()).await;
                    } else {
                        let resp = "HTTP/1.1 400 Bad Request\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: 0\r\n\r\n";
                        let _ = socket.write_all(resp.as_bytes()).await;
                    }
                    return;
                }

                let resp = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n";
                let _ = socket.write_all(resp.as_bytes()).await;
            });
        }
    });
}
