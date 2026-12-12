import { describe, expect, it } from "vitest";
import { JournalService, type EntryRepository, type JournalEntry } from "./index";

function memory(): EntryRepository {
  const map = new Map<string, JournalEntry>();
  return {
    get: async (id) => map.get(id),
    list: async () => [...map.values()],
    put: async (e) => { map.set(e.id, e); },
  };
}

describe("JournalService", () => {
  it("saves and searches entries", async () => {
    const s = new JournalService(memory());
    const e = await s.create("2026-12-12");
    await s.save({ ...e, title: "Demo: morning walk", tags: ["patan"] });
    expect(await s.search("PATAN")).toHaveLength(1);
    expect(await s.search("missing")).toHaveLength(0);
  });

  it("hides deleted entries and restores them", async () => {
    const s = new JournalService(memory());
    const e = await s.create("2026-12-12");
    await s.setDeleted(e.id, true);
    expect(await s.search()).toHaveLength(0);
    await s.setDeleted(e.id, false);
    expect(await s.search()).toHaveLength(1);
  });
});
