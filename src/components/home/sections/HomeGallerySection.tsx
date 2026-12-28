import { Eye, Images } from "lucide-react";
import { clsx } from "clsx";
import { siteConfig } from "../../../content/siteConfig";
import { Button } from "../../Button";

// Positions in siteConfig.gallery: 0 to 3 are portraits, 4 and 5 are landscapes.
const rows = [
    { grid: "sm:grid-cols-12", photos: [{ index: 0, span: "sm:col-span-5" }, { index: 4, span: "sm:col-span-7" }] },
    { grid: "sm:grid-cols-2", photos: [{ index: 1, span: "" }, { index: 2, span: "" }] },
    { grid: "sm:grid-cols-12", photos: [{ index: 5, span: "sm:col-span-7" }, { index: 3, span: "sm:col-span-5" }] },
];

function GalleryPhoto({ index, className, onOpen }: { index: number; className: string; onOpen: (index: number) => void }) {
    const photo = siteConfig.gallery[index];
    if (!photo) return null;

    return (
        <button
            type="button"
            className={clsx(
                "reveal group block h-95 w-full cursor-zoom-in border border-olive/15 bg-linen p-2 text-left sm:h-115 lg:h-135",
                className,
            )}
            onClick={() => onOpen(index)}
            aria-label={`Open photo ${index + 1}`}
        >
            <span className="relative block h-full overflow-hidden">
                <img
                    src={photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <span className="pointer-events-none absolute inset-0 bg-ink/15 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <span className="pointer-events-none absolute bottom-4 right-4 inline-flex translate-y-1 items-center gap-2 bg-ivory/95 px-3 py-1 text-xs text-ink opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    <Eye className="size-4 text-apricot" />
                    <span>Expand</span>
                </span>
            </span>
        </button>
    );
}

export function HomeGallerySection({ onOpenImage }: { onOpenImage: (index: number) => void }) {
    return (
        <section
            id="gallery"
            className="bg-ivory py-20"
        >
            <div className="section-shell">
                <div className="reveal mb-10 text-center">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">Pre-wedding shoot</p>
                    <h2 className="mt-2 font-script text-4xl leading-tight md:text-6xl text-olive-mid">Gallery</h2>
                </div>

                <div className="grid gap-4 sm:gap-6 lg:gap-8">
                    {rows.map(({ grid, photos }) => (
                        <div
                            key={photos[0].index}
                            className={clsx("grid gap-4 sm:gap-6 lg:gap-8", grid)}
                        >
                            {photos.map(({ index, span }) => (
                                <GalleryPhoto
                                    key={index}
                                    index={index}
                                    className={span}
                                    onOpen={onOpenImage}
                                />
                            ))}
                        </div>
                    ))}
                </div>

                <div className="mt-12 flex justify-center">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => onOpenImage(0)}
                        className="reveal gap-3 px-8"
                    >
                        <Images className="size-4" />
                        <span>View gallery</span>
                    </Button>
                </div>
            </div>
        </section>
    );
}
