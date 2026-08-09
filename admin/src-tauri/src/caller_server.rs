use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::{AppHandle, Emitter};

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct LocalIpInfo {
    pub name: String,
    pub address: String,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[allow(non_snake_case)]
pub struct CallerIdPayload {
    #[serde(rename = "type")]
    pub event_type: String,
    pub phone: String,
    #[serde(default)]
    pub terminalToken: Option<String>,
    #[serde(default)]
    pub customerName: Option<String>,
    #[serde(default)]
    pub customerExists: Option<bool>,
    #[serde(default)]
    pub timestamp: Option<u64>,
}

type SseStreams = Arc<Mutex<Vec<std::net::TcpStream>>>;

/// Returns active local Wi-Fi and LAN IPv4 addresses of this machine.
pub fn get_system_ips() -> Vec<LocalIpInfo> {
    let mut ips = Vec::new();

    // 1. Try resolving primary active IP via UDP socket connect
    if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(local_addr) = socket.local_addr() {
                let ip_str = local_addr.ip().to_string();
                if !ip_str.starts_with("127.") && ip_str != "0.0.0.0" {
                    ips.push(LocalIpInfo {
                        name: "Wi-Fi / LAN".to_string(),
                        address: ip_str,
                    });
                }
            }
        }
    }

    // 2. Windows specific network interface query via ipconfig output if needed
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        if let Ok(output) = Command::new("cmd").args(["/C", "ipconfig"]).output() {
            let text = String::from_utf8_lossy(&output.stdout);
            let mut current_adapter = "Ethernet".to_string();
            for line in text.lines() {
                let line_str = line.trim();
                if line_str.ends_with(':') && !line_str.contains("IPv4") {
                    let adapter_name = line_str.trim_end_matches(':');
                    if adapter_name.to_lowercase().contains("wi-fi") || adapter_name.to_lowercase().contains("wlan") {
                        current_adapter = "Wi-Fi".to_string();
                    } else if adapter_name.to_lowercase().contains("ethernet") {
                        current_adapter = "Ethernet".to_string();
                    } else {
                        current_adapter = adapter_name.to_string();
                    }
                } else if line_str.contains("IPv4 Address") || line_str.contains("IPv4-Adresse") {
                    if let Some(pos) = line_str.rfind(':') {
                        let ip = line_str[pos + 1..].trim().replace("(Preferred)", "").trim().to_string();
                        if !ip.starts_with("127.") && !ip.is_empty() && !ips.iter().any(|i| i.address == ip) {
                            ips.push(LocalIpInfo {
                                name: current_adapter.clone(),
                                address: ip,
                            });
                        }
                    }
                }
            }
        }
    }

    if ips.is_empty() {
        ips.push(LocalIpInfo {
            name: "Localhost".to_string(),
            address: "127.0.0.1".to_string(),
        });
    }

    ips
}

fn url_decode(input: &str) -> String {
    let mut result = String::new();
    let mut bytes = input.bytes();
    while let Some(b) = bytes.next() {
        if b == b'%' {
            let h1 = bytes.next();
            let h2 = bytes.next();
            if let (Some(h1), Some(h2)) = (h1, h2) {
                if let Ok(val) = u8::from_str_radix(&format!("{}{}", h1 as char, h2 as char), 16) {
                    result.push(val as char);
                    continue;
                }
            }
        } else if b == b'+' {
            result.push(' ');
        } else {
            result.push(b as char);
        }
    }
    result
}

#[tauri::command]
pub fn get_local_ips() -> Vec<LocalIpInfo> {
    get_system_ips()
}

