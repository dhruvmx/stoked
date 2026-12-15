export type Line = { speaker: string; t: number; text: string };
export type Task = {
  text: string;
  owner: string;
  due: string;
  done: boolean;
  index: number;
};
export type Meeting = {
  id: string;
  title: string;
  date: number;
  lines: Line[];
  notes: string;
  brief: string;
  clips: number[];
  tasks: Task[];
  template: string;
  sample?: boolean;
};
export type EventRow = {
  title: string;
  time: number;
  info: string;
  auto: boolean;
  sample?: boolean;
};
export const templates: Record<string, string> = {
  "Executive Brief":
    "Summarize key decisions, blockers and outcomes for leadership.",
  "Sales MEDDIC":
    "Extract Metrics, Economic Buyer, Decision Criteria, Decision Process, Pain and Champion.",
  "Engineering Standup":
    "Separate shipped work, next steps and engineering blockers.",
  "1:1": "Capture coaching feedback, concerns and commitments.",
};
export const models: Record<string, string> = {
  Ollama: "qwen2.5:7b",
  OpenAI: "gpt-4o-mini",
  Anthropic: "claude-sonnet-4-5",
  Gemini: "gemini-2.5-flash",
  Groq: "llama-3.3-70b-versatile",
};
export function meeting(title: string, template = "Executive Brief"): Meeting {
  return {
    id: crypto.randomUUID(),
    title,
    date: Date.now(),
    lines: [],
    notes: "",
    brief: "",
    tasks: [],
    clips: [],
    template,
  };
}
export function initial(sample = true) {
  const meetings: Meeting[] = [],
    events: EventRow[] = [];
  if (sample) {
    const demos = [
      [
        "Acme Corp — Enterprise Pilot",
        "Acme InfoSec cleared local bot-free capture for the 250-seat pilot.",
        "Could we include Okta SAML SSO without an Enterprise minimum?",
        "We agreed to bundle SSO into Pro at $24 per seat.",
        "Legal needs the SOC 2 bridge letter by Friday.",
        "Send SOC 2 bridge letter",
      ],
      [
        "Local Whisper v3 Latency Review",
        "The new decoder cut latency by 38% on M3.",
        "Can we keep the model warm?",
        "We decided to unload after five idle minutes.",
        "Measure memory on Windows before launch.",
        "Benchmark Windows memory",
      ],
      [
        "Northstar AI — MEDDIC Discovery",
        "RevOps wants faster HubSpot writeback.",
        "Our biggest objection is sync latency.",
        "We agreed to pilot a webhook integration.",
        "Share a sample payload this week.",
        "Share webhook payload",
      ],
      [
        "Weekly Design & Ship Standup",
        "The island now responds to the microphone.",
        "How long is the spring transition?",
        "We agreed to freeze the 280ms motion spec.",
        "Publish the design notes today.",
        "Publish motion spec",
      ],
    ];
    demos.forEach(([title, a, b, c, d, task], i) => {
      const m = meeting(title);
      m.date -= 86400000 * i;
      m.sample = true;
      m.brief = c;
      m.clips = [1];
      m.lines = [a, b, c, d].map((text, j) => ({
        speaker: ["Marcus Vance", "Priya Nair", "You", "Devon Lee"][j],
        text,
        t: [23, 252, 1120, 1145][j],
      }));
      m.tasks = [
        {
          text: task,
          owner: i % 2 ? "Devon" : "You",
          due: new Date(Date.now() + 86400000 * (i + 1))
            .toISOString()
            .slice(0, 10),
          done: i === 3,
          index: 3,
        },
      ];
      meetings.push(m);
    });
    [
      "Series B Pipeline Sync",
      "Q1 macOS Core Architecture",
      "Design Critique: Dynamic Island",
    ].forEach((title, i) =>
      events.push({
        title,
        time: Date.now() + 3600000 * (1 + i * 1.5),
        auto: false,
        sample: true,
        info: [
          "Zoom · Marcus Vance, Priya Nair",
          "Google Meet · Devon Lee",
          "Teams · Design Studio",
        ][i],
      }),
    );
  }
  return {
    meetings,
    events,
    templates: { ...templates },
    rules: [] as { match: string; tag: string }[],
    settings: {
      name: sample ? "Elena Rostova" : "You",
      template: "Executive Brief",
      semantic: false,
      confirm: true,
      chime: false,
      keep: false,
      days: 0,
      mic: "",
      system: "off",
      webSpeech: "Off",
      stt: "distil-small.en",
      provider: "Ollama",
      model: models.Ollama,
    },
  };
}
export type Workspace = ReturnType<typeof initial>;
export const stamp = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export function markdown(m: Meeting) {
  return [
    "# " + m.title,
    new Date(m.date).toLocaleString(),
    "## Quick notes",
    m.notes,
    "## Key decisions",
    m.brief,
    "## Tasks",
    ...m.tasks.map(
      (t) =>
        "- [" +
        (t.done ? "x" : " ") +
        "] " +
        t.text +
        " · " +
        t.owner +
        " " +
        t.due,
    ),
    "## Transcript",
    ...m.lines.map(
      (q, i) =>
        (m.clips.includes(i) ? "★ " : "") +
        stamp(q.t) +
        " " +
        q.speaker +
        " — " +
        q.text,
    ),
  ].join("\n\n");
}
export function calendar(ics: string) {
  return ics
    .replace(/\r?\n[ \t]/g, "")
    .split("BEGIN:VEVENT")
    .slice(1)
    .flatMap((block) => {
      const title = block.match(/SUMMARY:(.+)/)?.[1];
      const dt = block.match(
        /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)/,
      );
      if (!dt || !title) return [];
      const [, y, m, d, h, min, s, z] = dt,
        time = Date.parse(
          y + "-" + m + "-" + d + "T" + h + ":" + min + ":" + s + z,
        );
      return time > Date.now()
        ? [
            {
              title,
              time,
              info: block.match(/LOCATION:(.+)/)?.[1] || "Calendar",
              auto: false,
            },
          ]
        : [];
    });
}
export const disclosure =
  "Hi everyone, I'm using local AI notes for accessibility/action items — let me know if anyone prefers I pause.";
