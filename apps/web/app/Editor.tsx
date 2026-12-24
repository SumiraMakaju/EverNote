"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { MOODS, type JournalEntry } from "@evernote/core";
import { journal } from "../lib/journal";
import Photos from "./Photos";

type Props = { initial: JournalEntry; onSaved: () => void; onDelete: () => void };

export default function Editor({ initial, onSaved, onDelete }: Props) {
  const [entry, setEntry] = useState(initial);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [state, setState] = useState("Saved");
  const queue = useRef<Promise<void>>(Promise.resolve());

  const latest = useRef(initial);

  const editor = useEditor({
    extensions: [StarterKit],
    // Entries written before formatting existed are plain text, one paragraph per line.
    content: initial.documentJson
      ? JSON.parse(initial.documentJson)
      : { type: "doc", content: initial.content.split("\n").map((line) => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })) },
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { "aria-label": "Entry" } },
    onUpdate: ({ editor }) =>
      change({ content: editor.getText({ blockSeparator: "\n" }), documentJson: JSON.stringify(editor.getJSON()) }),
  });

  const tools = [
    { label: "Bold", mark: "bold", run: () => editor?.chain().focus().toggleBold().run() },
    { label: "Italic", mark: "italic", run: () => editor?.chain().focus().toggleItalic().run() },
    { label: "Heading", mark: "heading", run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "List", mark: "bulletList", run: () => editor?.chain().focus().toggleBulletList().run() },
    { label: "Quote", mark: "blockquote", run: () => editor?.chain().focus().toggleBlockquote().run() },
  ];

  // Save on every change, one write at a time, so no keystroke waits on a timer.
  function change(patch: Partial<JournalEntry>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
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
      <div className="tools" role="toolbar" aria-label="Formatting">
        {tools.map((t) => (
          <button key={t.label} aria-pressed={editor?.isActive(t.mark) ?? false} onClick={t.run}>{t.label}</button>
        ))}
      </div>
      <EditorContent editor={editor} className="page" />
      <Photos entryId={entry.id} />
      <div className="meta">
        <span role="status">{state}</span>
        <button onClick={onDelete} disabled={state === "Saving"}>Delete entry</button>
      </div>
    </article>
  );
}