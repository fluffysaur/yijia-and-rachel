import { ChevronLeft, ChevronRight } from "lucide-react";
import { getPageWindow } from "../../lib/pagination";

const controlClass =
    "inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xs border px-3 text-control font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
const idleClass = "border-taupe/20 bg-white text-ink/75 hover:border-ink hover:bg-cream hover:text-ink";
const activeClass = "border-ink bg-ink text-white shadow-xs";

export function Pagination({
    page,
    pageCount,
    total,
    start,
    end,
    onPageChange,
}: {
    page: number;
    pageCount: number;
    total: number;
    start: number;
    end: number;
    onPageChange: (page: number) => void;
}) {
    if (total <= 0) return null;

    return (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink/75" aria-live="polite">
                Showing {start}–{end} of {total}
            </p>
            {pageCount > 1 ? (
                <nav aria-label="Pagination" className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        className={`${controlClass} ${idleClass}`}
                        aria-label="Previous page"
                        disabled={page <= 1}
                        onClick={() => onPageChange(page - 1)}
                    >
                        <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    {getPageWindow(page, pageCount).map((item) =>
                        typeof item === "number" ? (
                            <button
                                key={item}
                                type="button"
                                className={`${controlClass} ${item === page ? activeClass : idleClass}`}
                                aria-label={`Page ${item}`}
                                aria-current={item === page ? "page" : undefined}
                                onClick={() => onPageChange(item)}
                            >
                                {item}
                            </button>
                        ) : (
                            <span key={item} className="px-1 text-ink/50" aria-hidden="true">
                                …
                            </span>
                        ),
                    )}
                    <button
                        type="button"
                        className={`${controlClass} ${idleClass}`}
                        aria-label="Next page"
                        disabled={page >= pageCount}
                        onClick={() => onPageChange(page + 1)}
                    >
                        <ChevronRight size={16} aria-hidden="true" />
                    </button>
                </nav>
            ) : null}
        </div>
    );
}
