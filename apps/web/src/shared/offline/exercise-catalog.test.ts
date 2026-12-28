import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Exercise } from "../api/types";
import { filterCatalog, readCatalog, refreshCatalog, setCatalogNote, setCatalogStorage } from "./exercise-catalog";
import { setOutboxUser } from "./outbox-store";

const shoulders = { id: "g-shoulders", slug: "shoulders", name: "Shoulders" };
const side = { id: "r-side", slug: "delts_side", name: "Side delts" };

function exercise(name: string, role: "PRIMARY" | "SECONDARY" | null, setCount = 0, lastDoneAt = "2026-12-01T10:00:00Z"): Exercise {
  return {
    id: name, name, equipment: "cable", exerciseType: null, primaryMuscleGroup: shoulders,
    muscleGroups: [{ ...shoulders, role: "PRIMARY" }],
    muscleRegions: role ? [{ ...side, role }] : [],
    ...(setCount ? { history: { setCount, lastDoneAt } } : {})
  } as unknown as Exercise;
}

const items = [
  exercise("Arnold press", "SECONDARY"),
  exercise("Cable lateral raise", "PRIMARY", 6),
  exercise("Lateral raise", "PRIMARY"),
  exercise("Machine lateral raise", "PRIMARY", 6, "2026-12-20T10:00:00Z"),
  exercise("Overhead press", "SECONDARY", 90),
  exercise("Rear fly", null, 4)
];
const names = (filters: Parameters<typeof filterCatalog>[1]): string[] => filterCatalog(items, filters).map((item) => item.name);

describe("the phone's exercise list", () => {
  it("lists most done first, then latest, then never-done exercises by name", () => {
    assert.deepEqual(names({ sort: "history" }), ["Overhead press", "Machine lateral raise", "Cable lateral raise", "Rear fly", "Arnold press", "Lateral raise"]);
  });

  it("puts exercises that mainly train a filtered region first", () => {
    assert.deepEqual(names({ sort: "history", muscleRegionIds: ["r-side"] }), ["Machine lateral raise", "Cable lateral raise", "Overhead press", "Lateral raise", "Arnold press"]);
  });

  it("finds regions by name, also without the space", () => {
    const expected = ["Machine lateral raise", "Cable lateral raise", "Lateral raise", "Overhead press", "Arnold press"];
    assert.deepEqual(names({ sort: "history", search: "side delts" }), expected);
    assert.deepEqual(names({ sort: "history", search: "sidedelts" }), expected);
  });

  it("keeps an exact name ahead of done exercises", () => {
    assert.equal(names({ sort: "history", search: "lateral raise" })[0], "Lateral raise");
  });
});

describe("a phone shared by two people", () => {
  beforeEach(() => {
    const raw = JSON.stringify({ savedAt: 1, userId: "one", items });
    setCatalogStorage({ read: () => raw, write: () => undefined });
  });

  it("keeps a saved note, for its owner only", () => {
    let raw = JSON.stringify({ savedAt: 1, userId: "one", items });
    setCatalogStorage({ read: () => raw, write: (value) => { raw = value; } });
    const note = (userId: string | null): string | undefined => readCatalog(userId)?.find((item) => item.name === "Rear fly")?.note;
    setCatalogNote("two", "Rear fly", "Not mine");
    assert.equal(note("one"), undefined);
    setCatalogNote("one", "Rear fly", "Seat height 4");
    assert.deepEqual([note("one"), note("two"), note(null)], ["Seat height 4", undefined, undefined]);
    setCatalogNote("one", "Rear fly", null);
    assert.equal(note("one"), undefined);
  });

  it("shows set counts only to the person they belong to", () => {
    assert.equal(readCatalog("one")?.filter((item) => item.history).length, 4);
    assert.equal(readCatalog("two")?.length, items.length);
    assert.equal(readCatalog("two")?.some((item) => item.history), false);
    assert.equal(readCatalog(null)?.some((item) => item.history), false);
  });
});

describe("downloading the phone's list", () => {
  const realFetch = globalThis.fetch;
  let written: string[] = [];
  beforeEach(() => {
    written = [];
    setCatalogStorage({ read: () => written.at(-1) ?? null, write: (value) => void written.push(value) });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    setOutboxUser(null);
  });
  const answer = (during: () => void): void => {
    globalThis.fetch = async () => {
      during();
      return Response.json({ data: { items, pagination: { total: items.length } } });
    };
  };

  it("keeps the copy under the person it was downloaded for", async () => {
    setOutboxUser("one");
    answer(() => undefined);
    await refreshCatalog("one");
    assert.equal(readCatalog("one")?.some((item) => item.history), true);
  });

  it("drops the download when someone else signs in meanwhile", async () => {
    setOutboxUser("one");
    answer(() => setOutboxUser("two"));
    await refreshCatalog("one");
    assert.equal(written.length, 0);
  });
});
