import Dexie, { type Table } from "dexie";
import { JournalService, type JournalEntry } from "@evernote/core";

class JournalDb extends Dexie {
  entries!: Table<JournalEntry, string>;
  constructor() {
    super("evernote");
    // Never edit a released version. Add version(2) with an upgrade instead.
    this.version(1).stores({ entries: "id, entryDate, updatedAt" });
  }
}
const db = new JournalDb();

export const journal = new JournalService({
  get: (id) => db.entries.get(id),
  list: () => db.entries.toArray(),
  put: async (entry) => { await db.entries.put(entry); },
});
