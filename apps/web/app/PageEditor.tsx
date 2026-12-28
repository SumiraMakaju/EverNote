"use client";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointer } from "react";
import { PAGE_HEIGHT, PAGE_WIDTH, PAPERS, backZ, frontZ, resizeFromCorner, type PageItem, type PaperId, type ScrapPage } from "@evernote/core";
import { scrapbooks } from "../lib/scrapbook";
import { NOTE_COLORS, PAPER_STYLE, STICKERS, TAPE_COLORS, stickerById, tapeStyle } from "./scrapAssets";

type Mode = "move" | "resize" | "rotate";
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Pictures are fetched once and remembered while the app is open.
const images = new Map<string, Promise<string | null>>();
function loadImage(id: string) {
  if (!images.has(id)) {
    images.set(id, scrapbooks.getImage(id).then((i) => (i ? `data:image/jpeg;base64,${i.data}` : null)).catch(() => null));
    void images.get(id)!.then((src) => { if (!src) images.delete(id); });
  }
  return images.get(id)!;
}

function PhotoImage({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void loadImage(id).then((s) => { if (current) setSrc(s); });
    return () => { current = false; };
  }, [id]);
  return src ? <img src={src} alt="A photo on this page" draggable={false} /> : <div className="photo-missing">Photo</div>;
}

// Shrinks the picture and drops camera details such as location.
async function prepare(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1], width: canvas.width, height: canvas.height };
}

const label = (i: PageItem) => ({ photo: "Photo", text: "Note", sticker: `Sticker, ${stickerById(i.sticker)?.label ?? ""}`, tape: "Tape" })[i.kind];

