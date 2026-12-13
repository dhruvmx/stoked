#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod audio;
mod store;
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    path::PathBuf,
};
use tauri::{AppHandle, Emitter, Manager};
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let p = app.path().app_local_data_dir().map_err(err)?;
    std::fs::create_dir_all(&p).map_err(err)?;
    Ok(p)
}
fn weight(name: &str) -> Result<(&'static str, &'static str), String> {
    match name {
        "distil-small.en" => Ok(("distil-whisper/distil-small.en", "ggml-distil-small.en.bin")),
        "large-v3-turbo-q5_0" => Ok(("ggerganov/whisper.cpp", "ggml-large-v3-turbo-q5_0.bin")),
        _ => Err("Invalid model".into()),
    }
}
#[tauri::command]
async fn download(app: AppHandle, name: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (repo, file) = weight(&name)?;
        let path = dir(&app)?.join(file);
        if path.is_file() {
            return Ok(());
        }
        let mut response =
            reqwest::blocking::get(format!("https://huggingface.co/{repo}/resolve/main/{file}"))
                .and_then(|r| r.error_for_status())
                .map_err(err)?;
        let size = response.content_length().unwrap_or(0);
        let tmp = path.with_extension("part");
        let mut out = std::fs::File::create(&tmp).map_err(err)?;
        let mut buf = [0u8; 65536];
        let mut total = 0;
        loop {
            let n = response.read(&mut buf).map_err(err)?;
            if n == 0 {
                break;
            }
            out.write_all(&buf[..n]).map_err(err)?;
            total += n as u64;
            if total % 1048576 < n as u64 {
                let _ = app.emit("progress", (total, size));
            }
        }
        drop(out);
        if total < 10000000 || size != 0 && total != size {
            return Err("Incomplete model".into());
        }
        std::fs::rename(tmp, path).map_err(err)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn generate(
    window: tauri::Window,
    provider: String,
    model: String,
    key: String,
    prompt: String,
    approved: bool,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(180))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(err)?;
        if provider == "Ollama" {
            let res = client
                .post("http://127.0.0.1:11434/api/generate")
                .json(&json!({"prompt":prompt,"model":model,"stream":true}))
                .send()
                .and_then(|r| r.error_for_status())
                .map_err(err)?;
            let mut answer = String::new();
            for line in BufReader::new(res).lines() {
                let v: Value = serde_json::from_str(&line.map_err(err)?).map_err(err)?;
                if let Some(e) = v["error"].as_str() {
                    return Err(e.to_string());
                }
                let chunk = v["response"].as_str().unwrap_or_default();
                answer.push_str(chunk);
                let _ = window.emit("token", chunk);
            }
            return Ok(answer);
        }
        if !approved || key.is_empty() {
            return Err("Cloud approval and API key required".into());
        }
        let messages = json!([{"role":"user","content":prompt}]);
        let req = match provider.as_str() {
            "Anthropic" => client
                .post("https://api.anthropic.com/v1/messages")
                .header("x-api-key", key)
                .header("anthropic-version", "2023-06-01")
                .json(&json!({"model":model,"messages":messages,"max_tokens":2048})),
            "Gemini" | "Groq" | "OpenAI" => client
                .post(match provider.as_str() {
                    "Gemini" => {
                        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
                    }
                    "Groq" => "https://api.groq.com/openai/v1/chat/completions",
                    _ => "https://api.openai.com/v1/chat/completions",
                })
                .bearer_auth(key)
                .json(&json!({"model":model,"messages":messages})),
            _ => return Err("Unknown provider".into()),
        };
        let v: Value = req
            .send()
            .and_then(|r| r.error_for_status())
            .and_then(|r| r.json())
            .map_err(err)?;
        v["choices"][0]["message"]["content"]
            .as_str()
            .or_else(|| v["content"][0]["text"].as_str())
            .map(str::to_string)
            .ok_or("No text returned".into())
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn webhook(url: String, body: Value) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("HTTPS required".into());
    }
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?
        .post(url)
        .json(&body)
        .send()
        .await
        .map_err(|_| "Delivery failed")?
        .status()
        .is_success()
        .then_some(())
        .ok_or("Webhook refused request".into())
}
fn main() {
    unsafe {
        rusqlite::ffi::sqlite3_auto_extension(Some(std::mem::transmute(
            sqlite_vec::sqlite3_vec_init as *const (),
        )))
    };
    tauri::Builder::default()
        .on_window_event(|w, event| {
            if w.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                w.app_handle().exit(0)
            }
        })
        .manage(audio::Session::default())
        .invoke_handler(tauri::generate_handler![
            store::account,
            store::put_account,
            store::load,
            store::save,
            store::search,
            generate,
            download,
            webhook,
            audio::diarize,
            audio::devices,
            audio::start,
            audio::stop
        ])
        .run(tauri::generate_context!())
        .expect("Stoked runtime");
}
