// PostgREST caps every response at `max-rows` (1,000 on hosted Supabase), silently truncating
// larger selects. List queries over tables that can grow past that must page with selectAll.

/** Rows per request. Must not exceed the project's PostgREST max-rows setting. */
export const PAGE_SIZE = 1000;
/** Ids per `.in()` filter, so the request URL stays well under proxy limits. */
export const IN_CHUNK_SIZE = 200;
/** Concurrent row-by-row writes, so large syncs finish quickly without flooding the pool. */
export const WRITE_CONCURRENCY = 10;

/**
 * Select every row of `table`, paging past the max-rows cap.
 * `refine` adds filters and the primary ordering; `id` is appended as a tiebreaker so pages never
 * overlap or skip rows.
 */
export async function selectAll(supabase, table, columns, refine = (query) => query, { pageSize = PAGE_SIZE } = {}) {
  const rows = [];
  for (;;) {
    const { data, error } = await refine(supabase.from(table).select(columns))
      .order("id", { ascending: true })
      .range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function chunk(items, size = IN_CHUNK_SIZE) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** Run `task` over every item, at most `limit` at a time. Rejects with the first error. */
export async function forEachConcurrent(items, task, limit = WRITE_CONCURRENCY) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      await task(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** A readable message from an Error, a Supabase/PostgREST error object, or anything else. */
export function errorMessage(error, fallback) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && typeof error.message === "string" && error.message) {
    return [error.message, error.details, error.hint].filter(Boolean).join(" ");
  }
  return fallback;
}
