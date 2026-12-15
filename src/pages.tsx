import { useState, useEffect } from "react";
import {
  ArrowRight,
  Video,
  Sparkles,
  CalendarDays,
  ArrowUpRight,
  Scissors,
  Plus,
  Check,
  Download,
  Search,
  Send,
  AudioLines,
  Copy,
} from "lucide-react";
import {
  history,
  db,
  ui,
  go,
  save,
  file,
  query,
  diarize,
  brief,
  route,
  active,
  notice,
  push,
  hooks,
  capture,
  desktop,
  refresh,
} from "./runtime";
import { calendar, markdown, stamp, type Meeting, type Task } from "./model";
export function Toggle({
  on,
  change,
  label,
}: {
  on: boolean;
  change: () => void;
  label: string;
}) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={change}>
      <i />
    </button>
  );
}
const tasks = () => db.meetings.flatMap((m) => m.tasks.map((t) => ({ m, t })));
const time = (n: number) =>
  new Date(n).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const day = (n: number) =>
  new Date(n).toLocaleDateString([], { month: "short", day: "numeric" });
const link = (m: Meeting, i?: number) =>
  "#/meetings/" + m.id + (i === undefined ? "" : "/" + i);
export function Home({ list = false }) {
  const [filter, set] = useState("");
  const upcoming = db.events
    .filter((e) => e.time > Date.now())
    .sort((a, b) => a.time - b.time);
  const live = ui.phase === "Recording";
  const pending = tasks()
    .filter((x) => !x.t.done)
    .sort((a, b) => (a.t.due || "z").localeCompare(b.t.due || "z"));
  return (
    <>
      <header>
        <div>
          <h1>
            {list
              ? "Meetings"
              : "Good " +
                (new Date().getHours() < 12
                  ? "morning"
                  : new Date().getHours() < 18
                    ? "afternoon"
                    : "evening") +
                ", " +
                db.settings.name.split(" ")[0]}
          </h1>
          <p>
            {list
              ? db.meetings.length + " local calls"
              : upcoming.length +
                " upcoming calls · " +
                (live ? "1 bot-free capture active" : "Ready for capture")}
          </p>
        </div>
        {live ? (
          <a className="button" href={link(active()!)}>
            <i className="dot" /> Return to Live Call <ArrowRight />
          </a>
        ) : (
          <label className="button">
            <CalendarDays /> Import calendar
            <input
              type="file"
              hidden
              accept=".ics"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const entries = calendar(await f.text());
                if (!entries.length)
                  return notice("No upcoming UTC or local events found");
                db.events = entries;
                save();
              }}
            />
          </label>
        )}
      </header>
      {!list && (
        <section>
          <div className="row">
            <h2>Up Next</h2>
            <small>
              {upcoming.some((e) => e.sample)
                ? "Sample calendar"
                : "Local calendar"}
            </small>
          </div>
          <div className="three">
            {upcoming.map((e, i) => (
              <article key={i}>
                <div className="row items-start">
                  <div>
                    <small className="cyan">
                      {day(e.time)} · {time(e.time)}
                    </small>
                    <h3>{e.title}</h3>
                    <p>{e.info}</p>
                  </div>
                  <button title="Capture now" onClick={() => capture(e.title)}>
                    <Video />
                  </button>
                </div>
                <div className="row borderline">
                  Auto-Capture
                  <Toggle
                    label={"Auto-Capture " + e.title}
                    on={e.auto}
                    change={() => {
                      e.auto = !e.auto;
                      save();
                    }}
                  />
                </div>
              </article>
            ))}
          </div>
          {!upcoming.length && (
            <p>Import an .ics file to schedule capture prompts.</p>
          )}
        </section>
      )}
      <div className={list ? "" : "split"}>
        <section>
          <div className="row">
            <h2>{list ? "All Meetings" : "Recent Meetings"}</h2>
            {list ? (
              <label className="inline">
                <Search />
                <input
                  placeholder="Filter meetings"
                  value={filter}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            ) : (
              <a href="#/meetings">
                View all <ArrowRight />
              </a>
            )}
          </div>
          <div className="two">
            {db.meetings
              .filter((m) =>
                (m.title + m.notes + m.brief)
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
              )
              .slice(0, list ? undefined : 6)
              .map((m) => (
                <a key={m.id} href={link(m)} className="card">
                  <div className="row">
                    <small>
                      {day(m.date)} · {time(m.date)}
                    </small>
                    <ArrowUpRight />
                  </div>
                  <h3>{m.title}</h3>
                  <p className="line-clamp-2">
                    {m.brief ||
                      m.notes ||
                      m.lines.at(-1)?.text ||
                      "No notes yet"}
                  </p>
                  <div className="inline mt-auto pt-4 flex-wrap">
                    {m.sample && <span className="chip">Sample</span>}
                    <small>
                      {m.tasks.length}{" "}
                      {m.tasks.length === 1 ? "action" : "actions"}
                    </small>
                    {db.rules
                      .filter(
                        (r) =>
                          r.match &&
                          (
                            m.title +
                            " " +
                            m.brief +
                            " " +
                            m.lines.map((l) => l.text).join(" ")
                          )
                            .toLowerCase()
                            .includes(r.match.toLowerCase()),
                      )
                      .map((r, i) => (
                        <span key={i} className="chip">
                          {r.tag}
                        </span>
                      ))}
                  </div>
                </a>
              ))}
          </div>
          {!db.meetings.length && (
            <p>Start a capture to save your first meeting.</p>
          )}
        </section>
        {!list && (
          <article>
            <div className="row">
              <h2>Due Action Items</h2>
              <span className="chip">{pending.length}</span>
            </div>
            {pending.slice(0, 6).map(({ m, t }, i) => (
              <div className="task borderline" key={i}>
                <Done t={t} />
                <a href={link(m, t.index)}>
                  {t.text}
                  <p>{m.title}</p>
                  <small className="amber">{t.due || "No deadline"}</small>
                </a>
              </div>
            ))}
            <a className="borderline" href="#/actions">
              All action items <ArrowRight />
            </a>
          </article>
        )}
      </div>
    </>
  );
}
function Done({ t }: { t: Task }) {
  return (
    <button
      className="check"
      aria-label="Toggle task"
      aria-pressed={t.done}
      onClick={() => {
        t.done = !t.done;
        save();
      }}
    >
      {t.done && <Check />}
    </button>
  );
}
function Item({
  m,
  t,
  board = false,
}: {
  m: Meeting;
  t: Task;
  board?: boolean;
}) {
  return (
    <div className="task borderline">
      <Done t={t} />
      <div className="grow min-w-0">
        <input
          aria-label="Task"
          style={{ textDecoration: t.done ? "line-through" : "" }}
          value={t.text}
          onChange={(e) => {
            t.text = e.target.value;
            save();
          }}
        />
        {board && (
          <a href={link(m, t.index)}>
            <p>
              {m.title} · {stamp(m.lines[t.index]?.t || 0)}
            </p>
            <p className="line-clamp-2">{m.lines[t.index]?.text}</p>
          </a>
        )}
        <div className="row flex-wrap">
          <input
            className="owner"
            aria-label="Assignee"
            value={t.owner}
            onChange={(e) => {
              t.owner = e.target.value;
              save();
            }}
          />
          <input
            type="date"
            value={t.due}
            onChange={(e) => {
              t.due = e.target.value;
              save();
            }}
          />
        </div>
        {board && (
          <div className="inline flex-wrap mt-3">
            {["Markdown", ...Object.keys(hooks)].map((s) => (
              <button
                className="tiny"
                key={s}
                onClick={() => {
                  const text =
                    "- [" +
                    (t.done ? "x" : " ") +
                    "] " +
                    t.text +
                    " · " +
                    t.owner +
                    " " +
                    t.due +
                    " · " +
                    m.title;
                  s === "Markdown" ? file("task.md", text) : void push(s, text);
                }}
              >
                {s}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
export function Actions() {
  const all = tasks();
  return (
    <>
      <header>
        <div>
          <h1>Action Items & Follow-Ups</h1>
          <p>Commitments across all meetings, linked to timestamped quotes.</p>
        </div>
        <button
          onClick={() =>
            file(
              "actions.md",
              all
                .map(
                  ({ m, t }) =>
                    "- [" +
                    (t.done ? "x" : " ") +
                    "] " +
                    t.text +
                    " · " +
                    t.owner +
                    " " +
                    t.due +
                    " · " +
                    m.title,
                )
                .join("\n"),
            )
          }
        >
          <Download /> Markdown
        </button>
      </header>
      <div className="three items-start">
        {["My Tasks", "Assigned to Others", "Completed"].map((label, i) => {
          const group = all.filter(
            ({ t }) =>
              (t.done
                ? 2
                : ["You", db.settings.name].includes(t.owner)
                  ? 0
                  : 1) === i,
          );
          return (
            <article key={label}>
              <div className="row">
                <h2>{label}</h2>
                <small>{group.length} tasks</small>
              </div>
              {group.map(({ m, t }) => (
                <Item key={m.id + m.tasks.indexOf(t)} m={m} t={t} board />
              ))}
            </article>
          );
        })}
      </div>
    </>
  );
}
export function Ask({ m }: { m?: Meeting }) {
  const [q, set] = useState("");
  const scope = m?.id || "all";
  const turns = history.filter((t) => t.scope === scope);
  if (ui.scope === scope)
    turns.push({
      scope,
      answer: ui.answer,
      question: ui.question,
      refs: ui.refs,
    });
  useEffect(() => {
    if (turns.length)
      document
        .querySelector(".answer:last-of-type")
        ?.scrollIntoView({ block: "nearest" });
  }, [turns.length]);
  return (
    <>
      {!m && (
        <header>
          <div>
            <h1>Cross-Meeting Intelligence</h1>
            <p>Querying {db.meetings.length} local calls</p>
          </div>
          <span className="chip">All Calls Scope</span>
        </header>
      )}
      {!turns.length && !m && (
        <div className="center">
          <Sparkles size={38} />
          <h2>What would you like to know?</h2>
          {[
            "What were our top customer objections?",
            "Which decisions did we make?",
            "What is due this week?",
          ].map((s) => (
            <button key={s} onClick={() => set(s)}>
              {s}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
      {turns.map((turn, k) => (
        <article className="answer" key={k}>
          <h3>{turn.question}</h3>
          <div className="inline violet">
            <Sparkles /> Stoked
          </div>
          <div className="whitespace-pre-wrap">
            {turn.answer || "Thinking…"}
          </div>
          {turn.refs.map(({ m, i }, n) => (
            <a className="borderline" key={n} href={link(m, i)}>
              <small className="violet">
                [{n + 1}] {m.title} · {stamp(m.lines[i].t)}
              </small>
              <p>{m.lines[i].text}</p>
            </a>
          ))}
        </article>
      ))}
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim() && !ui.busy) {
            void query(q, m);
            set("");
          }
        }}
      >
        <Sparkles />
        <input
          id="ask"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder={
            m ? "Ask AI about this meeting…" : "Ask AI across all meetings…"
          }
        />
        <kbd>⌘ K</kbd>
        <button className="primary" disabled={ui.busy}>
          <Send />
        </button>
      </form>
    </>
  );
}
export function Workspace({ m }: { m: Meeting }) {
  const speakers = new Map<string, number>();
  for (const { speaker } of m.lines)
    if (!speakers.has(speaker)) speakers.set(speaker, speakers.size);
  const index = Number(route()[2]);
  const live = m === active() && ui.phase === "Recording";
  useEffect(() => {
    if (live && !Number.isFinite(index))
      document
        .getElementById("line-" + (m.lines.length - 1))
        ?.scrollIntoView({ block: "nearest" });
  }, [m.lines.length]);
  return (
    <>
      <header>
        <div className="grow">
          <input
            className="title"
            aria-label="Meeting title"
            value={m.title}
            onChange={(e) => {
              m.title = e.target.value;
              save();
            }}
          />
          <p>
            {live ? "Live recording · " : ""}
            {day(m.date)} · {time(m.date)} · {speakers.size} speakers{" "}
            {m.sample ? "· Sample" : ""}
          </p>
        </div>
        {desktop && !live && !m.sample && (
          <button onClick={() => diarize(m)}>Identify speakers</button>
        )}
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(markdown(m))
              .then(() => notice("Copied"), notice)
          }
        >
          <Copy /> Copy
        </button>
        <button onClick={() => file("meeting.md", markdown(m))}>
          <Download />
        </button>
      </header>
      <div className="row flex-wrap">
        <div className="inline flex-wrap">
          {Object.keys(db.templates).map((t) => (
            <button
              key={t}
              className={m.template === t ? "selected" : ""}
              onClick={() => {
                m.template = t;
                save();
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <button className="primary" disabled={ui.busy} onClick={() => brief(m)}>
          <Sparkles /> Generate notes
        </button>
      </div>
      <div className="split workspace">
        <section>
          <article>
            <h2>Your Quick Notes</h2>
            <textarea
              aria-label="Quick notes"
              rows={5}
              placeholder="Type freely while Stoked listens…"
              value={m.notes}
              onChange={(e) => {
                m.notes = e.target.value;
                save();
              }}
            />
            <h2 className="borderline">
              <Sparkles /> Key Decisions
            </h2>
            <div className="whitespace-pre-wrap">
              {m.brief || "Generate a brief from your notes and transcript."}
            </div>
            <div className="row borderline">
              <h2>Action Items</h2>
              <button
                onClick={() => {
                  m.tasks.push({
                    text: "New task",
                    owner: "You",
                    due: "",
                    done: false,
                    index: Math.max(0, m.lines.length - 1),
                  });
                  save();
                }}
              >
                <Plus /> Add
              </button>
            </div>
            {m.tasks.map((t, i) => (
              <Item key={i} m={m} t={t} />
            ))}
            <h2 className="borderline">
              <Scissors /> Highlighted Clips
            </h2>
            {!m.clips.length && (
              <p>Use the scissors next to a quote to save it here.</p>
            )}
            {m.clips.map((i) => (
              <a key={i} href={link(m, i)}>
                <small className="cyan">{stamp(m.lines[i].t)}</small>{" "}
                {m.lines[i].text}
              </a>
            ))}
          </article>
          <Ask m={m} />
        </section>
        <article className="transcript">
          <h2>
            <AudioLines /> Live Speaker Transcript
          </h2>
          {!desktop && live && (
            <small className="amber">
              {ui.speech === "Off"
                ? "Manual notes · transcription off"
                : ui.speech === "Stopped"
                  ? "Transcription stopped"
                  : ui.speech + " · cloud transcription"}
            </small>
          )}
          <div className="overflow-auto">
            {m.lines.map((l, i) => (
              <div
                id={"line-" + i}
                key={i}
                className={"quote " + (index === i ? "selected" : "")}
              >
                <div className="row">
                  <strong
                    style={{
                      color: ["#67e8f9", "#c4b5fd", "#6ee7b7", "#fcd19a"][
                        (speakers.get(l.speaker) ?? 0) % 4
                      ],
                    }}
                  >
                    {l.speaker}
                  </strong>
                  <small>{stamp(l.t)}</small>
                  <button
                    title="Toggle clip"
                    onClick={() => {
                      m.clips = m.clips.includes(i)
                        ? m.clips.filter((x) => x !== i)
                        : [...m.clips, i];
                      save();
                    }}
                  >
                    {m.clips.includes(i) ? <Check /> : <Scissors />}
                  </button>
                </div>
                {l.text}
              </div>
            ))}
            {!m.lines.length && <p>Waiting for speech…</p>}
          </div>
        </article>
      </div>
    </>
  );
}
