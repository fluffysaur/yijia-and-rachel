// Dietary chips mirror the Notion Guest List "Dietary Restrictions" options.
// Keep in sync with api/admin/_lib/notionWriteback.js (a test asserts they match).
// Stored as one text field: chips first, then free text, e.g. "Vegan, Halal; no shellfish".
export const dietaryOptions = [
    "Vegetarian",
    "Vegan",
    "Gluten-Free",
    "Dairy-Free",
    "Nut Allergy",
    "Halal",
    "Kosher",
] as const;

export type DietaryOption = (typeof dietaryOptions)[number];

export function parseDietaryPreference(text: string): { chips: DietaryOption[]; other: string } {
    const chips: DietaryOption[] = [];
    const other: string[] = [];
    for (const token of text.split(/[;,]/)) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const option = dietaryOptions.find((name) => name.toLowerCase() === trimmed.toLowerCase());
        if (option) {
            if (!chips.includes(option)) chips.push(option);
        } else {
            other.push(trimmed);
        }
    }
    return { chips, other: other.join(", ") };
}

export function formatDietaryPreference(chips: readonly DietaryOption[], other: string): string {
    const ordered = dietaryOptions.filter((option) => chips.includes(option));
    const trimmedOther = other.trim();
    return [ordered.join(", "), trimmedOther].filter(Boolean).join("; ");
}
