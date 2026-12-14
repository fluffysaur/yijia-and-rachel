import type { ReactNode } from "react";
import type { InviteSegment } from "../../lib/inviteFormat";

/** The finished invite message, styled as the guest will see it. */
export function InviteMessagePreview({
    segments,
    media,
    label = "Invite message preview",
    className = "",
}: {
    segments: InviteSegment[];
    /** Optional slot above the text, for the shared invite image (not used yet). */
    media?: ReactNode;
    label?: string;
    className?: string;
}) {
    return (
        <div
            className={`rounded-xs border border-taupe/20 bg-cream/40 p-4 ${className}`}
            role="group"
            aria-label={label}
        >
            {media ? <div className="mb-3">{media}</div> : null}
            <p className="text-base leading-relaxed whitespace-pre-wrap break-words text-ink">
                {segments.map((segment, index) => {
                    let node: ReactNode = segment.text;
                    if (segment.code) {
                        node = <code className="rounded-xs bg-taupe/10 px-1 font-mono text-sm">{node}</code>;
                    }
                    if (segment.italic) node = <em>{node}</em>;
                    if (segment.bold) node = <strong className="font-semibold">{node}</strong>;
                    return <span key={index}>{node}</span>;
                })}
            </p>
        </div>
    );
}
