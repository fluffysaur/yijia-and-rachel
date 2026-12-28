import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { siteConfig } from "../content/siteConfig";
import { HomeGallerySection } from "./home/sections/HomeGallerySection";
import { GalleryModal } from "./GalleryModal";

describe("Gallery Integration", () => {
  it("contains exactly 29 unique photos in siteConfig.gallery", () => {
    expect(siteConfig.gallery.length).toBe(29);
    const uniqueSrcs = new Set(siteConfig.gallery.map((img) => img.src));
    expect(uniqueSrcs.size).toBe(29);
    // Ensure duplicate -2 files were excluded
    siteConfig.gallery.forEach((img) => {
      expect(img.src).not.toMatch(/-2\.jpg$/);
    });
  });

  it("renders the 6 curated preview photos and the 'View gallery' button in HomeGallerySection", () => {
    const handleOpenImage = vi.fn();
    render(<HomeGallerySection onOpenImage={handleOpenImage} />);

    // 4 portraits + 2 landscapes = 6 buttons
    const photoButtons = screen.getAllByRole("button", { name: /Open photo \d+/i });
    expect(photoButtons.length).toBe(6);

    const viewAllButton = screen.getByRole("button", { name: /View gallery/i });
    expect(viewAllButton).toBeDefined();

    fireEvent.click(viewAllButton);
    expect(handleOpenImage).toHaveBeenCalledWith(0);
  });

  it("renders GalleryModal with counter, image, thumbnail navigation, and handles next/prev/close", () => {
    const handleClose = vi.fn();
    const handleChange = vi.fn();

    // Mock scrollIntoView in jsdom
    Element.prototype.scrollIntoView = vi.fn();

    render(
      <GalleryModal
        images={siteConfig.gallery}
        activeIndex={0}
        onClose={handleClose}
        onChange={handleChange}
      />
    );

    // Counter displays "1 of 29"
    expect(screen.getByText("1 of 29")).toBeDefined();

    // Main image rendered with first src
    const mainImg = screen.getByRole("dialog").querySelector("img[src='/gallery/DSC05844.jpg']");
    expect(mainImg).not.toBeNull();

    // Next image button advances
    const nextBtn = screen.getByRole("button", { name: "Next image" });
    fireEvent.click(nextBtn);
    expect(handleChange).toHaveBeenCalledWith(1);

    // Previous image button goes to last image (wrapping)
    const prevBtn = screen.getByRole("button", { name: "Previous image" });
    fireEvent.click(prevBtn);
    expect(handleChange).toHaveBeenCalledWith(28);

    // Thumbnail navigation buttons
    const thumb5 = screen.getByRole("button", { name: "Go to photo 5" });
    fireEvent.click(thumb5);
    expect(handleChange).toHaveBeenCalledWith(4);

    // Close button
    const closeBtn = screen.getByRole("button", { name: "Close gallery" });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

function Viewer() {
  const [index, setIndex] = useState(0);
  return <GalleryModal images={siteConfig.gallery} activeIndex={index} onClose={() => {}} onChange={setIndex} />;
}

describe("Gallery viewer photo states", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  const photo = (index: number) => screen.getByRole("dialog").querySelector(`img[src='${siteConfig.gallery[index].src}'][alt]:not([alt=''])`)!;
  const status = () => screen.getByRole("status");

  it("says the photo is loading until it arrives, and again for the next photo", () => {
    render(<Viewer />);
    expect(status()).toHaveTextContent("Loading photo");
    fireEvent.load(photo(0));
    expect(status()).toHaveTextContent("");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(status()).toHaveTextContent("Loading photo");
  });

  it("does not leave an already cached photo on loading", () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(800);
    render(<Viewer />);
    expect(status()).toHaveTextContent("");
    complete.mockRestore();
    width.mockRestore();
  });

  it("offers Try again for a failed photo, inside the focus trap, and keeps focus after it goes", () => {
    render(<Viewer />);
    fireEvent.error(photo(0));
    expect(status()).toHaveTextContent("This photo did not load.");

    const close = screen.getByRole("button", { name: "Close gallery" });
    const retry = screen.getByRole("button", { name: "Try again" });
    // Tab order: Close, Try again, Previous, Next, thumbnails.
    expect(close.compareDocumentPosition(retry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const previous = screen.getByRole("button", { name: "Previous image" });
    expect(retry.compareDocumentPosition(previous) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    retry.focus();
    fireEvent.click(retry);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(status()).toHaveTextContent("Loading photo");
    expect(photo(0)).not.toBeNull();
    expect(document.activeElement).toBe(close);
  });

  it("clears the failure and keeps focus when the photo changes under it", () => {
    render(<Viewer />);
    fireEvent.error(photo(0));
    screen.getByRole("button", { name: "Try again" }).focus();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(status()).toHaveTextContent("Loading photo");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close gallery" }));
  });
});
