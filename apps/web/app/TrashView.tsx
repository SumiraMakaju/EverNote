"use client";
import { useCallback, useEffect, useState } from "react";
import type { JournalEntry } from "@evernote/core";
import { journal } from "../lib/journal";

export default function TrashView({ onChanged, onClose }: { onChanged: () => void; onClose: () => void }) {
  const [items, setItems] = useState<JournalEntry[] | null>(null);
  const [erasing, setErasing] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await journal.listDeleted());
    } catch {
      setMessage("Could not read your deleted entries.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(task: () => Promise<void>) {
    try {
      await task();
      setErasing(null);
      setMessage("");
      await load();
      onChanged();
    } catch (error) {
      setMessage(String(error));
    }
  }

  return (
    <article>
      <div className="meta">
        <h2>Recently deleted</h2>
        <button onClick={onClose}>Back to entries</button>
      </div>
      <p>Deleted entries wait here until you erase them. Erasing removes the entry and its photos for good.</p>
      {message && <p role="alert">{message}</p>}
      {items === null && !message && <p>Loading…</p>}
      {items?.length === 0 && <p>Nothing here.</p>}
      <ul>
        {items?.map((e) => (
          <li key={e.id} className="trash-row">
            <span>
              <strong>{e.title || "Untitled"}</strong>
              <br />
              {e.entryDate}, deleted {new Date(e.deletedAt ?? "").toLocaleDateString()}
            </span>
            <span className="trash-actions">
              <button onClick={() => run(() => journal.setDeleted(e.id, false))}>Restore</button>
              <button onClick={() => (erasing === e.id ? void run(() => journal.purge(e.id)) : setErasing(e.id))}>
                {erasing === e.id ? "Click again to erase" : "Delete forever"}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}