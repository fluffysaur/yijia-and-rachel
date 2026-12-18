/** Collapse runs of spaces and trim, the way a suggested name is stored. */
export function cleanNameFix(value: string): string {
    return value.trim().replace(/\s+/g, " ");
}

/** The sheet's helper copy, shared with the demo repository so both say the same thing. */
export const nameFixMessages = {
    empty: "Type the name as it should read.",
    unchanged: "That's how we have it already.",
    failed: "We couldn't send that. Please try again.",
} as const;

/** What is wrong with a suggested name, or null when it is fine to send. */
export function nameFixProblem(currentName: string, suggestion: string): string | null {
    const next = cleanNameFix(suggestion);
    if (!next) return nameFixMessages.empty;
    if (next.toLowerCase() === cleanNameFix(currentName).toLowerCase()) return nameFixMessages.unchanged;
    return null;
}
