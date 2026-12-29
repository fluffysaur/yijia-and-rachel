import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { useDialogFocus } from "../lib/useDialogFocus";
import { RsvpContent } from "./RsvpContent";
import { RsvpModalContext } from "./RsvpModalContext";

export function RsvpModalProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const openRsvp = useCallback(() => {
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setMounted(true);
    setOpen(true);
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      setVisible(true);
    });
  }, []);

  const closeRsvp = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setOpen(false);
    setVisible(false);
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      closeTimeoutRef.current = null;
      setMounted(false);
    }, 520);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose: closeRsvp
  });

  useEffect(() => {
    if (!mounted) return;

    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [mounted]);

  const value = useMemo(() => ({ openRsvp, closeRsvp }), [closeRsvp, openRsvp]);

  return (
    <RsvpModalContext.Provider value={value}>
      {children}
      {mounted ? (
        <div
          ref={dialogRef}
          tabIndex={-1}
          className={clsx(
            "paper-grain fixed inset-0 z-50 transition-opacity duration-500 ease-out focus:outline-none",
            visible ? "opacity-100" : "pointer-events-none opacity-0"
          )}
          role="dialog"
          aria-modal="true"
          aria-label="RSVP"
          aria-hidden={!open}
          inert={!open}
        >
          <button
            className="absolute right-4 top-4 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-xs text-ink transition hover:bg-linen/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
            aria-label="Close RSVP"
            onClick={closeRsvp}
          >
            <X size={20} />
          </button>
          <div
            className={clsx(
              "h-full overflow-y-auto px-4 py-16 transition-all duration-500 ease-out md:px-8",
              visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
            )}
          >
            <div className="mx-auto max-w-4xl">
              <RsvpContent compact />
            </div>
          </div>
        </div>
      ) : null}
    </RsvpModalContext.Provider>
  );
}
