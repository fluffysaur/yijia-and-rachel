// Kids' names as one comma-separated list ("Millie, Lexi"), as Notion's "Kids Names" column holds them.
// Each name is stored on its own child slot (custom_name), so attendance, meals and check-in stay with
// the right child. Mirrored for the browser in src/lib/kidsNames.ts; kidsNamesParity.test.js keeps them in step.

/** One name without the commas and extra spaces that would break the list. */
function cleanKidName(name) {
  return String(name ?? "").replace(/[\s,]+/g, " ").trim();
}

/** "Millie, Lexi" as ["Millie", "Lexi"]. */
export function parseKidsNames(text) {
  return String(text ?? "").split(",").map(cleanKidName).filter(Boolean);
}

/** Child slot names as "Millie, Lexi"; unnamed slots are left out. */
export function formatKidsNames(names) {
  return names.map(cleanKidName).filter(Boolean).join(", ");
}

/** Whether two lists hold the same names, in any order. */
export function sameKidsNames(a, b) {
  const key = (names) => JSON.stringify(names.map(cleanKidName).filter(Boolean).sort());
  return key(a) === key(b);
}

/**
 * The name each child slot should have so that together they read `names`. A child already on the list
 * keeps their slot, so reordering names never swaps two children's replies. New names fill the other
 * slots in order, and slots left over are unnamed (null).
 */
export function assignKidsNames(current, names) {
  const left = [...names];
  const kept = current.map((name) => {
    const index = left.findIndex((item) => item.toLowerCase() === cleanKidName(name).toLowerCase());
    return index === -1 ? null : left.splice(index, 1)[0];
  });
  return kept.map((name) => name ?? left.shift() ?? null);
}