export default function PageEditor({ page }: { page: ScrapPage }) {
  const [items, setItems] = useState(page.items);
  const [paper, setPaper] = useState<PaperId>(page.paper);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState("Saved");
  const [message, setMessage] = useState("");
  const [scale, setScale] = useState(1);

  const itemsRef = useRef(items);
  const scaleRef = useRef(1);
  const latest = useRef({ items: page.items, paper: page.paper });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: Mode; id: string; sx: number; sy: number; orig: PageItem } | null>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const next = Math.min(1.3, el.clientWidth / PAGE_WIDTH);
      scaleRef.current = next;
      setScale(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Every change is saved straight away, one write at a time.
  const commit = useCallback((next: { items?: PageItem[]; paper?: PaperId }) => {
    latest.current = { ...latest.current, ...next };
    if (next.items) { itemsRef.current = next.items; setItems(next.items); }
    if (next.paper) setPaper(next.paper);
    setStatus("Saving");
    const snapshot = { ...page, ...latest.current };
    const write = queue.current.then(() => scrapbooks.savePage(snapshot));
    queue.current = write.catch(() => {});
    write.then(() => setStatus("Saved"), () => setStatus("Unable to save. Your last change may be lost."));
  }, [page]);

  const update = (id: string, patch: Partial<PageItem>) =>
    commit({ items: itemsRef.current.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  function add(item: Omit<PageItem, "id" | "z" | "x" | "y">) {
    const jitter = () => (Math.random() - 0.5) * 80;
    const full: PageItem = {
      ...item, id: crypto.randomUUID(), z: frontZ(itemsRef.current),
      x: (PAGE_WIDTH - item.w) / 2 + jitter(), y: (PAGE_HEIGHT - item.h) / 2 + jitter(),
    };
    commit({ items: [...itemsRef.current, full] });
    setSelected(full.id);
  }

  const onMove = useCallback((e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const s = scaleRef.current;
    const dx = (e.clientX - d.sx) / s;
    const dy = (e.clientY - d.sy) / s;
    let next = d.orig;
    if (d.mode === "move") {
      next = { ...d.orig, x: clamp(d.orig.x + dx, -d.orig.w * 0.7, PAGE_WIDTH - d.orig.w * 0.3), y: clamp(d.orig.y + dy, -d.orig.h * 0.7, PAGE_HEIGHT - d.orig.h * 0.3) };
    } else if (d.mode === "resize") {
      const rad = (d.orig.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
      const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
      const keepShape = d.orig.kind === "photo" || d.orig.kind === "sticker";
      const w = Math.max(30, d.orig.w + lx);
      next = resizeFromCorner(d.orig, w, keepShape ? (w * d.orig.h) / d.orig.w : Math.max(20, d.orig.h + ly));
    } else {
      const rect = sheet.current!.getBoundingClientRect();
      const px = (e.clientX - rect.left) / s;
      const py = (e.clientY - rect.top) / s;
      let deg = (Math.atan2(py - (d.orig.y + d.orig.h / 2), px - (d.orig.x + d.orig.w / 2)) * 180) / Math.PI + 90;
      deg = ((deg + 540) % 360) - 180;
      next = { ...d.orig, rotation: Math.abs(deg) < 4 ? 0 : Math.round(deg) };
    }
    const list = itemsRef.current.map((i) => (i.id === d.id ? next : i));
    itemsRef.current = list;
    setItems(list);
  }, []);

  function start(e: ReactPointer, id: string, mode: Mode) {
    e.preventDefault();
    e.stopPropagation();
    const orig = itemsRef.current.find((i) => i.id === id);
    if (!orig) return;
    setSelected(id);
    drag.current = { mode, id, sx: e.clientX, sy: e.clientY, orig };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", () => {
      window.removeEventListener("pointermove", onMove);
      drag.current = null;
      commit({ items: itemsRef.current });
    }, { once: true });
  }

  function keys(e: KeyboardEvent, item: PageItem) {
    const step = e.shiftKey ? 20 : 5;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); update(item.id, { x: item.x + moves[e.key][0], y: item.y + moves[e.key][1] }); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(item.id); }
  }

  function remove(id: string) {
    commit({ items: itemsRef.current.filter((i) => i.id !== id) });
    setSelected(null);
  }

  async function addPhotos(files: File[]) {
    setMessage("Adding photos…");
    try {
      for (const file of files) {
        const { data, width, height } = await prepare(file);
        const id = crypto.randomUUID();
        await scrapbooks.addImage({ id, createdAt: Date.now(), data });
        images.set(id, Promise.resolve(`data:image/jpeg;base64,${data}`));
        add({ kind: "photo", imageId: id, w: 300, h: Math.round((300 * height) / width), rotation: Math.round((Math.random() - 0.5) * 10) });
      }
      setMessage("");
    } catch (error) {
      setMessage(`Could not add the photo: ${String(error)}`);
    }
  }

  const current = items.find((i) => i.id === selected);
  const ordered = [...items].sort((a, b) => a.z - b.z);

  return (
    <div className="scrap-grid">
      <div className="scrap-tools">
        <label className="file-button">
          Add photos
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => { const files = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ""; void addPhotos(files); }} />
        </label>
        <button onClick={() => add({ kind: "text", text: "Write something", color: NOTE_COLORS[0], fontSize: 22, w: 220, h: 160, rotation: -3 })}>Add a note</button>

        <label>Paper
          <select value={paper} onChange={(e) => commit({ paper: e.target.value as PaperId })}>
            {PAPERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>

        <fieldset>
          <legend>Stickers</legend>
          <div className="palette">
            {STICKERS.map((s) => (
              <button key={s.id} aria-label={`Add sticker: ${s.label}`} title={s.label}
                onClick={() => add({ kind: "sticker", sticker: s.id, w: 130, h: Math.round(130 * s.ratio), rotation: Math.round((Math.random() - 0.5) * 20) })}>
                {s.draw()}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Washi tape</legend>
          <div className="palette tape-palette">
            {TAPE_COLORS.map((c) => (
              <button key={c} aria-label="Add tape" title="Add tape" style={tapeStyle(c)} onClick={() => add({ kind: "tape", color: c, w: 200, h: 44, rotation: Math.round((Math.random() - 0.5) * 30) })} />
            ))}
          </div>
        </fieldset>
        <p role="status">{message || status}</p>
      </div>

      <div>
        <div className="stage" ref={stage} style={{ height: PAGE_HEIGHT * scale }}>
          <div className="sheet" ref={sheet} style={{ ...PAPER_STYLE[paper], width: PAGE_WIDTH, height: PAGE_HEIGHT, transform: `scale(${scale})`, ["--s" as string]: scale }}
            onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
            {ordered.map((it) => (
              <div key={it.id} tabIndex={0} aria-label={`${label(it)}${selected === it.id ? ", selected" : ""}. Arrow keys move it, Delete removes it.`}
                className={`item ${it.kind}${selected === it.id ? " selected" : ""}`}
                style={{ left: it.x, top: it.y, width: it.w, height: it.h, transform: `rotate(${it.rotation}deg)`, zIndex: it.z + 1000 }}
                onPointerDown={(e) => start(e, it.id, "move")} onFocus={() => setSelected(it.id)} onKeyDown={(e) => keys(e, it)}>
                {it.kind === "photo" && it.imageId && <PhotoImage id={it.imageId} />}
                {it.kind === "text" && <div className="note" style={{ background: it.color, fontSize: it.fontSize }}>{it.text}</div>}
                {it.kind === "sticker" && stickerById(it.sticker)?.draw()}
                {it.kind === "tape" && <div className="tape" style={tapeStyle(it.color ?? TAPE_COLORS[0])} />}
                {selected === it.id && (
                  <>
                    <span className="handle rotate" title="Drag to rotate" onPointerDown={(e) => start(e, it.id, "rotate")} />
                    <span className="handle resize" title="Drag to resize" onPointerDown={(e) => start(e, it.id, "resize")} />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {current ? (
          <div className="inspector" role="group" aria-label="Selected item">
            <strong>{label(current)}</strong>
            <button onClick={() => update(current.id, { z: frontZ(items) })}>Bring to front</button>
            <button onClick={() => update(current.id, { z: backZ(items) })}>Send to back</button>
            <button onClick={() => update(current.id, { rotation: current.rotation - 15 })}>Turn left</button>
            <button onClick={() => update(current.id, { rotation: current.rotation + 15 })}>Turn right</button>
            <button onClick={() => { const copy = { ...current, id: crypto.randomUUID(), x: current.x + 24, y: current.y + 24, z: frontZ(items) }; commit({ items: [...items, copy] }); setSelected(copy.id); }}>Duplicate</button>
            <button onClick={() => remove(current.id)}>Delete</button>
            {current.kind === "text" && (
              <div className="inspector-text">
                <textarea aria-label="Note text" value={current.text ?? ""} onChange={(e) => update(current.id, { text: e.target.value })} />
                <select aria-label="Text size" value={current.fontSize ?? 22} onChange={(e) => update(current.id, { fontSize: Number(e.target.value) })}>
                  <option value={16}>Small text</option><option value={22}>Medium text</option><option value={32}>Large text</option>
                </select>
                <span className="swatches">
                  {NOTE_COLORS.map((c) => <button key={c} aria-label={`Note colour ${c}`} style={{ background: c }} onClick={() => update(current.id, { color: c })} />)}
                </span>
              </div>
            )}
            {current.kind === "tape" && (
              <span className="swatches">
                {TAPE_COLORS.map((c) => <button key={c} aria-label={`Tape colour ${c}`} style={tapeStyle(c)} onClick={() => update(current.id, { color: c })} />)}
              </span>
            )}
          </div>
        ) : (
          <p className="hint">Click something on the page to move it. Drag the round handles to resize or turn it.</p>
        )}
      </div>
    </div>
  );
}