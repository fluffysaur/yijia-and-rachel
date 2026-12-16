import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { clsx } from "clsx";
import { useDialogFocus } from "../lib/useDialogFocus";

export function FadeModal({
  open,
  title,
  children,
  onClose,
  closeDisabled = false,
  sheet = false,
  footer
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  /** Full-screen sheet below the `md` breakpoint (edge to edge, title pinned at the top). */
  sheet?: boolean;
  /** Pinned below the scrolling content, always visible. */
  footer?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose,
    closeDisabled
  });

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className={clsx(
        "fixed inset-0 z-50 bg-ink/30 transition-[opacity,visibility] duration-300 focus:outline-none",
        sheet ? "p-0 md:px-4 md:py-10" : "px-4 py-10",
        open ? "visible opacity-100" : "invisible pointer-events-none opacity-0"
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-hidden={!open}
      inert={!open}
    >
      <div
        className={clsx(
          "relative mx-auto flex max-w-3xl flex-col overflow-hidden border-taupe/20 bg-white shadow-[0_20px_60px_rgba(51,43,39,0.12)] transition-all duration-300 before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10",
          sheet ? "h-full border-0 md:h-auto md:max-h-[calc(100dvh-5rem)] md:border" : "max-h-[calc(100dvh-5rem)] border",
          open ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-[0.98] opacity-0"
        )}
      >
        <div
          className={clsx(
            "flex shrink-0 items-start justify-between gap-4 px-6 pt-6 md:px-8 md:pt-8",
            sheet ? "pb-4 md:pb-6" : "pb-6"
          )}
        >
          <h2 className={clsx("font-display text-ink", sheet ? "text-3xl md:text-4xl" : "text-4xl")}>{title}</h2>
          <button
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xs border border-taupe/20 text-ink transition hover:border-ink hover:bg-cream/60 disabled:cursor-not-allowed disabled:opacity-40"
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            disabled={closeDisabled}
          >
            <X size={20} />
          </button>
        </div>
        <div className={clsx("min-h-0 flex-1 overflow-y-auto px-6 md:px-8", footer ? "pb-4" : "pb-6 md:pb-8")}>
          {children}
        </div>
        {footer ? (
          <div className="max-h-[50%] shrink-0 overflow-y-auto border-t border-taupe/15 bg-white px-6 py-4 md:px-8">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
