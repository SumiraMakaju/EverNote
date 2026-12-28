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
  remove(id: string): Promise<void>;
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

  async listDeleted(): Promise<JournalEntry[]> {
    return (await this.repo.list())
      .filter((e) => e.deletedAt)
      .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
  }

  // Only an entry that is already in the trash can be erased for good.
  async purge(id: string): Promise<void> {
    const entry = await this.repo.get(id);
    if (entry?.deletedAt) await this.repo.remove(id);
  }

  // Soft delete, so an entry can always be brought back.
  async setDeleted(id: string, deleted: boolean): Promise<void> {
    const entry = await this.repo.get(id);
    if (entry) await this.save({ ...entry, deletedAt: deleted ? new Date().toISOString() : null });
  }
}

export type Mood = (typeof MOODS)[number];
export type MoodDay = { date: string; mood: Mood | null };

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// One entry per day for the last `days` days ending on `end`. If a day has several
// entries with a mood, the most recently written one wins.
export function moodTimeline(entries: JournalEntry[], end: string, days: number): MoodDay[] {
  const latest = new Map<string, JournalEntry>();
  for (const e of entries) {
    if (e.deletedAt || !e.mood) continue;
    const seen = latest.get(e.entryDate);
    if (!seen || e.createdAt > seen.createdAt) latest.set(e.entryDate, e);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(end, i - days + 1);
    return { date, mood: latest.get(date)?.mood ?? null };
  });
}

export function moodCounts(timeline: MoodDay[]): Record<Mood, number> {
  const counts = Object.fromEntries(MOODS.map((m) => [m, 0])) as Record<Mood, number>;
  for (const d of timeline) if (d.mood) counts[d.mood]++;
  return counts;
}


// Days in a row, ending today, with at least one entry. If today has no entry yet,
// the streak is still alive when yesterday has one.
export function writingStreak(entries: JournalEntry[], today: string): number {
  const days = new Set(entries.filter((e) => !e.deletedAt).map((e) => e.entryDate));
  let day = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

//Scrapbook

export const PAGE_WIDTH = 960;
export const PAGE_HEIGHT = 640;

export const PAPERS = [
  { id: "cream", label: "Cream" }, { id: "dots", label: "Dotted" }, { id: "grid", label: "Grid" },
  { id: "lined", label: "Lined" }, { id: "kraft", label: "Kraft" }, { id: "blush", label: "Blush" },
  { id: "sage", label: "Sage" }, { id: "night", label: "Night sky" },
] as const;
export type PaperId = (typeof PAPERS)[number]["id"];

export type PageItem = {
  id: string;
  kind: "photo" | "text" | "sticker" | "tape";
  x: number; y: number; w: number; h: number;
  rotation: number;
  z: number;
  imageId?: string;
  text?: string;
  color?: string;
  sticker?: string;
  fontSize?: number;
};

export type Scrapbook = { id: string; title: string; createdAt: string; updatedAt: string };
export type ScrapPage = { id: string; bookId: string; position: number; paper: PaperId; items: PageItem[]; updatedAt: string };

export const frontZ = (items: PageItem[]) => Math.max(0, ...items.map((i) => i.z)) + 1;
export const backZ = (items: PageItem[]) => Math.min(0, ...items.map((i) => i.z)) - 1;

// Resizes an item from its bottom-right corner while the top-left corner stays where it is on
// the page, even when the item is rotated.
export function resizeFromCorner(item: PageItem, w: number, h: number): PageItem {
  const rad = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corner = { x: item.x + item.w / 2 + (-item.w / 2) * cos - (-item.h / 2) * sin, y: item.y + item.h / 2 + (-item.w / 2) * sin + (-item.h / 2) * cos };
  const cx = corner.x - ((-w / 2) * cos - (-h / 2) * sin);
  const cy = corner.y - ((-w / 2) * sin + (-h / 2) * cos);
  return { ...item, w, h, x: cx - w / 2, y: cy - h / 2 };
}