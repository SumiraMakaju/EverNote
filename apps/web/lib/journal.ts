import { invoke } from "@tauri-apps/api/core";
import { JournalService, type JournalEntry } from "@evernote/core";

export const journal = new JournalService({
  get: async (id) => (await invoke<JournalEntry | null>("get_entry", { id })) ?? undefined,
  list: () => invoke<JournalEntry[]>("list_entries"),
  put: (entry) => invoke<void>("put_entry", { entry }),
});
