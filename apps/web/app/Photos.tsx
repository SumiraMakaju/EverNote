"use client";
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Photo = { id: string; data: string };

// Shrinks the picture and drops camera details such as location.
async function prepare(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

export default function Photos({ entryId }: { entryId: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setPhotos(await invoke<Photo[]>("list_photos", { entryId }));
  }, [entryId]);
  useEffect(() => { load().catch((e) => setMessage(String(e))); }, [load]);

  async function add(files: File[]) {
    setMessage("Adding photos…");
    try {
      for (const file of files) {
        const photo = { id: crypto.randomUUID(), entryId, createdAt: Date.now(), data: await prepare(file) };
        await invoke("add_photo", { photo });
      }
      setMessage("");
    } catch (error) {
      setMessage(`Could not add the photo: ${String(error)}`);
    }
    await load();
  }

  async function remove(id: string) {
    if (removing !== id) return setRemoving(id);
    try {
      await invoke("delete_photo", { id });
      await load();
    } catch (error) {
      setMessage(String(error));
    }
  }

  return (
    <section aria-label="Photos">
      <label>
        Add photos{" "}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            void add(files);
          }} />
      </label>
      <p role="status">{message}</p>
      <div className="gallery">
        {photos.map((p, i) => (
          <figure key={p.id}>
            <img src={`data:image/jpeg;base64,${p.data}`} alt={`Photo ${i + 1} of this entry`} />
            <button onClick={() => remove(p.id)}>{removing === p.id ? "Click again to remove" : "Remove"}</button>
          </figure>
        ))}
      </div>
    </section>
  );
}