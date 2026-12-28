import { invoke } from "@tauri-apps/api/core";
import type { PageItem, PaperId, ScrapPage, Scrapbook } from "@evernote/core";

type RawPage = { id: string; bookId: string; position: number; paper: string; itemsJson: string; updatedAt: string };
export type StoredImage = { id: string; createdAt: number; data: string };

function readItems(json: string): PageItem[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.id === "string" && typeof i.kind === "string") : [];
  } catch {
    return [];
  }
}

const toPage = (r: RawPage): ScrapPage => ({
  id: r.id, bookId: r.bookId, position: r.position, paper: r.paper as PaperId, items: readItems(r.itemsJson), updatedAt: r.updatedAt,
});

export const scrapbooks = {
  listBooks: () => invoke<Scrapbook[]>("list_books"),

  async createBook(title: string): Promise<Scrapbook> {
    const now = new Date().toISOString();
    const book = { id: crypto.randomUUID(), title: title.trim() || "Untitled scrapbook", createdAt: now, updatedAt: now };
    await invoke("put_book", { book });
    await scrapbooks.addPage(book.id, 0);
    return book;
  },

  renameBook: (book: Scrapbook, title: string) =>
    invoke("put_book", { book: { ...book, title: title.trim() || "Untitled scrapbook", updatedAt: new Date().toISOString() } }),

  deleteBook: (id: string) => invoke("delete_book", { id }),

  async listPages(bookId: string): Promise<ScrapPage[]> {
    return (await invoke<RawPage[]>("list_pages", { bookId })).map(toPage);
  },

  async addPage(bookId: string, position: number, paper: PaperId = "cream"): Promise<ScrapPage> {
    const page: ScrapPage = { id: crypto.randomUUID(), bookId, position, paper, items: [], updatedAt: new Date().toISOString() };
    await scrapbooks.savePage(page);
    return page;
  },

  async savePage(page: ScrapPage): Promise<void> {
    await invoke("put_page", {
      page: { id: page.id, bookId: page.bookId, position: page.position, paper: page.paper, itemsJson: JSON.stringify(page.items), updatedAt: new Date().toISOString() },
    });
  },

  deletePage: (id: string) => invoke("delete_page", { id }),

  addImage: (image: StoredImage) => invoke("add_scrap_image", { image }),

  async getImage(id: string): Promise<StoredImage | null> {
    return (await invoke<StoredImage | null>("get_scrap_image", { id })) ?? null;
  },
};