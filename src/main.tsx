import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "framer-motion";
import {
  AudioLines,
  House,
  Video,
  Sparkles,
  CircleCheck,
  Workflow,
  Settings as Cog,
  Plus,
  X,
  Scissors,
  Mic,
  Square,
  PanelsTopLeft,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Settings, Workflows, Disclosure } from "./settings";
import { Home, Workspace, Actions, Ask } from "./pages";
import { stamp } from "./model";
import {
  db,
  ui,
  boot,
  begin,
  subscribe,
  subscribeMeters,
  readMeters,
  snapshot,
  route,
  go,
  capture,
  refresh,
  control,
  mini,
  desktop,
  active,
  notice,
  overlay,
} from "./runtime";
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/sora/index.css";
import "./style.css";
const links = [
  ["home", "Home", House],
  ["meetings", "Meetings", Video],
  ["ask", "Ask AI", Sparkles],
  ["actions", "Action Items", CircleCheck],
  ["workflows", "Workflows", Workflow],
  ["settings", "Settings", Cog],
] as const;
async function popup() {
  if (!desktop) {
    ui.popup = !ui.popup;
    refresh();
    return;
  }
  const w = await WebviewWindow.getByLabel("mini");
  if (w) return w.setFocus();
  const win = new WebviewWindow("mini", {
    url: "index.html?mini",
    width: 360,
    height: 480,
    title: "Stoked",
    transparent: true,
    decorations: false,
    alwaysOnTop: true,
    resizable: false,
  });
  win.once("tauri://error", (e) => notice(e.payload));
}
function Wave() {
  const levels = useSyncExternalStore(subscribeMeters, readMeters);
  return (
    <span className="wave">
      {[0.45, 0.85, 0.55, 1, 0.68, 0.4, 0.75, 0.35].map((v, i) => (
        <i key={i} style={{ height: 3 + v * Math.max(...levels) * 25 }} />
      ))}
    </span>
  );
}
function Controls() {
  return (
    <>
      <button title="Clip" onClick={() => control("clip")}>
        <Scissors />
        <span>Clip</span>
      </button>
      <button title="Catch Me Up" onClick={() => control("catch")}>
        <Sparkles />
        <span>Catch Me Up</span>
      </button>
      <button
        title="Mark voice memo"
        className={ui.memo ? "selected" : ""}
        onClick={() => control("memo")}
      >
        <Mic />
      </button>
      <button className="danger" onClick={() => control("stop")}>
        <Square fill="currentColor" /> Stop
      </button>
    </>
  );
}
function Mini() {
  const live = ui.phase === "Recording";
  return (
    <article className="mini">
      <div className="row" data-tauri-drag-region>
        <h3>Stoked · Quick Capture</h3>
        <button
          onClick={() => {
            if (mini) void WebviewWindow.getCurrent().close();
            else {
              ui.popup = false;
              refresh();
            }
          }}
        >
          <X />
        </button>
      </div>
      <button
        className="orb"
        disabled={!live && !["Idle", "Ready"].includes(ui.phase)}
        onClick={() => (live ? control("open") : capture())}
      >
        {live ? <Wave /> : <AudioLines size={32} />}
      </button>
      <h2 className="justify-center">
        {live
          ? stamp(ui.elapsed)
          : ui.phase === "Idle"
            ? "New Capture"
            : ui.phase}
      </h2>
      {live && (
        <div className="inline justify-center">
          <Controls />
        </div>
      )}
      <div className="row borderline">
        Template <p>{mini ? ui.miniTemplate : db.settings.template}</p>
      </div>
      <div className="row borderline">
        Mic / System <Levels />
      </div>
      <div>
        {(mini ? ui.peek : active()?.lines.slice(-2))?.map((l, i) => (
          <p className="truncate" key={i}>
            {l.speaker} · {l.text}
          </p>
        ))}
      </div>
      {mini && <small>Confirm new captures in the main window.</small>}
    </article>
  );
}
function Levels() {
  const levels = useSyncExternalStore(subscribeMeters, readMeters);
  return (
    <div>
      {levels.map((x, i) => (
        <div key={i} className="meter">
          <div style={{ width: 100 * x + "%" }} />
        </div>
      ))}
    </div>
  );
}
import { SignIn, Switcher } from "./account";
import { account, current } from "./runtime";
function App() {
  useSyncExternalStore(subscribe, snapshot);
  if (overlay)
    return (
      <div className="floating">
        <button
          data-tauri-drag-region
          className={ui.silent ? "amber" : ""}
          onClick={() => control("popup")}
        >
          <i className="dot" />
          {ui.silent ? "Mic Muted?" : "Stoked ON"} <Levels />
        </button>
        <button
          onClick={() => {
            ui.expanded = !ui.expanded;
            refresh();
          }}
        >
          <Wave />
          {stamp(ui.elapsed)}
        </button>
        {ui.expanded && <Controls />}
      </div>
    );
  if (mini) return <Mini />;
  if (!account()) return <SignIn />;
  const [path, id] = route(),
    page = path || "home",
    m = db.meetings.find((x) => x.id === id);
  const live = ui.phase === "Recording",
    s = db.settings;
  return (
    <>
      <aside>
        <a className="brand" href="#/home" aria-label="Stoked home">
          <img src="/mark.svg" width="32" height="32" alt="" />
          Stoked
        </a>
        <Switcher key={current()!.id} />
        <button
          className="primary new"
          onClick={() => (live ? control("open") : capture())}
        >
          <Plus />
          {live ? "Live Capture" : "New Capture"}
        </button>
        <nav>
          {links.map(([url, label, Icon]) => (
            <a
              href={"#/" + url}
              key={url}
              className={page === url ? "selected" : ""}
            >
              <Icon />
              <span>{label}</span>
              {url === "actions" && (
                <small>
                  {
                    db.meetings.flatMap((m) => m.tasks).filter((t) => !t.done)
                      .length
                  }
                </small>
              )}
            </a>
          ))}
        </nav>
        <a className="profile borderline" href="#/settings">
          <b>
            {s.name
              .split(" ")
              .map((x) => x[0])
              .join("")
              .slice(0, 2)}
          </b>
          <div>
            {s.name}
            <p className="violet">Local plan</p>
          </div>
        </a>
      </aside>
      <div className="island-wrap">
        <motion.div
          className="island"
          layout
          transition={{ type: "spring", stiffness: 410, damping: 32 }}
        >
          <button
            title="Quick capture"
            onClick={() => {
              if (live) {
                ui.expanded = !ui.expanded;
                refresh();
              } else if (ui.phase === "Ready") void control("open");
              else void popup();
            }}
          >
            {live ? (
              <Wave />
            ) : ui.phase === "Ready" ? (
              <Check />
            ) : (
              <AudioLines />
            )}{" "}
            Stoked{" "}
            {live ? (
              <>
                <small>{stamp(ui.elapsed)}</small>
                <i className="dot" />
              </>
            ) : ui.phase !== "Idle" ? (
              ui.phase === "Ready" ? (
                "· Notes Ready ↗"
              ) : (
                ui.phase
              )
            ) : (
              ""
            )}
          </button>
          {live && ui.expanded && <Controls />}
          {(live || ui.phase === "Ready") && (
            <button title="Quick Capture" onClick={popup}>
              <PanelsTopLeft />
            </button>
          )}
        </motion.div>
      </div>
      {live && (
        <button
          onClick={popup}
          className={"assurance " + (ui.silent ? "amber" : "")}
        >
          <i className="dot" />
          {ui.silent ? "Mic Muted?" : "Stoked ON"} <Levels />
        </button>
      )}
      {ui.popup && <Mini />}
      <main key={`${current()!.id}-${page}`}>
        {page === "meetings" ? (
          m ? (
            <Workspace m={m} key={m.id} />
          ) : (
            <Home list />
          )
        ) : page === "ask" ? (
          <Ask />
        ) : page === "actions" ? (
          <Actions />
        ) : page === "workflows" ? (
          <Workflows />
        ) : page === "settings" ? (
          <Settings />
        ) : (
          <Home />
        )}
      </main>
      {ui.consent && (
        <div className="veil">
          <article role="dialog" aria-modal="true">
            <h2>Does everyone agree to recording?</h2>
            <p>
              {ui.consent} ·{" "}
              {s.system === "off"
                ? "Microphone"
                : "Microphone and system audio"}
            </p>
            <p>
              Check all-party consent rules, including California requirements,
              and applicable EU privacy obligations such as GDPR. Get permission
              before proceeding. A chime or chat message alone may be
              insufficient.
            </p>
            {!desktop && (
              <small className="amber">
                {s.webSpeech && s.webSpeech !== "Off"
                  ? s.webSpeech + " cloud transcription · approval required"
                  : "Manual notes · transcription off"}
              </small>
            )}
            <Disclosure />
            <div className="row">
              <button
                onClick={() => {
                  ui.consent = "";
                  refresh();
                }}
              >
                Cancel
              </button>
              <button className="primary" onClick={() => begin(ui.consent)}>
                Everyone agrees · Start
              </button>
            </div>
          </article>
        </div>
      )}
      {ui.notice && (
        <button
          role="status"
          className="toast"
          onClick={() => {
            ui.notice = "";
            refresh();
          }}
        >
          {ui.notice}
          <X />
        </button>
      )}
    </>
  );
}
document.body.classList.toggle("mini-mode", mini || overlay);
if (!mini && !overlay) {
  if (desktop) {
    window.addEventListener("quick", popup);
    window.addEventListener("pin", () => {
      const w = new WebviewWindow("overlay", {
        url: "index.html?overlay",
        width: 550,
        height: 62,
        x: Math.max(0, screen.availWidth - 564),
        y: 18,
        title: "Stoked ON",
        transparent: true,
        decorations: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        focus: false,
      });
      w.once("tauri://error", (e) => notice(e.payload));
    });
    window.addEventListener("unpin", async () => {
      await (await WebviewWindow.getByLabel("overlay"))?.close();
    });
  }

  if (!location.hash) go("home");
  if (!desktop)
    window.addEventListener("hashchange", () => {
      if (!location.hash) location.reload();
    });
  window.addEventListener("keydown", (e) => {
    if (!account()) return;
    if (e.key === "Escape") {
      ui.popup = false;
      ui.consent = "";
      refresh();
    }
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (!document.getElementById("ask")) go("ask");
      setTimeout(() => document.getElementById("ask")?.focus(), 80);
    }
    if (e.shiftKey && e.key.toLowerCase() === "r") {
      e.preventDefault();
      ui.phase === "Recording" ? void control("stop") : capture();
    }
  });
}
const root = createRoot(document.getElementById("root")!);
boot()
  .then(() => root.render(<App />))
  .catch((e) => root.render(<p>Could not open workspace · {String(e)}</p>));
