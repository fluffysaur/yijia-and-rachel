import { useState } from "react";
import { copyInviteText } from "../../../lib/inviteSend";
import {
    duplicateIntro,
    inviteSource,
    inviteStanding,
    type LinkRow,
    type OverviewDuplicate,
    type OverviewLink,
} from "../../../lib/linksTab";
import { Button } from "../../Button";
import { AdminSheet } from "./AdminSheet";

export function SummarySheet({ text, onCopied, onClose }: { text: string; onCopied: () => void; onClose: () => void }) {
    const [failed, setFailed] = useState(false);
    return (
        <AdminSheet title="Summary to share" onClose={onClose}>
            <pre className="mt-3 whitespace-pre-wrap rounded-xs border border-taupe/20 bg-linen/30 p-3 font-sans text-base wrap-anywhere text-ink">
                {text}
            </pre>
            {failed ? (
                <p role="alert" className="mt-3 text-base text-plum">
                    Couldn’t copy. Select the text above and copy it.
                </p>
            ) : null}
            <Button
                className="mt-4 w-full"
                onClick={() => {
                    setFailed(false);
                    copyInviteText(text).then(onCopied, () => setFailed(true));
                }}
            >
                Copy summary
            </Button>
        </AdminSheet>
    );
}

function PairCard({
    row,
    links,
    onRemove,
}: {
    row: LinkRow;
    links: OverviewLink[];
    onRemove: () => void;
}) {
    const source = inviteSource(row, links);
    return (
        <div className="mt-3 rounded-xs border border-taupe/15 p-4">
            <h3 className="text-base font-semibold wrap-anywhere text-ink">{row.groupName}</h3>
            <p className="text-table text-ink/70">{source}</p>
            <p className="text-table wrap-anywhere text-ink/70">{inviteStanding(row)}</p>
            <Button
                variant="secondary"
                className="mt-3 w-full"
                aria-label={`Remove this one: ${row.groupName}, ${source}. ${inviteStanding(row)}`}
                onClick={onRemove}
            >
                Remove this one
            </Button>
        </div>
    );
}

export function DuplicateSheet({
    reply,
    other,
    pair,
    links,
    onRemove,
    onKeepBoth,
    onClose,
}: {
    reply: LinkRow;
    other: LinkRow;
    pair: OverviewDuplicate;
    links: OverviewLink[];
    onRemove: (row: LinkRow) => void;
    onKeepBoth: () => void;
    onClose: () => void;
}) {
    return (
        <AdminSheet title="Same person?" onClose={onClose}>
            <p className="mt-3 text-base wrap-anywhere text-ink">
                {duplicateIntro(pair, reply, other)} Remove one, or keep both if they are different people.
            </p>
            <PairCard row={other} links={links} onRemove={() => onRemove(other)} />
            <PairCard row={reply} links={links} onRemove={() => onRemove(reply)} />
            <Button className="mt-3 w-full" onClick={onKeepBoth}>
                Different people
            </Button>
        </AdminSheet>
    );
}
