/** Number of select filters that are set to something other than "all". */
export function countActiveFilters(filters: Record<string, string>): number {
    return Object.values(filters).filter((value) => value !== "all").length;
}
