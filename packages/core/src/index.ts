import { z } from "zod";

export const APP_NAME = "EverNote";
export const MOODS = ["Calm", "Glad", "Tender", "Tired", "Heavy"] as const;

export const entrySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  content: z.string(),
  documentJson: z.string().nullable().default(null),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mood: z.enum(MOODS).nullable(),
  tags: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
});
export type JournalEntry = z.infer<typeof entrySchema>;

// Every platform implements this. UI code never touches a database directly.
export interface EntryRepository {
  get(id: string): Promise<JournalEntry | undefined>;
  list(): Promise<JournalEntry[]>;
  put(entry: JournalEntry): Promise<void>;
}

export class JournalService {
  constructor(private repo: EntryRepository) {}

  async create(today: string): Promise<JournalEntry> {
    const now = new Date().toISOString();
    const entry: JournalEntry = {
      id: crypto.randomUUID(), title: "", content: "", documentJson: null, entryDate: today,
      mood: null, tags: [], createdAt: now, updatedAt: now, deletedAt: null,
    };
    await this.repo.put(entry);
    return entry;
  }

  async save(entry: JournalEntry): Promise<void> {
    await this.repo.put(entrySchema.parse({ ...entry, updatedAt: new Date().toISOString() }));
  }

  async search(query = ""): Promise<JournalEntry[]> {
    const q = query.trim().toLowerCase();
    return (await this.repo.list())
      .filter((e) => !e.deletedAt)
      .filter((e) => [e.title, e.content, ...e.tags].join(" ").toLowerCase().includes(q))
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt));
  }

  // Soft delete, so an entry can always be brought back.
  async setDeleted(id: string, deleted: boolean): Promise<void> {
    const entry = await this.repo.get(id);
    if (entry) await this.save({ ...entry, deletedAt: deleted ? new Date().toISOString() : null });
  }
}
