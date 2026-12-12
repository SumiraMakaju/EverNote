"use client";
import { useEffect, useRef, useState } from "react";
import { MOODS, type JournalEntry } from "@evernote/core";
import { journal } from "../lib/journal";

type Props = { initial: JournalEntry; onSaved: () => void; onDelete: () => void };

export default function Editor({ initial, onSaved, onDelete }: Props) {
  const [entry, setEntry] = useState(initial);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [state, setState] = useState("Saved");
  const queue = useRef<Promise<void>>(Promise.resolve());

  // Save on every change, one write at a time, so no keystroke waits on a timer.
  function change(patch: Partial<JournalEntry>) {
    const next = { ...entry, ...patch };
    setEntry(next);
    setState("Saving");
    const write = queue.current.then(() => journal.save(next));
    queue.current = write.catch(() => {});
    write.then(
      () => { setState("Saved"); onSaved(); },
      () => setState("Unable to save. Copy your text before closing."),
    );
  }

  useEffect(() => {
    if (state === "Saved") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  return (
    <article>
      <input className="title" aria-label="Title" placeholder="Title" value={entry.title} onChange={(e) => change({ title: e.target.value })} />
      <div className="meta">
        <input type="date" aria-label="Entry date" value={entry.entryDate} onChange={(e) => e.target.value && change({ entryDate: e.target.value })} />
        <select aria-label="Mood" value={entry.mood ?? ""} onChange={(e) => change({ mood: MOODS.find((m) => m === e.target.value) ?? null })}>
          <option value="">No mood</option>
          {MOODS.map((m) => <option key={m}>{m}</option>)}
        </select>
        <input aria-label="Tags, separated by commas" placeholder="Tags, separated by commas" value={tags}
          onChange={(e) => {
            setTags(e.target.value);
            change({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) });
          }} />
      </div>
      <textarea aria-label="Entry" placeholder="What would you like to remember?" value={entry.content} onChange={(e) => change({ content: e.target.value })} />
      <div className="meta">
        <span role="status">{state}</span>
        <button onClick={onDelete} disabled={state === "Saving"}>Delete entry</button>
      </div>
    </article>
  );
}
