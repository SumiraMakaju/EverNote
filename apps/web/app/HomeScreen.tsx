"use client";
import { useEffect, useState } from "react";
import { writingStreak, type JournalEntry } from "@evernote/core";
import { journal } from "../lib/journal";
import Sprig, { Flower } from "./Sprig";

export default function HomeScreen({ onWrite, onOpen }: { onWrite: () => void; onOpen: (entry: JournalEntry) => void }) {
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    journal.search().then(setEntries, () => setFailed(true));
  }, []);

  if (failed) return <p role="alert" className="empty">Could not read your entries.</p>;
  if (!entries) return <p className="empty">Loading…</p>;

  const now = new Date();
  const today = now.toLocaleDateString("en-CA");
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const todays = entries.filter((e) => e.entryDate === today);
  const streak = writingStreak(entries, today);

  return (
    <article className="home">
      <header>
        <div>
          <h2>{greeting}</h2>
          <p>{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        </div>
        <div className="home-art" aria-hidden="true">
          <Flower petal="var(--leaf-2)" core="var(--leaf-1)" className="h1" />
          <Sprig className="h2" />
          <Flower petal="var(--leaf-4)" core="var(--leaf-3)" className="h3" />
        </div>
      </header>

      {entries.length === 0 ? (
        <section>
          <p>Welcome to EverNote. This is a private place for your thoughts. Everything stays on this computer, locked behind your password. Start with a single line, since it does not need to be long.</p>
          <button className="primary" onClick={onWrite}>Write your first entry</button>
        </section>
      ) : (
        <>
          {todays.length > 0 ? (
            <button className="primary" onClick={() => onOpen(todays[0])}>Continue today&apos;s entry</button>
          ) : (
            <button className="primary" onClick={onWrite}>Write today&apos;s entry</button>
          )}

          <div className="stats">
            <p className="stat">
              <strong>{streak}</strong>
              {streak === 0 ? "No streak yet" : streak === 1 ? "day streak" : "days in a row"}
            </p>
            <p className="stat">
              <strong>{entries.length}</strong>
              {entries.length === 1 ? "entry" : "entries"} in total
            </p>
          </div>

          <section aria-label="Recent entries">
            <h3>Recent entries</h3>
            <ul>
              {entries.slice(0, 3).map((e) => (
                <li key={e.id}>
                  <button onClick={() => onOpen(e)}>
                    <strong>{e.title || "Untitled"}</strong>
                    <span>{e.entryDate}{e.mood ? `, ${e.mood}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </article>
  );
}