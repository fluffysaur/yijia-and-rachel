/**
 * Shared text styles for the admin tables and phone cards, so a header, label or tag looks the same everywhere.
 * `text-table` is the one 14px size (20px line height), used only on admin tables and cards.
 */

/** The sticky header group of an admin table. */
export const tableHeadGroupClass = "sticky top-0 z-10 border-b border-taupe/15 bg-white text-ink/80 shadow-xs";

/** Text look of a column header: 14px medium, sentence case, darker than taupe. */
export const tableHeadTextClass = "text-table font-medium text-ink/80";

/** Header cell of an admin table column. */
export const tableHeadClass = `bg-white py-3 pr-4 ${tableHeadTextClass}`;

/** Header cell of a numeric column: right-aligned over its right-aligned numbers. */
export const tableHeadNumClass = `${tableHeadClass} text-right`;

/** Body cell of a numeric column. */
export const tableNumCellClass = "text-right tabular-nums";

/** A guest or invite name in a table row or card header. */
export const tableNameClass = "text-base font-semibold text-ink";

/** A label on a phone card ("Dietary", "Table"). */
export const cardLabelClass = "text-table font-medium text-ink/70";

/** The line under a card name, such as the invite it belongs to. */
export const cardSubClass = "text-table text-ink/70";

/** A value on a phone card. */
export const cardValueClass = "text-right text-base text-ink";
