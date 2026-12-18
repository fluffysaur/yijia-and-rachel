import { ChevronDown } from "lucide-react";
import type { SummaryLine } from "../../../lib/inviteCategories";

/** The summary cards folded into one line; pressing it opens or closes the full cards. */
export function AdminSummaryLine({
    line,
    open,
    onToggle,
    controlsId,
}: {
    line: SummaryLine;
    open: boolean;
    onToggle: () => void;
    controlsId: string;
}) {
    const figure = "font-semibold text-ink lining-nums tabular-nums";
    return (
        <button
            type="button"
            aria-expanded={open}
            aria-controls={controlsId}
            onClick={onToggle}
            className="flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-6 gap-y-1 rounded-xs border border-taupe/15 bg-white/95 px-4 py-2 text-left text-base text-ink/80 shadow-xs transition hover:border-ink hover:bg-cream/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
            <span>
                <span className={figure}>{line.replied}</span> of <span className={figure}>{line.total}</span> invites replied
            </span>
            <span>
                <span className={figure}>{line.church}</span> coming to church
            </span>
            <span>
                <span className={figure}>{line.dinner}</span> coming to dinner
            </span>
            <span>
                <span className={figure}>{line.notInvited}</span> not invited yet
            </span>
            {line.nameFixes > 0 ? (
                <span>
                    <span className={figure}>{line.nameFixes}</span> name {line.nameFixes === 1 ? "fix" : "fixes"} to review
                </span>
            ) : null}
            <span className="ml-auto inline-flex items-center gap-1 text-sm text-taupe">
                {open ? "Hide details" : "Details"}
                <ChevronDown size={16} aria-hidden="true" className={open ? "rotate-180" : ""} />
            </span>
        </button>
    );
}
