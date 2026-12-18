import { ChevronDown } from "lucide-react";
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button } from "../../Button";
import { DropdownSurface } from "../../DropdownSurface";
import { useIsSheet } from "../../../lib/useIsSheet";
import {
    categoryFilterLabel,
    isSameCategoryFilter,
    type CategoryFilter,
    type CategoryStat,
} from "../../../lib/inviteCategories";
import { cleanCategoryInput } from "../../../lib/inviteList";
import { InlineAddInvite } from "./inviteEditorParts";
import { controlHeightClass } from "../controlStyles";

type RailProps = {
    stats: CategoryStat[];
    total: number;
    replied: number;
    selected: CategoryFilter;
    /** Fires on any selection, including arrow keys. */
    onSelect: (filter: CategoryFilter) => void;
    /** Fires only when an entry is clicked or pressed; the picker closes on it. */
    onChoose?: (filter: CategoryFilter) => void;
    /** The category a dragged invite is over, so its entry lights up. */
    dropTarget?: { category: string | null } | null;
    /** Adds the first invite of a new category; omit to hide "+ Add category". */
    onAddCategory?: (category: string, firstInvite: string) => void;
    /** Why adding is off right now (a search or filter is active); shown as a hint. */
    addDisabledReason?: string | null;
};

type Entry = { key: string; filter: CategoryFilter; label: string; count: number; replied: number };

function toEntries({ stats, total, replied }: Pick<RailProps, "stats" | "total" | "replied">): Entry[] {
    return [
        { key: "all", filter: null, label: "All invites", count: total, replied },
        ...stats.map((stat) => ({
            key: `cat:${stat.category ?? ""}`,
            filter: { category: stat.category },
            label: stat.label,
            count: stat.count,
            replied: stat.replied,
        })),
    ];
}

/** "+ Add category": asks for a name, then the first invite in it, so no empty category is ever stored. */
function AddCategory({
    onAddCategory,
    disabledReason,
}: {
    onAddCategory: (category: string, firstInvite: string) => void;
    disabledReason?: string | null;
}) {
    const [step, setStep] = useState<{ category: string } | "name" | null>(null);

    if (step === "name") {
        return (
            <InlineAddInvite
                label="New category name"
                submitLabel="Next"
                onSubmit={(name) => {
                    const category = cleanCategoryInput(name);
                    if (category) setStep({ category });
                }}
                onCancel={() => setStep(null)}
            />
        );
    }
    if (step) {
        return (
            <InlineAddInvite
                label={`First invite in ${step.category}`}
                placeholder="Main guest name"
                submitLabel="Add invite"
                onSubmit={(name) => {
                    onAddCategory(step.category, name);
                    setStep(null);
                }}
                onCancel={() => setStep(null)}
            />
        );
    }
    return (
        <div>
            <Button
                variant="ghost"
                className="w-full whitespace-nowrap px-2"
                disabled={Boolean(disabledReason)}
                onClick={() => setStep("name")}
            >
                + Add category
            </Button>
            {disabledReason ? <p className="px-3 text-sm text-ink/70">{disabledReason}</p> : null}
        </div>
    );
}

