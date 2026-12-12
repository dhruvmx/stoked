use super::*;
#[cfg(target_os = "windows")]
pub(super) fn start(q: Queue, app: AppHandle) -> Result<Stream, String> {
    stream(
        cpal::default_host()
            .default_output_device()
            .ok_or("No output")?,
        true,
        q,
        app,
    )
}
#[cfg(not(target_os = "windows"))]
pub(super) struct Pipe(std::process::Child);
#[cfg(not(target_os = "windows"))]
impl Drop for Pipe {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}
#[cfg(not(target_os = "windows"))]
pub(super) fn start(q: Queue, app: AppHandle) -> Result<Pipe, String> {
    use std::process::{Command, Stdio};
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("swift");
        c.args(["-e", include_str!("system.swift")]);
        c
    };
    #[cfg(not(target_os = "macos"))]
    let mut cmd = {
        let mut c = Command::new("parec");
        c.args([
            "--device=@DEFAULT_MONITOR@",
            "--raw",
            "--format=float32le",
            "--rate=16000",
            "--channels=1",
        ]);
        c
    };
    let mut pipe = Pipe(cmd.stdout(Stdio::piped()).spawn().map_err(err)?);
    let mut out = pipe.0.stdout.take().unwrap();
    std::thread::spawn(move || {
        let mut block = [0; 640];
        while out.read_exact(&mut block).is_ok() {
            let mut queue = q.lock().unwrap();
            queue.extend(
                block
                    .chunks_exact(4)
                    .map(|b| f32::from_le_bytes(b.try_into().unwrap())),
            );
            while queue.len() > 32000 {
                queue.pop_front();
            }
        }
        let _ = app.emit("system-ended", ());
    });
    Ok(pipe)
}
