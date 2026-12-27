// Kids' names as one comma-separated list ("Millie, Lexi"). Each name is stored on its own child slot
// (customName), so attendance, meals and check-in stay with the right child. Mirrors
// api/admin/_lib/kidsNames.js; kidsNamesParity.test.js keeps them in step.

type KidName = string | null | undefined;

/** One name without the commas and extra spaces that would break the list. */
function cleanKidName(name: KidName): string {
    return (name ?? "").replace(/[\s,]+/g, " ").trim();
}

/** "Millie, Lexi" as ["Millie", "Lexi"]. */
export function parseKidsNames(text: KidName): string[] {
    return (text ?? "").split(",").map(cleanKidName).filter(Boolean);
}

/** Child slot names as "Millie, Lexi"; unnamed slots are left out. */
export function formatKidsNames(names: KidName[]): string {
    return names.map(cleanKidName).filter(Boolean).join(", ");
}

/**
 * The name each child slot should have so that together they read `names`. A child already on the list
 * keeps their slot, so reordering names never swaps two children's replies. New names fill the other
 * slots in order, and slots left over are unnamed (null).
 */
export function assignKidsNames(current: KidName[], names: string[]): (string | null)[] {
    const left = [...names];
    const kept = current.map((name) => {
        const index = left.findIndex((item) => item.toLowerCase() === cleanKidName(name).toLowerCase());
        return index === -1 ? null : left.splice(index, 1)[0];
    });
    return kept.map((name) => name ?? left.shift() ?? null);
}
