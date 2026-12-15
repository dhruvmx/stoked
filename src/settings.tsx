import { useState } from "react";
import { Plus, Download, Trash2, Copy } from "lucide-react";
import {
  db,
  ui,
  current,
  save,
  refresh,
  notice,
  purge,
  file,
  hooks,
  download,
  desktop,
} from "./runtime";
import { disclosure, models, legal, markdown } from "./model";
import { ProviderKey } from "./account";
import { Toggle } from "./pages";
export function Workflows() {
  const [name, set] = useState("");
  return (
    <>
      <header>
        <div>
          <h1>Workflows, Templates & Integrations</h1>
          <p>Shape your meeting notes and organize calls automatically.</p>
        </div>
        <button
          className="primary"
          onClick={() => {
            db.rules.push({ match: "", tag: "" });
            save();
          }}
        >
          <Plus /> New Rule
        </button>
      </header>
      <section>
        <h2>AI Note Templates</h2>
        <div className="two">
          {Object.entries(db.templates).map(([t, v]) => (
            <article key={t}>
              <div className="row">
                <h3>{t}</h3>
                <button
                  onClick={() => {
                    db.settings.template = t;
                    save();
                  }}
                >
                  {t === db.settings.template ? "✓ Default" : "Set default"}
                </button>
              </div>
              <textarea
                aria-label={t + " prompt"}
                rows={3}
                value={v}
                onChange={(e) => {
                  db.templates[t] = e.target.value;
                  save();
                }}
              />
              <small>
                Used in {db.meetings.filter((m) => m.template === t).length}{" "}
                calls
              </small>
            </article>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !(name.trim() in db.templates)) {
              db.templates[name.trim()] = "Summarize this meeting.";
              save();
              set("");
            }
          }}
        >
          <input
            placeholder="New template name"
            value={name}
            onChange={(e) => set(e.target.value)}
          />
          <button>
            <Plus /> Add template
          </button>
        </form>
      </section>
      <article>
        <h2>Smart Collections</h2>
        <p>Automatically tag matching titles, decisions and quotes.</p>
        {db.rules.map((r, i) => (
          <div className="row borderline" key={i}>
            <input
              placeholder="Contains…"
              value={r.match}
              onChange={(e) => {
                r.match = e.target.value;
                save();
              }}
            />
            <input
              placeholder="Collection tag"
              value={r.tag}
              onChange={(e) => {
                r.tag = e.target.value;
                save();
              }}
            />
            <button
              title="Delete rule"
              onClick={() => {
                db.rules.splice(i, 1);
                save();
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </article>
      <article>
        <h2>Integrations</h2>
        <p>
          Session-only HTTPS webhooks receive a JSON text field. Use an
          automation bridge for CRM APIs.
        </p>
        {Object.keys(hooks).map((h) => (
          <label key={h} className="row borderline">
            {h}
            <input
              type="password"
              placeholder="https://…"
              value={hooks[h]}
              onChange={(e) => {
                hooks[h] = e.target.value;
                refresh();
              }}
            />
          </label>
        ))}
      </article>
    </>
  );
}
export function Disclosure() {
  return (
    <button
      onClick={() =>
        navigator.clipboard
          .writeText(disclosure)
          .then(() => notice("Disclosure copied"), notice)
      }
    >
      <Copy /> Copy Meeting Chat Disclosure
    </button>
  );
}
export function Settings() {
  const s = db.settings;
  const [tab, set] = useState(0);
  const toggler = (
    k: "semantic" | "confirm" | "keep" | "chime",
    label: string,
    invert = false,
  ) => (
    <div className="row borderline">
      {label}
      <Toggle
        on={s[k] !== invert}
        label={label}
        change={() => {
          s[k] = !s[k];
          save();
        }}
      />
    </div>
  );
  return (
    <>
      <header>
        <div>
          <h1>Settings & Audio Privacy</h1>
          <p>Configure capture, local models and data retention.</p>
        </div>
      </header>
      <div className="inline flex-wrap">
        {[
          "Audio & Bot-Free Capture",
          "AI Models",
          "Storage",
          "Shortcuts",
          "Billing",
          "Legal & Compliance",
        ].map((t, i) => (
          <button
            key={t}
            className={i === tab ? "selected" : ""}
            onClick={() => set(i)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <article>
          <h2>Audio & Bot-Free Capture</h2>
          <label className="row borderline">
            Display name
            <input
              value={s.name}
              onChange={(e) => {
                s.name = e.target.value;
                save();
              }}
            />
          </label>
          <label className="row borderline">
            Microphone
            <select
              value={s.mic}
              onChange={(e) => {
                s.mic = e.target.value;
                save();
              }}
            >
              <option value="">Default input</option>
              {ui.devices.map((d, i) => (
                <option value={d.id} key={i}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="row borderline">
            System Audio Loopback
            <select
              value={s.system}
              onChange={(e) => {
                s.system = e.target.value;
                save();
              }}
            >
              <option value="off">Off</option>
              <option value="default">
                {desktop ? "Default output" : "Share tab audio"}
              </option>
              {desktop &&
                ui.devices.map((d, i) => (
                  <option value={d.id} key={i}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          {toggler("keep", "Auto-Delete Raw Audio After Transcription", true)}
          <p>
            {s.keep
              ? desktop
                ? "Retained WAV in local app data"
                : "Browser downloads WebM when stopped"
              : "Audio stays in memory during capture."}
          </p>
          <h2 className="borderline">Recording consent</h2>
          {toggler("confirm", "Confirm consent before recording")}
          {toggler("chime", "Audible start chime")}
          <Disclosure />
        </article>
      )}
      {tab === 1 && (
        <article>
          <h2>Speech recognition</h2>
          {!desktop && (
            <>
              <label className="row">
                Cloud transcription
                <select
                  value={s.webSpeech || "Off"}
                  onChange={(e) => {
                    s.webSpeech = e.target.value;
                    save();
                  }}
                >
                  <option value="Off">Off · manual notes</option>
                  <option>Groq</option>
                  <option>OpenAI</option>
                </select>
              </label>
              <p>
                For speech recognition, add the corresponding key below. You’ll
                approve audio sharing before each capture. Offline transcription
                is available on desktop.
              </p>
            </>
          )}
          {desktop && (
            <div className="row">
              <select
                disabled={!desktop || !!ui.progress}
                value={s.stt}
                onChange={(e) => {
                  s.stt = e.target.value;
                  save();
                }}
              >
                {["distil-small.en", "large-v3-turbo-q5_0", "Parakeet"].map(
                  (x) => (
                    <option key={x}>{x}</option>
                  ),
                )}
              </select>
              {s.stt === "Parakeet" ? (
                <p>Install sherpa-onnx and weights as described in README.</p>
              ) : (
                <button disabled={!desktop || !!ui.progress} onClick={download}>
                  <Download />
                  {ui.progress || "Download from Hugging Face"}
                </button>
              )}
            </div>
          )}
          {ui.progress && (
            <progress
              max={100}
              value={
                ui.progress.endsWith("%") ? parseInt(ui.progress) : undefined
              }
            />
          )}
          {desktop &&
            toggler(
              "semantic",
              "Semantic retrieval · requires Ollama nomic-embed-text",
            )}
          <h2 className="borderline">Language model</h2>
          <label className="row">
            Provider
            <select
              value={s.provider}
              onChange={(e) => {
                s.provider = e.target.value;
                s.model = current()?.models[s.provider] || models[s.provider];
                save();
              }}
            >
              {Object.keys(models)

                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </select>
          </label>
          <label className="row">
            Model
            <input
              list="models"
              value={s.model}
              onChange={(e) => {
                s.model = e.target.value;
                save();
              }}
            />
          </label>
          <datalist id="models">
            {["qwen2.5:7b", "llama3.2", "gemma2"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          {s.provider !== "Ollama" ? (
            <ProviderKey key={s.provider} provider={s.provider} />
          ) : (
            <p>
              Run Ollama locally on port 11434 with the selected model
              installed.
            </p>
          )}
        </article>
      )}
      {tab === 2 && (
        <article>
          <h2>Local storage</h2>
          <label className="row">
            Delete meetings older than
            <select
              value={s.days}
              onChange={(e) => {
                const n = +e.target.value;
                if (
                  !n ||
                  confirm(
                    "Permanently remove meetings outside this period now?",
                  )
                ) {
                  s.days = n;
                  void purge();
                }
              }}
            >
              {[0, 7, 30, 90, 365].map((x) => (
                <option value={x} key={x}>
                  {x ? x + " days" : "Keep forever"}
                </option>
              ))}
            </select>
          </label>
          <div className="inline flex-wrap">
            <button
              onClick={() => file("stoked.json", JSON.stringify(db, null, 2))}
            >
              Export all JSON
            </button>
            <button
              onClick={() =>
                file(
                  "stoked.md",
                  db.meetings.map(markdown).join("\n\n---\n\n") +
                    "\n\n## Workspace configuration\n" +
                    JSON.stringify({ ...db, meetings: undefined }, null, 2),
                )
              }
            >
              Export Markdown
            </button>
            <button className="danger" onClick={() => purge(true)}>
              Clear current workspace
            </button>
          </div>
        </article>
      )}
      {tab === 3 && (
        <article>
          <h2>Keyboard Shortcuts</h2>
          <p>Ctrl / ⌘ K　Ask AI</p>
          <p>Ctrl / ⌘ Shift R　Start or stop capture</p>
          <p>Escape　Dismiss quick capture</p>
        </article>
      )}
      {tab === 4 && (
        <article>
          <h2>Billing & License</h2>
          <p>
            Local edition · MIT license. Billing and workspace sync are reserved
            for Phase 2.
          </p>
        </article>
      )}
      {tab === 5 &&
        Object.entries(legal).map(([t, v]) => (
          <article key={t}>
            <h2>{t}</h2>
            <p>{v}</p>
            {t === "Open-source licenses" && (
              <a className="violet" href="/NOTICE.txt" download>
                Download license notices
              </a>
            )}
          </article>
        ))}
    </>
  );
}
