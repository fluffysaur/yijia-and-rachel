// Manual order of invites within a category (issue #91). Each category is numbered 0..n-1 and the
// same numbers are pushed to Notion's Sort column, so a Notion view sorted by Category then Sort
// matches the website. Moving an invite renumbers only the category it lands in.
import { normalizeTableName } from "./notionWriteback.js";

/** An admin-entered category: trimmed, comma-free (Notion select names), or null for "no category yet". */
export function cleanCategory(value) {
  return normalizeTableName(value);
}

/**
 * Sort numbers after putting invite `id` at `position` (0-based, clamped; omitted = the end) of its
 * category. `rows` are the invites already in that category, as { id, sort_order }.
 * Returns only the rows whose number changes: [{ id, sort_order }].
 */
export function placeInCategory(rows, id, position) {
  const others = [...rows]
    .filter((row) => row.id !== id)
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const at = Number.isInteger(position) ? Math.min(Math.max(position, 0), others.length) : others.length;
  const ordered = [...others.slice(0, at), { id }, ...others.slice(at)];
  const current = new Map(rows.map((row) => [row.id, row.sort_order]));
  return ordered
    .map((row, index) => ({ id: row.id, sort_order: index }))
    .filter((row) => current.get(row.id) !== row.sort_order);
}