export const legal: Record<string, string> = {
  "Privacy Policy":
    "Stoked stores meeting text, tasks, preferences and calendar entries in this browser profile or a local desktop database. Anyone with access to this profile may be able to read them. Audio is discarded by default. Retained audio stays on this device. Local accounts are specific to this profile. No telemetry is collected. Ollama receives prompts on localhost. Model downloads contact Hugging Face. Optional web transcription sends speech segments through the Stoked server to your selected provider. Approved cloud requests share selected excerpts or the current meeting with the chosen provider. Webhook delivery shares the displayed task or notes with your configured recipient. Their retention policies apply. Webhook addresses are session-only. Saved provider keys are encrypted under your local password. Exports, backups and third-party copies are outside local deletion controls.",
  "Terms of Service":
    "You are responsible for obtaining permission to record, process, store and share participant data. Check applicable laws, workplace rules and contracts before each meeting. Stop if permission is withdrawn. Verify summaries and assignments against original sources. Stoked is provided as is under the MIT license without warranty, subject to applicable law.",
  "Acceptable Use":
    "Use only with authorized participants and devices. Do not conduct covert surveillance, impersonate others, bypass access controls or disclose confidential information without authority. Limit access and retention to the purpose participants agreed to.",
  "Open-source licenses":
    "Stoked, React, Vite, Tailwind CSS, Framer Motion, whisper.cpp and sherpa-onnx use MIT licenses. Tauri uses MIT or Apache-2.0. CPAL uses Apache-2.0. SQLite is public domain. Geist and Sora use SIL OFL. Model weights have separate license terms. See the repository notices for dependencies.",
};
export interface PhaseTwoSync {
  signIn(): Promise<void>;
  sync(workspace: Workspace): Promise<Workspace>;
}
