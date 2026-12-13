"use client";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export default function Backup({ onRestored }: { onRestored: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage("Working…");
    try {
      setMessage(await task());
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details>
      <summary>Backup and restore</summary>
      <p>If you forget this password, the backup cannot be opened.</p>
      <input type="password" aria-label="Backup password" placeholder="Backup password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button disabled={busy} onClick={() => run(async () => `Saved to ${await invoke<string>("export_backup", { password })}`)}>Export backup</button>
      <p>To restore, type the password, then choose the file. Newer entries are kept.</p>
      <input type="file" accept=".json" aria-label="Backup file to restore" disabled={busy}
        onChange={(e) => {
          const input = e.currentTarget;
          const chosen = input.files?.[0];
          if (!chosen) return;
          void run(async () => {
            const count = await invoke<number>("restore_backup", { file: await chosen.text(), password });
            onRestored();
            input.value = "";
            return `Restored ${count} entries.`;
          });
        }} />
    </details>
  );
}
