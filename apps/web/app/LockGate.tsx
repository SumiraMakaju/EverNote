"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import Sprig from "./Sprig";

type Info = { configured: boolean; unlocked: boolean };
const IDLE_MS = 5 * 60 * 1000;

export default function LockGate({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    invoke<Info>("lock_status").then(setInfo, () => setError("Open EverNote from the desktop app, not from a browser."));
  }, []);

  const lockNow = useCallback(async () => {
    await invoke("lock_app");
    setInfo({ configured: true, unlocked: false });
  }, []);

  // Locks itself after five minutes without any activity.
  useEffect(() => {
    if (!info?.unlocked) return;
    const reset = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void lockNow(), IDLE_MS);
    };
    const events = ["keydown", "pointerdown", "mousemove"];
    reset();
    events.forEach((name) => window.addEventListener(name, reset));
    return () => {
      window.clearTimeout(timer.current);
      events.forEach((name) => window.removeEventListener(name, reset));
    };
  }, [info?.unlocked, lockNow]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!info) return;
    if (!info.configured && password !== again) return setError("The two passwords are different.");
    setBusy(true);
    setError("");
    try {
      await invoke(info.configured ? "unlock_app" : "set_password", { password });
      setPassword("");
      setAgain("");
      setInfo({ configured: true, unlocked: true });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!info) return <p className="empty" role={error ? "alert" : undefined}>{error || "Loading…"}</p>;

  if (info.unlocked) {
    return (
      <>
        {children}
        <button className="lock-now" onClick={() => void lockNow()}>Lock</button>
      </>
    );
  }

  return (
    <div className="lock-screen">
      <div className="lock-card">
        <Sprig className="corner left" />
        <Sprig className="corner right" mirror />
        <h1>EverNote</h1>
        <form onSubmit={submit}>
          <p>{info.configured ? "Enter your password to open your diary." : "Choose a password to protect EverNote. Use at least 10 characters."}</p>
          <input type="password" aria-label="Password" placeholder="Password" autoFocus value={password}
            autoComplete={info.configured ? "current-password" : "new-password"} onChange={(e) => setPassword(e.target.value)} />
          {!info.configured && (
            <input type="password" aria-label="Repeat password" placeholder="Repeat password" value={again}
              autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} />
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy || !password}>{info.configured ? "Unlock" : "Set password"}</button>
        </form>
      </div>
    </div>
  );
}