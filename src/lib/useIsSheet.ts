import { useMediaQuery } from "./useMediaQuery";

export const sheetQuery = "(max-width: 639px)";

/** True while dropdowns render as a bottom sheet (below Tailwind's `sm`, 640px). */
export function useIsSheet(): boolean {
    return useMediaQuery(sheetQuery);
}
