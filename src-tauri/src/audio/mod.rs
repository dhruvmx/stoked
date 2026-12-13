use super::*;
mod loopback;
#[tauri::command]
pub async fn diarize(app: AppHandle, space: String, id: String) -> Result<Value, String> {
    if id.len() != 36 || !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err("Invalid meeting id".into());
    }
    let folder = dir(&app)?;
    let wav = store::folder(&app, &space)?.join(format!("{id}.wav"));
    if !wav.is_file() {
        return Err("Diarization requires retained WAV audio".into());
    }
    let mut cmd = std::process::Command::new("python");
    cmd.current_dir(folder.join("diarization"))
        .args(["-c", include_str!("diarize.py")])
        .arg(wav);
    serde_json::from_str(&run(cmd, &[])?).map_err(err)
}
use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    Device, SampleFormat, Stream,
};
use std::{
    collections::VecDeque,
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};
#[derive(Default)]
pub struct Session(
    Mutex<
        Option<(
            mpsc::Sender<()>,
            std::thread::JoinHandle<Result<(), String>>,
        )>,
    >,
);
type Queue = Arc<Mutex<VecDeque<f32>>>;
#[tauri::command]
pub fn devices() -> Result<Vec<String>, String> {
    Ok(cpal::default_host()
        .input_devices()
        .map_err(err)?
        .filter_map(|d| d.name().ok())
        .collect())
}
fn device(name: &str) -> Result<Device, String> {
    let host = cpal::default_host();
    if name.is_empty() {
        host.default_input_device()
    } else {
        host.input_devices()
            .map_err(err)?
            .find(|d| d.name().ok().as_deref() == Some(name))
    }
    .ok_or("Input unavailable".into())
}
fn stream(d: Device, output: bool, q: Queue, app: AppHandle) -> Result<Stream, String> {
    let cfg = if output {
        d.default_output_config()
    } else {
        d.default_input_config()
    }
    .map_err(err)?;
    let channels = cfg.channels() as usize;
    let rate = cfg.sample_rate().0;
    let mut phase = 0;
    let mut sum = 0.;
    let mut count = 0;
    let mut feed = move |samples: &[f32]| {
        let mut queue = q.lock().unwrap();
        for frame in samples.chunks_exact(channels) {
            sum += frame.iter().sum::<f32>() / channels as f32;
            count += 1;
            phase += 16000;
            if phase >= rate {
                while phase >= rate {
                    queue.push_back(sum / count as f32);
                    phase -= rate;
                }
                sum = 0.;
                count = 0;
            }
        }
        while queue.len() > 32000 {
            queue.pop_front();
        }
    };
    let fail = move |e: cpal::StreamError| {
        let _ = app.emit("fault", err(e));
    };
    let s = match cfg.sample_format() {
        SampleFormat::F32 => {
            d.build_input_stream(&cfg.config(), move |x: &[f32], _| feed(x), fail, None)
        }
        SampleFormat::I16 => d.build_input_stream(
            &cfg.config(),
            move |x: &[i16], _| feed(&x.iter().map(|x| *x as f32 / 32768.).collect::<Vec<_>>()),
            fail,
            None,
        ),
        _ => return Err("Requires f32 or i16 input".into()),
    }
    .map_err(err)?;
    s.play().map_err(err)?;
    Ok(s)
}
fn take(q: &Queue) -> (Vec<f32>, f32) {
    let mut q = q.lock().unwrap();
    let n = q.len().min(1600);
    let mut samples = q.drain(..n).collect::<Vec<_>>();
    samples.resize(1600, 0.);
    let rms = (samples.iter().map(|v| v * v).sum::<f32>() / 1600.).sqrt();
    (samples, rms)
}
type Recognizer = Box<dyn FnMut(&[f32]) -> Result<String, String>>;
fn recognizer(app: &AppHandle, model: &str) -> Result<Recognizer, String> {
    if model == "Parakeet" {
        return sherpa(app);
    }
    let path = dir(app)?.join(weight(model)?.1);
    if !path.is_file() {
        return Err("Download your speech model in Settings first".into());
    }
    #[cfg(feature = "native-stt")]
    {
        use whisper_rs::*;
        let ctx = WhisperContext::new_with_params(
            path.to_str().ok_or("Invalid path")?,
            Default::default(),
        )
        .map_err(err)?;
        let mut state = ctx.create_state().map_err(err)?;
        Ok(Box::new(move |pcm| {
            let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
            p.set_print_progress(false);
            p.set_print_realtime(false);
            state.full(p, pcm).map_err(err)?;
            Ok(state.as_iter().map(|s| s.to_string()).collect::<String>())
        }))
    }
    #[cfg(not(feature = "native-stt"))]
    {
        std::process::Command::new("whisper-cli")
            .arg("--help")
            .output()
            .map_err(|_| "Install whisper-cli or build with native-stt")?;

        Ok(Box::new(move |pcm| {
            let mut cmd = std::process::Command::new("whisper-cli");
            cmd.arg("-m").arg(&path).args(["-nt", "-f", "-"]);
            let mut wav = std::io::Cursor::new(Vec::new());
            {
                let mut w = hound::WavWriter::new(&mut wav, spec()).map_err(err)?;
                for x in pcm {
                    w.write_sample((*x * 32767.) as i16).map_err(err)?;
                }
                w.finalize().map_err(err)?;
            }
            run(cmd, wav.get_ref())
        }))
    }
}
fn spec() -> hound::WavSpec {
    hound::WavSpec {
        channels: 1,
        sample_rate: 16000,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    }
}
fn run(mut cmd: std::process::Command, data: &[u8]) -> Result<String, String> {
    use std::process::Stdio;
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(err)?;
    child.stdin.take().unwrap().write_all(data).map_err(err)?;
    let out = child.wait_with_output().map_err(err)?;
    if !out.status.success() {
        return Err("Speech engine failed. Check models and runtime.".into());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}
fn sherpa(app: &AppHandle) -> Result<Recognizer, String> {
    let folder = dir(app)?.join("parakeet");
    if !folder.join("tokens.txt").exists() {
        return Err(format!("Install Parakeet in {}", folder.display()));
    }
    Ok(Box::new(move |pcm| {
        let mut cmd = std::process::Command::new("python");
        cmd.current_dir(&folder)
            .args(["-c", include_str!("parakeet.py")]);
        run(
            cmd,
            &pcm.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<_>>(),
        )
    }))
}
#[tauri::command]
pub async fn start(
    app: AppHandle,
    space: String,
    state: tauri::State<'_, Session>,
    id: String,
    mic: String,
    system: String,
    model: String,
    keep: bool,
    consent: bool,
) -> Result<(), String> {
    if !consent || id.len() != 36 || !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err("Consent or ID missing".into());
    }
    let mut session = state.0.lock().unwrap();
    if session.is_some() {
        return Err("Already recording".into());
    }
    let (exit, stop) = mpsc::channel();
    let (ready, started) = mpsc::channel();
    let handle = std::thread::spawn(move || -> Result<(), String> {
        let a = Queue::default();
        let b = Queue::default();
        let (tx, rx) = mpsc::sync_channel::<(u64, String, Vec<f32>)>(12);
        let (init, loaded) = mpsc::channel();
        let events = app.clone();
        let worker = std::thread::spawn(move || {
            let mut stt = match recognizer(&events, &model) {
                Ok(s) => s,
                Err(e) => {
                    let _ = init.send(Err(e));
                    return;
                }
            };
            let _ = init.send(Ok(()));
            for (t, speaker, pcm) in rx {
                match stt(&pcm) {
                    Ok(text) if !text.trim().is_empty() => {
                        let _ = events
                            .emit("line", json!({"t":t,"speaker":speaker,"text":text.trim()}));
                    }
                    Err(e) => {
                        let _ = events.emit("fault", e);
                    }
                    _ => {}
                }
            }
        });
        loaded.recv().map_err(err)??;
        let _mic = stream(device(&mic)?, false, a.clone(), app.clone())?;
        let _pipe = if system == "default" {
            Some(loopback::start(b.clone(), app.clone())?)
        } else {
            None
        };
        let _sys = if system == "off" || system == "default" {
            None
        } else {
            Some(stream(device(&system)?, false, b.clone(), app.clone())?)
        };
        let mut file = if keep {
            Some(
                hound::WavWriter::create(
                    store::folder(&app, &space)?.join(format!("{id}.wav")),
                    spec(),
                )
                .map_err(err)?,
            )
        } else {
            None
        };
        ready.send(()).map_err(err)?;
        let clock = Instant::now();
        let mut start = 0;
        let mut silence = 0;
        let mut pcm = Vec::new();
        let mut balance = 0.;
        loop {
            let done = !matches!(
                stop.recv_timeout(Duration::from_millis(100)),
                Err(mpsc::RecvTimeoutError::Timeout)
            );
            let (x, l) = take(&a);
            let (y, r) = take(&b);
            let _ = app.emit("levels", (l, r));
            let voice = l.max(r) > 0.008;
            if voice && pcm.is_empty() {
                start = clock.elapsed().as_secs();
            }
            silence = if voice { 0 } else { silence + 1 };
            for (a, b) in x.iter().zip(y) {
                let v = (a + b).clamp(-1., 1.);
                if let Some(w) = file.as_mut() {
                    w.write_sample((v * 32767.) as i16).map_err(err)?;
                }
                if voice || !pcm.is_empty() {
                    pcm.push(v);
                }
            }
            if !pcm.is_empty() {
                balance += l - r;
            }
            if (done || silence >= 6 || pcm.len() >= 128000) && !pcm.is_empty() {
                let speaker = if balance >= 0. { "You" } else { "System" };
                if tx
                    .try_send((start, speaker.into(), std::mem::take(&mut pcm)))
                    .is_err()
                {
                    let _ = app.emit("fault", "Transcriber overloaded. Audio segment skipped.");
                }
                balance = 0.;
            }
            if done {
                break;
            }
        }
        drop(_mic);
        drop(_sys);
        drop(tx);
        if let Some(w) = file {
            w.finalize().map_err(err)?;
        }
        worker.join().map_err(|_| "Speech worker failed")?;
        Ok(())
    });
    if started.recv().is_err() {
        return handle.join().map_err(|_| "Capture worker failed")?;
    }
    *session = Some((exit, handle));
    Ok(())
}
#[tauri::command]
pub async fn stop(state: tauri::State<'_, Session>) -> Result<(), String> {
    let (exit, handle) = state.0.lock().unwrap().take().ok_or("No active capture")?;
    let _ = exit.send(());
    handle.join().map_err(|_| "Capture failed")?
}
