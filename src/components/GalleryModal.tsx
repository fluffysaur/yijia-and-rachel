import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useDialogFocus } from "../lib/useDialogFocus";
import type { GalleryImage } from "../types/wedding";
import { Button } from "./Button";
import { MonogramRing } from "./MonogramRing";

const arrowClass =
  "inline-flex size-11 cursor-pointer items-center justify-center rounded-xs border border-olive bg-ivory text-olive transition hover:bg-linen focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-apricot";

/** The open photo in its mat, with a placeholder while it loads and a way to try again if it fails. */
function ViewerPhoto({ image, fallbackFocusRef }: { image: GalleryImage; fallbackFocusRef: RefObject<HTMLButtonElement | null> }) {
  const [photo, setPhoto] = useState({ src: image.src, status: "loading", attempt: 0 });
  const previousStatus = useRef(photo.status);

  // A new photo starts over. Setting state during render avoids a frame with the old photo's status.
  if (photo.src !== image.src) setPhoto({ src: image.src, status: "loading", attempt: 0 });

  const setStatus = (status: string) =>
    setPhoto((current) => (current.status === status ? current : { ...current, status }));

  // "Try again" leaves the page when it is used or the photo changes: focus must stay in the dialog.
  useLayoutEffect(() => {
    if (previousStatus.current === "failed" && photo.status !== "failed" && document.activeElement === document.body) {
      fallbackFocusRef.current?.focus();
    }
    previousStatus.current = photo.status;
  }, [photo.status, fallbackFocusRef]);

  const loaded = photo.status === "loaded";
  const failed = photo.status === "failed";

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 text-center [container-type:size]">
      {!failed ? (
        <div className={loaded ? "flex border border-olive/20 bg-linen p-2" : "absolute opacity-0"}>
          <img
            key={`${image.src}-${photo.attempt}`}
            // A cached photo can be complete before React is listening for its load.
            ref={(element) => {
              if (element?.complete && element.naturalWidth > 0) setStatus("loaded");
            }}
            src={image.src}
            alt={image.alt}
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("failed")}
            className="block max-h-[calc(100cqh-var(--spacing)*4-2px)] max-w-[calc(100cqw-var(--spacing)*4-2px)] object-contain"
          />
        </div>
      ) : null}
      {photo.status === "loading" ? <MonogramRing className="content-loading-spinner" /> : null}
      {/* Out of the flow once loaded, so its gap does not take height from the photo. */}
      <p role="status" className={clsx(photo.status === "loading" && "content-loading-spinner", loaded && "sr-only")}>
        {failed ? "This photo did not load." : loaded ? "" : "Loading photo"}
      </p>
      {failed ? (
        <Button
          type="button"
          variant="secondary"
          onClick={() => setPhoto((current) => ({ ...current, status: "loading", attempt: current.attempt + 1 }))}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function GalleryModal({
  images,
  activeIndex,
  onClose,
  onChange,
}: {
  images: GalleryImage[];
  activeIndex: number;
  onClose: () => void;
  onChange: (index: number) => void;
}) {
  const activeImage = images[activeIndex];
  const dialogRef = useRef<HTMLDivElement>(null);
  const thumbnailListRef = useRef<HTMLDivElement>(null);
  const activeThumbRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const minSwipeDistance = 50;

  const showPrevious = useCallback(
    () => onChange((activeIndex - 1 + images.length) % images.length),
    [activeIndex, images.length, onChange]
  );
  const showNext = useCallback(
    () => onChange((activeIndex + 1) % images.length),
    [activeIndex, images.length, onChange]
  );

  // Auto-scroll thumbnail strip to center the active thumbnail
  useEffect(() => {
    if (activeThumbRef.current) {
      activeThumbRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeIndex]);

  useDialogFocus({
    open: true,
    containerRef: dialogRef,
    onClose,
  });

  useEffect(() => {
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") showPrevious();
      if (event.key === "ArrowRight") showNext();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNext, showPrevious]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchEndX.current = null;
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return;
    const distance = touchStartX.current - touchEndX.current;
    if (distance > minSwipeDistance) {
      showNext();
    } else if (distance < -minSwipeDistance) {
      showPrevious();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-ivory text-ink select-none focus:outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Photo Gallery"
    >
      {/* Top bar with counter and close button */}
      <div className="flex items-center justify-between px-4 py-3 md:px-6">
        <div className="text-base">
          {activeIndex + 1} of {images.length}
        </div>
        <button
          ref={closeRef}
          type="button"
          className={arrowClass}
          aria-label="Close gallery"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>

      {/* The photo and its arrows, with swipe support */}
      <div
        className="flex min-h-0 flex-1 flex-col"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative min-h-0 flex-1 px-4 py-2 md:px-16">
          {activeImage ? (
            <ViewerPhoto
              image={activeImage}
              fallbackFocusRef={closeRef}
            />
          ) : null}
        </div>

        <div className="flex justify-center gap-6 py-2">
          <button
            type="button"
            className={arrowClass}
            aria-label="Previous image"
            onClick={showPrevious}
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            className={arrowClass}
            aria-label="Next image"
            onClick={showNext}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      {/* Bottom Thumbnail Strip */}
      <div className="w-full border-t border-olive/20 px-4 py-1">
        <div
          ref={thumbnailListRef}
          className="mx-auto flex max-w-5xl items-center gap-2 overflow-x-auto p-1 scroll-smooth"
          style={{ scrollbarWidth: "none" }}
        >
          {images.map((image, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={image.src}
                ref={isActive ? activeThumbRef : null}
                type="button"
                onClick={() => onChange(index)}
                aria-label={`Go to photo ${index + 1}`}
                className={`relative shrink-0 cursor-pointer rounded-xs transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-apricot ${
                  isActive ? "ring-2 ring-olive opacity-100" : "opacity-65 hover:opacity-100"
                }`}
              >
                <img
                  src={image.src}
                  alt=""
                  loading="lazy"
                  className="size-12 rounded-xs object-cover md:size-14"
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
