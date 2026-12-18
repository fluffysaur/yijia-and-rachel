/**
 * Shared admin control sizes. Touch keeps 44px targets; on the admin page, a desktop with a mouse
 * (the `admin-fine:` variant in styles.css) gets 36px controls. Use these instead of `min-h-11` or `size-11`.
 */

/** Height of a button, input, select, tab or menu item. */
export const controlHeightClass = "min-h-11 admin-fine:min-h-9";

/** A square icon-only button. */
export const iconControlClass = "size-11 admin-fine:size-9";

/** Minimum width of a control that holds only an icon or a short count. */
export const controlMinWidthClass = "min-w-11 admin-fine:min-w-9";

/** Vertical padding of a 16px-text field, so it still fits 36px on desktop. */
export const controlPadYClass = "py-2 admin-fine:py-1";
