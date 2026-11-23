import { describe, expect, it } from "vitest";
import { chunk, errorMessage, forEachConcurrent, selectAll } from "./paged.js";
import { cappedSupabase } from "./testing/cappedSupabase.js";

const rows = (count) =>
  Array.from({ length: count }, (_, index) => ({ id: `row-${String(index).padStart(5, "0")}`, group: index % 3 }));

describe("selectAll", () => {
  it("pages past the 1,000-row cap that truncates a plain select", async () => {
    const supabase = cappedSupabase({ invite_guests: rows(2345) });

    const plain = await supabase.from("invite_guests").select("*");
    expect(plain.data).toHaveLength(1000);

    const all = await selectAll(supabase, "invite_guests", "*");
    expect(all).toHaveLength(2345);
    expect(new Set(all.map((row) => row.id)).size).toBe(2345);
    expect(supabase.requests).toHaveLength(1 + 3);
  });

  it("applies filters and keeps the caller's ordering", async () => {
    const supabase = cappedSupabase({ invite_guests: rows(1500) });
    const all = await selectAll(supabase, "invite_guests", "*", (query) =>
      query.eq("group", 1).order("group", { ascending: true }),
    );
    expect(all).toHaveLength(500);
    expect(all.every((row) => row.group === 1)).toBe(true);
  });

  it("makes one request for small tables and throws Supabase errors", async () => {
    const supabase = cappedSupabase({ invite_guests: rows(3) });
    expect(await selectAll(supabase, "invite_guests", "*")).toHaveLength(3);
    expect(supabase.requests).toHaveLength(1);

    const failing = {
      from: () => ({
        select() {
          return this;
        },
        order() {
          return this;
        },
        range: () => Promise.resolve({ data: null, error: { message: "boom" } }),
      }),
    };
    await expect(selectAll(failing, "invite_guests", "*")).rejects.toEqual({ message: "boom" });
  });
});

describe("chunk", () => {
  it("splits into fixed-size chunks", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe("forEachConcurrent", () => {
  it("runs every item with bounded concurrency", async () => {
    let active = 0;
    let peak = 0;
    const seen = [];
    await forEachConcurrent(
      Array.from({ length: 25 }, (_, index) => index),
      async (item) => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        seen.push(item);
        active -= 1;
      },
      4,
    );
    expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, index) => index));
    expect(peak).toBe(4);
  });

  it("rejects with the first error", async () => {
    await expect(
      forEachConcurrent([1, 2, 3], async (item) => {
        if (item === 2) throw new Error("nope");
      }),
    ).rejects.toThrow("nope");
  });
});

describe("errorMessage", () => {
  it("reads Errors and PostgREST error objects", () => {
    expect(errorMessage(new Error("plain"), "fallback")).toBe("plain");
    expect(
      errorMessage(
        { message: "duplicate key value violates unique constraint", details: "Key (notion_page_id)=(x) already exists." },
        "fallback",
      ),
    ).toBe("duplicate key value violates unique constraint Key (notion_page_id)=(x) already exists.");
    expect(errorMessage(null, "fallback")).toBe("fallback");
  });
});