/** The category list: a single-select radio group (arrow keys move and select), each with its count and replied bar. */
function CategoryList(props: RailProps & { sheet?: boolean }) {
    const entries = toEntries(props);
    const listRef = useRef<HTMLUListElement | null>(null);
    const selectedIndex = Math.max(
        0,
        entries.findIndex((entry) => isSameCategoryFilter(entry.filter, props.selected)),
    );

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
        const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
        if (!delta) return;
        event.preventDefault();
        const next = (selectedIndex + delta + entries.length) % entries.length;
        props.onSelect(entries[next].filter);
        requestAnimationFrame(() =>
            listRef.current?.querySelectorAll<HTMLElement>("[role='radio']")[next]?.focus(),
        );
    };

    return (
        <>
            <ul ref={listRef} role="radiogroup" aria-label="Category" className={props.sheet ? "" : "space-y-1"} onKeyDown={handleKeyDown}>
                {entries.map((entry, index) => {
                    const checked = index === selectedIndex;
                    const dropping =
                        props.dropTarget !== undefined &&
                        props.dropTarget !== null &&
                        entry.filter !== null &&
                        entry.filter.category === props.dropTarget.category;
                    const percent = entry.count === 0 ? 0 : Math.round((entry.replied / entry.count) * 100);
                    return (
                        <li key={entry.key}>
                            <button
                                type="button"
                                role="radio"
                                aria-checked={checked}
                                tabIndex={checked ? 0 : -1}
                                // Dragging an invite onto a category moves it to the end of that category.
                                data-rail-category={entry.filter ? (entry.filter.category ?? "") : undefined}
                                onClick={() => (props.onChoose ?? props.onSelect)(entry.filter)}
                                className={`block min-h-11 w-full cursor-pointer px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    props.sheet
                                        ? `rounded-none border-b border-taupe/15 px-4 ${checked ? "bg-cream" : "hover:bg-cream/40"}`
                                        : `rounded-xs border ${
                                              dropping
                                                  ? "border-ink bg-cream"
                                                  : checked
                                                    ? "border-taupe/30 bg-cream/60"
                                                    : "border-transparent hover:bg-cream/40"
                                          }`
                                }`}
                            >
                                <span className="flex items-baseline justify-between gap-3">
                                    <span className={`min-w-0 break-words text-base text-ink ${checked ? "font-medium" : ""}`}>
                                        {entry.label}
                                    </span>
                                    <span className="shrink-0 text-sm text-ink/70 lining-nums tabular-nums">{entry.count}</span>
                                </span>
                                <span className="mt-1 block h-0.5 bg-taupe/15" aria-hidden="true">
                                    <span className="block h-full bg-ink/70" style={{ width: `${percent}%` }} />
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {props.onAddCategory ? (
                <div className={props.sheet ? "p-2" : "mt-2 border-t border-taupe/15 pt-2"}>
                    <AddCategory onAddCategory={props.onAddCategory} disabledReason={props.addDisabledReason} />
                </div>
            ) : null}
        </>
    );
}

/** From xl up: a sticky left rail listing every category. */
export function InviteCategoryRail(props: RailProps) {
    return (
        <nav
            aria-label="Invite categories"
            className="sticky top-20 max-h-screen w-50 shrink-0 self-start overflow-y-auto"
        >
            <CategoryList {...props} />
        </nav>
    );
}

/** Below xl and on phones: a full-width "All categories" picker that opens the same list as a floating overlay. */
export function InviteCategoryPicker(props: RailProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const isSheet = useIsSheet();
    const label = categoryFilterLabel(props.stats, props.selected) ?? "All categories";

    const close = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    return (
        <div
            className="relative mt-3"
            onKeyDown={(event) => {
                if (event.key === "Escape" && open) {
                    event.stopPropagation();
                    close();
                }
            }}
        >
            {open && !isSheet ? (
                <div
                    aria-hidden="true"
                    data-testid="invite-category-picker-backdrop"
                    className="fixed inset-0 z-20 bg-ink/15"
                    onClick={close}
                />
            ) : null}
            <button
                ref={triggerRef}
                type="button"
                aria-expanded={open}
                aria-controls="invite-category-picker"
                aria-label={`Category: ${label}`}
                onClick={() => setOpen((value) => !value)}
                className={`relative z-30 flex ${controlHeightClass} w-full cursor-pointer items-center justify-between gap-3 rounded-xs border bg-white px-3 text-left text-base text-ink transition hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    open ? "border-ink" : "border-taupe/20"
                }`}
            >
                <span className="min-w-0 truncate">{label}</span>
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 ${open ? "rotate-180" : ""}`} />
            </button>
            <DropdownSurface
                open={open}
                onClose={close}
                title="Category"
                id="invite-category-picker"
                initialFocusSelector="[role='radio'][tabindex='0']"
                popoverClassName="absolute inset-x-0 top-full z-30 mt-1 rounded-xs border border-taupe/40 bg-white p-2 shadow-md before:pointer-events-none before:absolute before:inset-1 before:border before:border-taupe/10"
            >
                <div className={isSheet ? "" : "relative max-h-80 overflow-y-auto p-1"}>
                    <CategoryList
                        {...props}
                        sheet={isSheet}
                        onChoose={(filter) => {
                            props.onSelect(filter);
                            close();
                        }}
                    />
                </div>
            </DropdownSurface>
        </div>
    );
}
