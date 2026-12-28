"use client";
import { useCallback, useEffect, useState } from "react";
import type { ScrapPage, Scrapbook } from "@evernote/core";
import { scrapbooks } from "../lib/scrapbook";
import PageEditor from "./PageEditor";
import Sprig, { Flower } from "./Sprig";

function BookView({ book, onBack, onChanged }: { book: Scrapbook; onBack: () => void; onChanged: () => void }) {
  const [pages, setPages] = useState<ScrapPage[] | null>(null);
  const [index, setIndex] = useState(0);
  const [title, setTitle] = useState(book.title);
  const [confirm, setConfirm] = useState<"page" | "book" | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setPages(await scrapbooks.listPages(book.id));
    } catch (e) {
      setMessage(String(e));
    }
  }, [book.id]);
  useEffect(() => { void load(); }, [load]);

  async function run(task: () => Promise<void>) {
    try {
      await task();
      setConfirm(null);
      setMessage("");
    } catch (e) {
      setMessage(String(e));
    }
  }

  if (!pages) return <p>{message || "Opening your scrapbook…"}</p>;
  const page = pages[Math.min(index, pages.length - 1)];

  return (
    <>
      <div className="meta">
        <button onClick={onBack}>All scrapbooks</button>
        <input className="book-title" aria-label="Scrapbook title" value={title} onChange={(e) => setTitle(e.target.value)}
          onBlur={() => run(async () => { await scrapbooks.renameBook(book, title); onChanged(); })} />
        <button onClick={() => (confirm === "book" ? void run(async () => { await scrapbooks.deleteBook(book.id); onChanged(); onBack(); }) : setConfirm("book"))}>
          {confirm === "book" ? "Click again to delete the book" : "Delete book"}
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
      {page ? (
        <>
          <div className="meta">
            <button disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous page</button>
            <span>Page {Math.min(index, pages.length - 1) + 1} of {pages.length}</span>
            <button disabled={index >= pages.length - 1} onClick={() => setIndex(index + 1)}>Next page</button>
            <button onClick={() => run(async () => {
              const created = await scrapbooks.addPage(book.id, Math.max(-1, ...pages.map((p) => p.position)) + 1, page.paper);
              setPages([...pages, created]);
              setIndex(pages.length);
            })}>Add a page</button>
            <button disabled={pages.length === 1} onClick={() => (confirm === "page" ? void run(async () => {
              await scrapbooks.deletePage(page.id);
              const rest = pages.filter((p) => p.id !== page.id);
              setPages(rest);
              setIndex(Math.max(0, Math.min(index, rest.length - 1)));
            }) : setConfirm("page"))}>
              {confirm === "page" ? "Click again to delete the page" : "Delete page"}
            </button>
          </div>
          <PageEditor key={page.id} page={page} />
        </>
      ) : null}
    </>
  );
}

export default function ScrapbookSection({ onClose }: { onClose: () => void }) {
  const [books, setBooks] = useState<Scrapbook[] | null>(null);
  const [open, setOpen] = useState<Scrapbook | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setBooks(await scrapbooks.listBooks());
    } catch (e) {
      setMessage(String(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <section className="scrap" aria-label="Scrapbook">
      <div className="meta">
        <h2>Scrapbook</h2>
        <button onClick={onClose}>Back to entries</button>
      </div>
      {message && <p role="alert">{message}</p>}
      {open ? (
        <BookView key={open.id} book={open} onBack={() => setOpen(null)} onChanged={load} />
      ) : (
        <>
          <form className="meta" onSubmit={async (e) => {
            e.preventDefault();
            try {
              const created = await scrapbooks.createBook(title);
              setTitle("");
              await load();
              setOpen(created);
            } catch (error) {
              setMessage(String(error));
            }
          }}>
            <input aria-label="Name of a new scrapbook" placeholder="Name a new scrapbook" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="primary">Create scrapbook</button>
          </form>
          {books?.length === 0 && <p>No scrapbooks yet. Name one above to start your first page.</p>}
          <div className="books">
            {books?.map((b, i) => (
              <button key={b.id} className="book-cover" style={{ ["--cover" as string]: `var(--leaf-${(i % 4) + 1})` }} onClick={() => setOpen(b)}>
                <Sprig className="cover-sprig" />
                <Flower petal="var(--surface)" core="var(--leaf-3)" className="cover-flower" />
                <span className="cover-label">{b.title}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}