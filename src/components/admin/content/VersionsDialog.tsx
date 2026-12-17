import { useEffect, useState } from "react";
import { Button } from "../../Button";
import { FadeModal } from "../../FadeModal";
import { AdminInlineStatus } from "../AdminInlineStatus";
import { loadSectionVersions, type SectionVersions } from "../../../lib/siteContentAdmin";
import { timeAgo } from "./contentSections";
import type { SiteSectionKey } from "../../../types/wedding";

type Row = { id: string; heading: string; value: unknown; current: boolean };

/** Lists a section's saved versions down to the original text. "Load" hands one back as unsaved edits. */
export function VersionsDialog({
    open,
    sectionKey,
    sectionLabel,
    describe,
    dirty,
    onClose,
    onLoad,
}: {
    open: boolean;
    sectionKey: SiteSectionKey;
    sectionLabel: string;
    /** A one-line description of a saved value. */
    describe: (value: unknown) => string;
    /** Loading replaces edits that are not saved yet. */
    dirty: boolean;
    onClose: () => void;
    onLoad: (value: unknown) => void;
}) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<{ key: string; data: SectionVersions | null } | null>(null);
    const requestKey = `${sectionKey}:${attempt}`;

    useEffect(() => {
        if (!open) return;
        const controller = new AbortController();
        loadSectionVersions(sectionKey, controller.signal).then(
            (data) => setState({ key: requestKey, data }),
            () => {
                if (!controller.signal.aborted) setState({ key: requestKey, data: null });
            },
        );
        return () => controller.abort();
    }, [open, sectionKey, requestKey]);

    const current = state?.key === requestKey ? state : null;
    const rows: Row[] = current?.data
        ? [
              ...current.data.versions.map((version, index) => ({
                  id: version.id,
                  heading: `${index === 0 ? "Current version, " : ""}${version.savedBy ?? "Unnamed"}, ${timeAgo(version.savedAt)}`,
                  value: version.value,
                  current: index === 0,
              })),
              ...(current.data.original === null
                  ? []
                  : [{ id: "original", heading: "Original text", value: current.data.original, current: current.data.versions.length === 0 }]),
          ]
        : [];

    return (
        <FadeModal open={open} title={`${sectionLabel} versions`} onClose={onClose} sheet>
            {!current ? (
                <p role="status" className="text-base text-ink/80">
                    Loading the versions...
                </p>
            ) : !current.data ? (
                <div role="alert" className="rounded-xs border border-rose/30 bg-rose/10 p-4">
                    <p className="text-base font-medium text-rose-text">Couldn&apos;t load the versions.</p>
                    <Button type="button" className="mt-3" onClick={() => setAttempt((value) => value + 1)}>
                        Try again
                    </Button>
                </div>
            ) : rows.length === 0 ? (
                <p className="text-base leading-relaxed text-ink/80">Nobody has edited {sectionLabel} yet. The live text is the original.</p>
            ) : (
                <>
                    <p className="text-base leading-relaxed text-ink/80">
                        Load puts an older version into the editor as unsaved edits. You review it like any other change before it goes live.
                    </p>
                    {dirty ? (
                        <AdminInlineStatus variant="error" className="mt-4">
                            Loading replaces the edits you haven&apos;t saved.
                        </AdminInlineStatus>
                    ) : null}
                    <ul className="mt-4 divide-y divide-taupe/15 border-y border-taupe/15">
                        {rows.map((row) => (
                            <li key={row.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-taupe">{row.heading}</p>
                                    <p className="mt-2 break-words text-base leading-relaxed text-ink">{describe(row.value)}</p>
                                </div>
                                {row.current ? null : (
                                    <Button type="button" variant="secondary" aria-label={`Load ${row.heading}`} onClick={() => onLoad(row.value)}>
                                        Load
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </FadeModal>
    );
}
