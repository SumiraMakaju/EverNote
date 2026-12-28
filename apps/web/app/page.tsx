"use client";
import { useCallback, useEffect, useState } from "react";
import { APP_NAME, type JournalEntry } from "@evernote/core";
import { journal } from "../lib/journal";
import Editor from "./Editor";
import Backup from "./Backup";
import MoodHistory from "./MoodHistory";
import TrashView from "./TrashView";
import HomeScreen from "./HomeScreen";
import ScrapbookSection from "./Scrapbook";
import Sprig, { Flower } from "./Sprig";

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD

export default function Home() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<JournalEntry | null>(null);
  const [view, setView] = useState<"journal" | "mood" | "scrapbook" | "trash">("journal");
  const [removed, setRemoved] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const refresh = useCallback(async () => {
    try {
      setEntries(await journal.search(query));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [query]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function write() {
    try {
      setView("journal");
      setOpen(await journal.create(today()));
      await refresh();
    } catch {
      setStatus("error");
    }
  }

  async function setDeleted(id: string, deleted: boolean) {
    await journal.setDeleted(id, deleted);
    setRemoved(deleted ? id : null);
    if (deleted) setOpen(null);
    await refresh();
  }

  return (
    <main>
      <aside>
        <h1>{APP_NAME}</h1>
        <button className="primary" onClick={write}>Write an entry</button>
        <button onClick={() => { setView("journal"); setOpen(null); }}>Home</button>
        <button onClick={() => setView("mood")}>Mood history</button>
        <button onClick={() => setView("scrapbook")}>Scrapbook</button>
        <button onClick={() => setView("trash")}>Recently deleted</button>
        <input aria-label="Search entries" placeholder="Search entries" value={query} onChange={(e) => setQuery(e.target.value)} />
        {status === "loading" && <p>Opening your journal…</p>}
        {status === "error" && <p role="alert">Your browser could not open local storage. Check that site data is allowed, then reload.</p>}
        {status === "ready" && entries.length === 0 && <p>{query ? "No entries match that search." : "Your first page is waiting."}</p>}
        <ul>
          {entries.map((e) => (
            <li key={e.id}>
              <button aria-current={open?.id === e.id} onClick={async () => { setView("journal"); setOpen((await journal.search()).find((x) => x.id === e.id) ?? null); }}>
                <strong>{e.title || "Untitled"}</strong>
                <span>{e.entryDate}{e.mood ? `, ${e.mood}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
        {removed && <button onClick={() => setDeleted(removed, false)}>Undo delete</button>}
        <Backup onRestored={() => { setOpen(null); void refresh(); }} />
        <div className="aside-art" aria-hidden="true">
          <Sprig className="a1" />
          <Flower petal="var(--leaf-4)" core="var(--leaf-1)" className="a2" />
          <Sprig className="a3" mirror />
          <Flower petal="var(--leaf-1)" core="var(--leaf-2)" className="a4" />
        </div>
      </aside>
      {view === "mood" ? (
        <MoodHistory onClose={() => setView("journal")} onOpen={(e) => { setView("journal"); setOpen(e); }} />
      ) : view === "scrapbook" ? (
        <ScrapbookSection onClose={() => setView("journal")} />
      ) : view === "trash" ? (
        <TrashView onChanged={refresh} onClose={() => setView("journal")} />
      ) : open ? (
        <Editor key={open.id} initial={open} onSaved={refresh} onDelete={() => setDeleted(open.id, true)} />
      ) : (
        <HomeScreen onWrite={write} onOpen={setOpen} />
      )}
    </main>
  );
}