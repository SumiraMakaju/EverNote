"use client";
import { useEffect, useState } from "react";
import { MOODS, moodCounts, moodTimeline, type Mood, type MoodDay } from "@evernote/core";
import { journal } from "../lib/journal";

const WEEKS = 12;
const DAYS = WEEKS * 7;

const dayOfWeek = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0

export default function MoodHistory({ onClose }: { onClose: () => void }) {
  const [timeline, setTimeline] = useState<MoodDay[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const today = new Date().toLocaleDateString("en-CA");
    journal.search().then((all) => setTimeline(moodTimeline(all, today, DAYS)), () => setFailed(true));
  }, []);

  if (failed) return <p role="alert" className="empty">Could not read your entries.</p>;
  if (!timeline) return <p className="empty">Loading…</p>;

  const counts = moodCounts(timeline);
  const logged = MOODS.reduce((sum, m) => sum + counts[m], 0);
  const most = Math.max(1, ...MOODS.map((m) => counts[m]));
  const blanks = dayOfWeek(timeline[0].date);

  return (
    <article>
      <div className="meta">
        <h2>Mood history</h2>
        <button onClick={onClose}>Back to entries</button>
      </div>
      <p>The last {WEEKS} weeks, {timeline[0].date} to {timeline[DAYS - 1].date}. {logged === 0 ? "Pick a mood on an entry and it will appear here." : `${logged} days with a mood.`}</p>
      <div className="mood-grid" aria-hidden="true">
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {timeline.map((d) => (
          <span key={d.date} className={d.mood ? `mood-${d.mood}` : "mood-none"} title={`${d.date}: ${d.mood ?? "no mood"}`} />
        ))}
      </div>
      <ul className="mood-counts" aria-label="Days per mood">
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