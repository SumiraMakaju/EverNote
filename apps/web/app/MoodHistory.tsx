"use client";
import { useEffect, useState } from "react";
import { MOODS, moodCounts, moodTimeline, type JournalEntry, type Mood } from "@evernote/core";
import { journal } from "../lib/journal";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");

export default function MoodHistory({ onClose, onOpen }: { onClose: () => void; onOpen: (entry: JournalEntry) => void }) {
  const now = new Date();
  const today = now.toLocaleDateString("en-CA");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0 = January
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    journal.search().then(setEntries, () => setFailed(true));
  }, []);

  if (failed) return <p role="alert" className="empty">Could not read your entries.</p>;
  if (!entries) return <p className="empty">Loading…</p>;

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const blanks = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const dateOf = (day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

  const byDate = new Map<string, JournalEntry[]>();
  for (const e of entries) byDate.set(e.entryDate, [...(byDate.get(e.entryDate) ?? []), e]);
  for (const list of byDate.values()) list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const timeline = moodTimeline(entries, dateOf(daysInMonth), daysInMonth);
  const counts = moodCounts(timeline);
  const most = Math.max(1, ...MOODS.map((m) => counts[m]));
  const title = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  function step(by: number) {
    const next = new Date(Date.UTC(year, month + by, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth());
    setPicked(null);
  }

  function choose(date: string) {
    const list = byDate.get(date) ?? [];
    if (list.length === 1) onOpen(list[0]);
    else setPicked(date);
  }

  const pickedList = picked ? byDate.get(picked) ?? [] : [];

  return (
    <article>
      <div className="meta">
        <h2>Mood history</h2>
        <button onClick={onClose}>Back to entries</button>
      </div>

      <div className="meta">
        <button onClick={() => step(-1)} aria-label="Previous month">Previous</button>
        <strong aria-live="polite">{title}</strong>
        <button onClick={() => step(1)} aria-label="Next month">Next</button>
      </div>

      <div className="calendar">
        {WEEKDAYS.map((d) => <span key={d} className="weekday">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {timeline.map((d, i) => {
          const day = i + 1;
          const list = byDate.get(d.date) ?? [];
          const classes = ["day", d.mood ? `mood-${d.mood}` : "", d.date === today ? "today" : ""].join(" ");
          const content = (
            <>
              <span className="num">{day}</span>
              <span className="tag">{d.mood ?? (list.length ? "Entry" : "")}</span>
            </>
          );
          return list.length === 0 ? (
            <span key={d.date} className={classes}>{content}</span>
          ) : (
            <button key={d.date} className={classes} onClick={() => choose(d.date)}
              aria-label={`${d.date}, ${d.mood ?? "no mood"}, ${list.length} ${list.length === 1 ? "entry" : "entries"}`}>
              {content}
            </button>
          );
        })}
      </div>

      {picked && (
        <section aria-label={`Entries on ${picked}`}>
          <h3>Entries on {picked}</h3>
          <ul>
            {pickedList.map((e) => (
              <li key={e.id}><button onClick={() => onOpen(e)}><strong>{e.title || "Untitled"}</strong><span>{e.mood ?? "No mood"}</span></button></li>
            ))}
          </ul>
        </section>
      )}

      <ul className="mood-counts" aria-label={`Days per mood in ${title}`}>
        {MOODS.map((m: Mood) => (
          <li key={m}>
            <span className={`swatch mood-${m}`} />
            <span className="label">{m}</span>
            <span className="bar"><span className={`mood-${m}`} style={{ width: `${(counts[m] / most) * 100}%` }} /></span>
            <span>{counts[m]} {counts[m] === 1 ? "day" : "days"}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}