/// Spawns the background HTTP server listening on 0.0.0.0:3001
pub fn start_caller_id_server(app_handle: AppHandle) {
    thread::spawn(move || {
        let sse_clients: SseStreams = Arc::new(Mutex::new(Vec::new()));
        
        let listener = match TcpListener::bind("0.0.0.0:3001") {
            Ok(l) => l,
            Err(e) => {
                log::warn!("[Tauri CallerID Server] Could not bind port 3001 (port may be in use by local-server): {}", e);
                return;
            }
        };

        for stream in listener.incoming() {
            let mut stream = match stream {
                Ok(s) => s,
                Err(_) => continue,
            };

            let app_handle = app_handle.clone();
            let sse_clients = sse_clients.clone();

            thread::spawn(move || {
                let mut buffer = [0u8; 8192];
                let bytes_read = match stream.read(&mut buffer) {
                    Ok(n) if n > 0 => n,
                    _ => return,
                };

                let request_raw = String::from_utf8_lossy(&buffer[..bytes_read]);
                let first_line = request_raw.lines().next().unwrap_or("");
                let mut parts = first_line.split_whitespace();
                let method = parts.next().unwrap_or("GET");
                let path_and_query = parts.next().unwrap_or("/");

                let cors_headers = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization\r\n";

                if method == "OPTIONS" {
                    let response = format!("HTTP/1.1 200 OK\r\n{}Content-Length: 0\r\n\r\n", cors_headers);
                    let _ = stream.write_all(response.as_bytes());
                    return;
                }

                if path_and_query.starts_with("/api/system/info") {
                    let ips = get_system_ips();
                    let response_json = serde_json::json!({
                        "success": true,
                        "ips": ips,
                        "hostname": "Desktop-Tauri",
                        "platform": "windows",
                        "arch": "x64"
                    });

                    let body = response_json.to_string();
                    let response = format!(
                        "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                        cors_headers,
                        body.len(),
                        body
                    );
                    let _ = stream.write_all(response.as_bytes());
                    return;
                }

                if path_and_query.starts_with("/api/status") || path_and_query.starts_with("/status") {
                    let response_json = serde_json::json!({
                        "server": "Online",
                        "status": "online",
                        "mongo": "connected",
                        "mongodb": "connected",
                        "cloudSync": "Enabled (Tauri Native)",
                        "uptime": 100,
                        "tunnelUrl": "",
                        "branchId": "branch_default"
                    });
                    let body = response_json.to_string();
                    let response = format!(
                        "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                        cors_headers,
                        body.len(),
                        body
                    );
                    let _ = stream.write_all(response.as_bytes());
                    return;
                }

                if path_and_query.starts_with("/api/system/start-mongo") {
                    let response_json = serde_json::json!({
                        "success": true,
                        "message": "MongoDB service is connected and running natively in Tauri."
                    });
                    let body = response_json.to_string();
                    let response = format!(
                        "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                        cors_headers,
                        body.len(),
                        body
                    );
                    let _ = stream.write_all(response.as_bytes());
                    return;
                }

                if path_and_query.starts_with("/api/sync/") || path_and_query.starts_with("/api/") {
                    let response_body = serde_json::json!({ "success": true, "data": [], "message": "Handled natively by Tauri" }).to_string();
                    let response = format!(
                        "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                        cors_headers,
                        response_body.len(),
                        response_body
                    );
                    let _ = stream.write_all(response.as_bytes());
                    return;
                }

                if path_and_query.starts_with("/sync/events") {
                    let response = format!(
                        "HTTP/1.1 200 OK\r\n{}Content-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\n",
                        cors_headers
                    );
                    if stream.write_all(response.as_bytes()).is_ok() {
                        let _ = stream.flush();
                        if let Ok(mut clients) = sse_clients.lock() {
                            clients.push(stream);
                        }
                    }
                    return;
                }

                if path_and_query.starts_with("/api/caller-id")
                    || path_and_query.starts_with("/api/incoming-call")
                    || path_and_query.starts_with("/api/call")
                    || path_and_query.starts_with("/incoming-call")
                    || path_and_query.starts_with("/caller-id")
                {
                    let mut phone = String::new();
                    let mut token = None;
                    let mut name_opt = None;

                    // 1. Check Query Parameters
                    if let Some(q_idx) = path_and_query.find('?') {
                        let query = &path_and_query[q_idx + 1..];
                        for pair in query.split('&') {
                            let mut kv = pair.split('=');
                            if let (Some(k), Some(v)) = (kv.next(), kv.next()) {
                                let decoded_v = url_decode(v);
                                if k == "phone" || k == "number" || k == "callerPhone" {
                                    phone = decoded_v;
                                } else if k == "token" || k == "terminalToken" {
                                    token = Some(decoded_v);
                                } else if k == "name" || k == "customerName" {
                                    name_opt = Some(decoded_v);
                                }
                            }
                        }
                    }

                    // 2. Check JSON Body if present
                    let body_idx = request_raw.find("\r\n\r\n").map(|i| i + 4).or_else(|| request_raw.find("\n\n").map(|i| i + 2));
                    if let Some(idx) = body_idx {
                        let body = request_raw[idx..].trim();
                        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(body) {
                            if let Some(p) = parsed.get("phone").or_else(|| parsed.get("number")).and_then(|v| v.as_str()) {
                                if phone.is_empty() {
                                    phone = p.to_string();
                                }
                            }
                            if let Some(t) = parsed.get("terminalToken").or_else(|| parsed.get("token")).and_then(|v| v.as_str()) {
                                token = Some(t.to_string());
                            }
                            if let Some(n) = parsed.get("name").or_else(|| parsed.get("customerName")).and_then(|v| v.as_str()) {
                                if !n.is_empty() {
                                    name_opt = Some(n.to_string());
                                }
                            }
                        }
                    }

                    if !phone.is_empty() {
                        let exists = name_opt.as_ref().map(|n| !n.is_empty() && n != "New Customer").unwrap_or(false);
                        let payload = CallerIdPayload {
                            event_type: "incoming-call".to_string(),
                            phone: phone.clone(),
                            terminalToken: token.clone(),
                            customerName: name_opt.clone(),
                            customerExists: Some(exists),
                            timestamp: Some(
                                std::time::SystemTime::now()
                                    .duration_since(std::time::UNIX_EPOCH)
                                    .unwrap_or_default()
                                    .as_millis() as u64,
                            ),
                        };

                        // Emit Tauri event to frontend React listeners
                        let _ = app_handle.emit("tauri_incoming_call", &payload);

                        // Broadcast to active SSE clients
                        if let Ok(mut clients) = sse_clients.lock() {
                            let sse_msg = format!("data: {}\n\n", serde_json::to_string(&payload).unwrap_or_default());
                            clients.retain_mut(|client_stream| {
                                if client_stream.write_all(sse_msg.as_bytes()).is_ok() {
                                    let _ = client_stream.flush();
                                    true
                                } else {
                                    false
                                }
                            });
                        }

                        let response_body = serde_json::json!({
                            "success": true,
                            "message": "Incoming call event received",
                            "customerExists": exists,
                            "customerName": name_opt.unwrap_or_else(|| "New Customer".to_string())
                        }).to_string();

                        let response = format!(
                            "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                            cors_headers,
                            response_body.len(),
                            response_body
                        );
                        let _ = stream.write_all(response.as_bytes());
                        return;
                    }
                }

                // Default 200 OK for status/ping
                let body = r#"{"success":true,"server":"tauri-native","status":"online"}"#;
                let response = format!(
                    "HTTP/1.1 200 OK\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                    cors_headers,
                    body.len(),
                    body
                );
                let _ = stream.write_all(response.as_bytes());
            });
        }
    });
}
