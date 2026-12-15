# Stoked

**Friday or Monday?** Watch Stoked find the launch date in a meeting transcript, jump to the original quote, and turn the decision into a task.

https://github.com/user-attachments/assets/ec21452d-863a-4fd7-b79d-046456b81f19

[Watch the 30-second demo](https://github.com/user-attachments/assets/ec21452d-863a-4fd7-b79d-046456b81f19) · [English captions](docs/Stoked.vtt)

<details>
<summary>Read the transcript and demo notes</summary>

**Sam** — Wait, are we launching Friday or Monday?

Stoked takes notes. No bot joins your call. Get permission, start a capture, and follow the live transcript.

After the call, ask Stoked, “When do we launch?” Click the timestamp to see the original quote.

**Alex** — Friday’s the rehearsal. We launch Monday.

Generate notes to see what you decided, and check off your follow-up.

Stoked. Local-first meeting notes.

*This walkthrough uses the Stoked desktop interface with fictional meeting data, scripted AI responses and synthetic voices. See the setup instructions below to configure transcription and AI models.*

</details>

A local-first meeting notebook for Tauri 2 and the web. The React 19 interface runs on Vite, TypeScript, Tailwind 4 and Framer Motion. The Rust application owns capture, SQLite, transcription and AI requests. Sign in locally without Google, telemetry or a meeting bot.

## Download and deployment

[Web app](https://stoked-dhruvmx.vercel.app/) · [Windows x64 release](https://github.com/dhruvmx/stoked/releases/latest)

Unzip the whole Windows archive into a writable folder and open stoked.exe. Keep the DLLs alongside it. Requires Microsoft WebView2 Runtime. This portable build is unsigned and does not install an updater. Compare the ZIP SHA-256 with the release checksum before use. Install speech weights via Settings and run Ollama separately for offline summaries.

Deploy the repository root as Vite on Vercel with npm ci and npm run build. Three Node functions provide GET /api/health and POST /api/stoked/chat and /api/stoked/transcribe. No shared provider credentials or server-side meeting storage. The API accepts explicit approval, validates origins, restricts destinations, caps the payload at 2 MiB and limits each instance to 24 concurrent requests. Keys and content pass through the server for provider calls. The handlers do not persist them. Platform and provider retention policies apply. Before high-volume deployment, configure edge rate limiting and budget alerts, run concurrency tests against representative workloads and check platform logs for errors. Per-instance limits are not a global quota. The health route reports function availability only.

## Run

Use Node 24 and npm. From the repository root, run these commands.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173/#/home when Vite listens on IPv4, or use the exact local URL Vite prints. Stick with one address. Browsers isolate data by hostname and port. The browser uses localStorage and Web Audio. Microphone levels and optional shared-tab audio are real. Manual notes are the default. For optional browser transcription save a Groq or OpenAI key, choose that provider under Cloud transcription and approve each recording. A local AudioWorklet emits short mono 16 kHz WAV segments for transcription. Browser speaker names are not inferred. Disable automatic audio deletion to download WebM on stop. The browser does not run native speech models. Browser storage and desktop storage are separate. Keep one tab open for editing.

For desktop, install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), stable Rust, CMake, a C++ compiler and libclang for bindgen. Use MSVC on Windows. Linux also needs ALSA development headers. Stop the web dev command before running desktop since Tauri starts Vite on the same port.

```sh
pnpm tauri dev
```

The npm equivalent is `npm run tauri -- dev`. CPU Whisper is enabled by default. Use `npm run tauri -- dev --features metal` on a configured Mac or `--features vulkan` with a Vulkan SDK. A Rust build with `--no-default-features` looks for whisper-cli on PATH.

## Local accounts and workspaces

Choose **Create account**, enter an email identifier, choose a workspace name and use a password with at least 12 characters. This creates a local account in this browser origin or desktop app. There is no email verification, reset service, cloud account or team sharing. Keep your password safe. Reloading signs you out. The first account inherits the previous local notebook, including any sample content. Create it before sharing the device. Other accounts and new workspaces start empty.

Open the workspace name above New Capture to create, rename or switch workspaces, or sign out. Each workspace has separate meetings, tasks, search, templates, calendar and provider keys. Finish recording and pending AI requests before switching. Clearing workspace data leaves the local account, saved keys and other workspaces in place. Use Remove key to delete each saved credential.

## Bring your own API key

1. In **Settings → AI Models**, select OpenAI, Anthropic, Gemini or Groq and enter a model ID available to your account. Ollama remains the default.
2. Paste your personal API key. Choose **Use for session**, or check **Save encrypted** and select **Save key**. A session key replaces a saved key for that provider. Temporary keys clear when you switch workspaces, sign out or reload.
3. **Test connection** sends a short prompt without meeting data after confirmation. Cloud requests may cost money. Requests use the desktop Rust client or the Vercel API in production and localhost Vite middleware in development and preview. A static dist folder alone cannot proxy BYOK requests.
4. Select **Generate notes** or ask about a meeting. Confirm the destination and preview before sending. Secrets are excluded from meeting exports. Do not put API keys into notes or templates.

## First capture

1. Review Settings → Audio & Bot-Free Capture. Check your microphone, recording consent and retention choices. Enable system audio if appropriate. The default is microphone only.
2. In desktop Settings → AI Models, download distil-small.en (English) or large-v3-turbo-q5_0. The download goes directly from Hugging Face to app-local data. Check model licenses before use. Weights are not bundled.
3. Install Ollama separately. Run `ollama pull qwen2.5:7b` and ensure its local service is running on 127.0.0.1:11434. Optionally run `ollama pull nomic-embed-text` and enable semantic retrieval. Without Ollama you can still take notes and find quotes. Browser access may require allowing the localhost origin in Ollama.
4. Select New Capture. Inform participants and obtain the necessary permissions before recording. Use the island to highlight the last completed quote, mark incoming segments as voice memos, ask for a recap, or stop. A quiet mic triggers a warning after roughly three seconds. Silence can also mean nobody is talking.
5. Ask AI with Ctrl/Cmd K. Click a result to return to the source line. Transcript timestamps mark voiced chunks, not word boundaries. Clips reference text. The local model refreshes notes every eight segments and at stop when available. Review generated assignments before sharing.

Sample meetings are labeled. Settings → Storage lets you export or clear them. Calendar import reads future local or UTC DTSTART entries in an .ics file. Import replaces the schedule. Refresh by importing again. Recurrence expansion, named time zones and account sync are not implemented. Auto-Capture prompts at the scheduled time while Stoked is running and idle. It never bypasses consent. Cloud sync remains reserved for Phase 2. There is no Google login.

## Audio and models

- CPAL reads f32 or i16 samples. Rust downmixes and resamples to mono 16 kHz. Energy-based activity detection groups speech into chunks of up to eight seconds, with a bounded transcription queue. If the machine falls behind, a warning reports dropped chunks. Use headphones to reduce echo.
- Windows uses CPAL's WASAPI output loopback. Linux uses parec with the default monitor (PulseAudio or PipeWire with Pulse compatibility). macOS 13+ uses a Swift ScreenCaptureKit helper and requires Swift on PATH and system capture permissions. The Mac and Linux helpers need device validation. Select a monitor input explicitly if appropriate.
- Live labels distinguish the dominant microphone or system channel. Optional offline diarization requires retained WAV audio. Before capture turn off Auto-Delete. Install `python -m pip install -r src-tauri/src/audio/requirements.txt` into the Python environment on PATH. In the local data directory put compatible sherpa-onnx pyannote segmentation and speaker embedding files in `diarization/segmentation.onnx` and `diarization/embedding.onnx`. Select Identify speakers after stopping. This assigns a speaker per transcript chunk, so overlapping voices may be mislabeled.
- Optional Parakeet runs through a local Python sherpa-onnx adapter using the same requirements. Install a compatible NVIDIA Parakeet TDT transducer export with 128 feature dimensions under `parakeet/` as encoder.onnx, decoder.onnx, joiner.onnx and tokens.txt. Choose Parakeet in Settings. This experimental adapter reloads weights for each segment. External model downloads, acceleration and Python adapters require independent validation.
- App-local data lives under `app.stoked.notes` in LocalAppData on Windows, Application Support on macOS or the XDG data directory on Linux. SQLite holds a transactional workspace document, transcript FTS5 index and sqlite-vec features. Signed word hashes provide offline matching. Optional Ollama embeddings are cached locally and interleaved with lexical results.

## Privacy and integrations

Account metadata, remembered API keys and browser workspace contents use AES-GCM with a key derived via PBKDF2-SHA256 (600,000 iterations and a random per-account salt). Desktop meeting databases and retained audio are separate per workspace and unencrypted on disk. Local sign-in does not protect against another user with filesystem access, malicious browser extensions or a compromised device. Protect your OS account. Automatic audio deletion means raw audio is processed in memory without retaining a recording. When retention is enabled, desktop WAVs are removed with expired meetings at startup or hourly while idle. Database reset clears workspace data, indexes, cached vectors and retained WAVs. It does not erase downloaded models, exported files, browser downloads, backups, provider logs or third-party copies.

Use locally installed Ollama models for offline operation. Cloud providers require a personal API key and explicit confirmation for each prompt. Cloud models, webhooks and local model services are operated independently. Review their terms before sharing sensitive information. Templates, notes and transcript excerpts can contain untrusted text. Stoked does not execute model outputs.

Workflows accepts session-only HTTPS webhook endpoints. Action Items sends a confirmed JSON payload with a single `text` field. Use an incoming Slack webhook or configure an automation bridge to map this payload into Notion, Linear or HubSpot. These are generic webhook destinations. No provider OAuth or native CRM schema management is included. Browser endpoints must support CORS.

## Development

```sh
npm test
npm run build
cd src-tauri
cargo check
cargo test
cargo build
```

The six routes use hash navigation for embedded webviews. The main window owns state. A BroadcastChannel connects the transparent overlay and popover. The interface is based on the supplied Stitch designs with local icons, initials and sample data. Idle memory depends on the OS webview and has not been benchmarked. The Windows release is a beta. Validate recording, privacy controls, integrations and model accuracy in your environment before using it for sensitive calls.

MIT. See [license](LICENSE) and [third-party notices](public/NOTICE.txt).
