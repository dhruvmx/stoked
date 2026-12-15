import { createPortal } from "react-dom";
import { useState, type FormEvent } from "react";
import {
  AudioLines,
  ArrowRight,
  Check,
  ChevronsUpDown,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  LogOut,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import {
  account,
  changeSpace,
  credential,
  current,
  desktop,
  login,
  notice,
  ui,
  updateKey,
  testConnection,
} from "./runtime";

export function SignIn() {
  const [create, mode] = useState(location.hash === "#/signup"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [visible, reveal] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const value = (name: string) => String(data.get(name) || "");
    if (create && value("password") !== value("repeat"))
      return fail("Passwords do not match.");
    wait(true);
    fail("");
    try {
      await login(
        value("email"),
        value("password"),
        create ? value("workspace") : undefined,
      );
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="auth-screen">
      <article className="auth-panel">
        <a className="brand" href={desktop ? "#/home" : "/"}>
          <img src="/mark.svg" width="34" height="34" alt="" />
          Stoked
        </a>
        <div>
          <h1>{create ? "Create an account" : "Sign in to Stoked"}</h1>
          <p>
            {create
              ? "Set up your first local workspace."
              : "Open your meetings, notes and action items."}
          </p>
        </div>
        <form key={String(create)} onSubmit={submit}>
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              required
              maxLength={254}
            />
          </label>
          {create && (
            <label>
              Workspace name
              <input
                name="workspace"
                placeholder="Personal"
                defaultValue="Personal"
                required
                maxLength={48}
              />
            </label>
          )}
          <label>
            Password
            <div className="password-field">
              <input
                name="password"
                required
                type={visible ? "text" : "password"}
                minLength={create ? 12 : 1}
                placeholder={
                  create ? "At least 12 characters" : "Enter your password"
                }
                autoComplete={create ? "new-password" : "current-password"}
              />
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {create && (
            <label>
              Confirm password
              <input
                name="repeat"
                type="password"
                required
                autoComplete="new-password"
                placeholder="Repeat your password"
              />
            </label>
          )}
          {create && (
            <p>
              Keep your password safe. There’s no email recovery. The first
              account inherits any existing local notes on this profile.
            </p>
          )}
          {error && (
            <p role="alert" className="amber">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Opening…" : create ? "Create account" : "Sign in"}
            <ArrowRight />
          </button>
        </form>
        <p className="auth-link">
          {create ? "Already have an account?" : "New to Stoked?"}{" "}
          <button
            disabled={busy}
            onClick={() => {
              mode(!create);
              fail("");
              reveal(false);
            }}
          >
            {create ? "Sign in" : "Create account"}
          </button>
        </p>
        <small className="inline justify-center borderline">
          <LockKeyhole />
          {desktop
            ? "Local to this desktop app"
            : "Local to this browser and address"}
        </small>
      </article>
    </div>
  );
}
export function Switcher() {
  const [open, show] = useState(false),
    [edit, set] = useState<"create" | "rename" | "">(""),
    [error, fail] = useState("");
  const active = current()!,
    user = account()!;
  function close() {
    show(false);
    set("");
    fail("");
  }
  async function run(
    action: Parameters<typeof changeSpace>[0],
    value?: string,
  ) {
    fail("");
    try {
      await changeSpace(action, value);
      close();
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      <button
        className="space-picker"
        aria-label={"Workspaces · " + active.name}
        onClick={() => show(true)}
      >
        <b>{active.name[0].toUpperCase()}</b>
        <span>{active.name}</span>
        <ChevronsUpDown />
      </button>
      {open &&
        createPortal(
          <div
            className="veil"
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
          >
            <article
              className="spaces"
              role="dialog"
              aria-modal="true"
              aria-label="Workspaces"
            >
              <div className="row">
                <div>
                  <h2>Workspaces</h2>
                  <p>{user.email}</p>
                </div>
                <button aria-label="Close" autoFocus onClick={close}>
                  <X />
                </button>
              </div>
              <div className="space-list">
                {user.spaces.map((s) => (
                  <button
                    key={s.id}
                    disabled={ui.changing}
                    className={s.id === active.id ? "selected" : ""}
                    onClick={() =>
                      s.id === active.id ? close() : run("switch", s.id)
                    }
                  >
                    <b>{s.name[0].toUpperCase()}</b>
                    <span>{s.name}</span>
                    {s.id === active.id && <Check />}
                  </button>
                ))}
              </div>
              {edit ? (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      edit,
                      String(new FormData(e.currentTarget).get("name")),
                    );
                  }}
                >
                  <input
                    name="name"
                    aria-label="Workspace name"
                    placeholder="Workspace name"
                    maxLength={48}
                    defaultValue={edit === "rename" ? active.name : ""}
                    required
                    autoFocus
                  />
                  <button className="primary" disabled={ui.changing}>
                    {edit === "create" ? "Create" : "Save"}
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel"
                    onClick={() => set("")}
                  >
                    <X />
                  </button>
                </form>
              ) : (
                <div className="inline flex-wrap">
                  <button onClick={() => set("create")}>
                    <Plus /> New workspace
                  </button>
                  <button onClick={() => set("rename")}>
                    <Pencil /> Rename
                  </button>
                </div>
              )}
              {error && (
                <p className="amber" role="alert">
                  {error}
                </p>
              )}
              <div className="row borderline">
                <small>On this device</small>
                <button disabled={ui.changing} onClick={() => run("logout")}>
                  <LogOut /> Sign out
                </button>
              </div>
            </article>
          </div>,
          document.body,
        )}
    </>
  );
}
export function ProviderKey({ provider }: { provider: string }) {
  const [draft, set] = useState(""),
    [remember, toggle] = useState(false);
  const configured = !!credential(provider);
  const saved = !!current()?.keys[provider];
  async function apply(value: string) {
    try {
      await updateKey(provider, value, remember);
      set("");
    } catch (e) {
      notice(e);
    }
  }
  return (
    <form
      className="provider-form borderline"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim()) void apply(draft.trim());
      }}
    >
      <div className="row">
        <h3 className="inline">
          <KeyRound />
          {provider} API key
        </h3>
        <small>
          {saved ? "Saved locally" : configured ? "Session only" : "No key"}
        </small>
      </div>
      <input
        aria-label={provider + " API key"}
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={
          configured ? "Paste a replacement key" : "Paste your own API key"
        }
        value={draft}
        onChange={(e) => set(e.target.value)}
      />
      <label className="inline">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => toggle(e.target.checked)}
        />
        Save encrypted in {current()?.name}
      </label>
      <p>
        Unsaved keys clear on sign-out, workspace switch or reload. You’ll
        confirm each cloud request. Provider fees may apply.
      </p>
      <div className="inline flex-wrap">
        <button disabled={!draft.trim() || ui.changing} className="primary">
          {remember ? "Save key" : "Use for session"}
        </button>
        {configured && (
          <button
            type="button"
            disabled={ui.busy || ui.changing || !!draft}
            onClick={testConnection}
          >
            Test connection
          </button>
        )}
        {configured && (
          <button
            type="button"
            disabled={ui.changing}
            onClick={() => apply("")}
          >
            Remove key
          </button>
        )}
      </div>
    </form>
  );
}
