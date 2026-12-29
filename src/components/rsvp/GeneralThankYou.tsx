// The screen after a reply through a general link: what was saved for each person, as the server
// answered it, and the guest's personal link.
import { useEffect, useRef, useState } from "react";
import { eventStatuses, shortEventNames } from "../../lib/generalReplyForm";
import { buildInviteLink } from "../../lib/inviteLink";
import { buildShareUrl, copyInviteText } from "../../lib/inviteSend";
import { getGuestDisplayName, type InviteGroup } from "../../types/rsvp";
import { siteConfig } from "../../content/siteConfig";
import { Button, LinkButton } from "../Button";
import { EventStatusList } from "./EventStatusList";

/**
 * A WhatsApp message to the guest's own number, or to a chat they pick. A wa.me share link carries the
 * personal link in its text, as the couple's own send links do, and works without the app installed.
 */
function whatsAppSelfUrl(link: string, mobile: string | null) {
    const text = `My RSVP for ${siteConfig.couple.names}'s wedding: ${link}`;
    if (!mobile) return buildShareUrl("whatsapp", text, link);
    return `https://wa.me/${mobile.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function GeneralThankYou({
    inviteGroup,
    invitePassword,
    mobile = null,
    alreadySaved = false,
    onChangeReply,
}: {
    inviteGroup: InviteGroup;
    /** Only known right after the first send; without it the personal link is left out. */
    invitePassword?: string;
    /** The number they just typed, as "+65…". */
    mobile?: string | null;
    /** An earlier send of this reply had already been saved. */
    alreadySaved?: boolean;
    /** Left out once replies can no longer be changed. */
    onChangeReply?: () => void;
}) {
    const headingRef = useRef<HTMLHeadingElement>(null);
    const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
    const link = invitePassword ? buildInviteLink(window.location.origin, invitePassword) : null;
    const listed = inviteGroup.guests.filter((guest) => eventStatuses(guest).length > 0);
    // Nothing is promised until at least one place is confirmed.
    const confirmed = listed.some((guest) => eventStatuses(guest).some((item) => item.status === "Confirmed"));
    const requested = [
        ...new Set(
            inviteGroup.guests.flatMap((guest) =>
                eventStatuses(guest)
                    .filter((item) => item.status === "Requested")
                    .map((item) => shortEventNames[item.event]),
            ),
        ),
    ];

    useEffect(() => {
        headingRef.current?.focus({ preventScroll: true });
        headingRef.current?.scrollIntoView?.({ block: "center" });
    }, []);

    return (
        <section className="mx-auto max-w-xl space-y-4">
            <h2
                ref={headingRef}
                tabIndex={-1}
                className="text-center font-script text-5xl leading-tight text-olive-mid focus:outline-none"
            >
                Thank you
            </h2>
            {alreadySaved ? (
                <p className="text-center text-base leading-relaxed text-ink/80">
                    We had already received your reply. This is what we saved.
                </p>
            ) : null}
            {listed.length ? (
                <>
                    <p className="text-center text-base leading-relaxed text-ink/80">
                        {confirmed ? "We can’t wait to celebrate with you." : "We’ve received your reply."}
                    </p>
                    <ul className="divide-y divide-taupe/20 border-y border-taupe/20">
                        {inviteGroup.guests.map((guest) => (
                            <li key={guest.id} className="py-3">
                                <h3 className="font-display text-xl break-words text-ink">
                                    {getGuestDisplayName(guest)}
                                </h3>
                                <EventStatusList guest={guest} />
                            </li>
                        ))}
                    </ul>
                    {requested.length ? (
                        <p className="rounded-xs border border-apricot/30 bg-butter p-3 text-base leading-relaxed text-ink">
                            We’ll check our seats for {requested.join(" and ")}. The answer will show on your personal
                            link.
                        </p>
                    ) : null}
                </>
            ) : (
                <p className="text-center text-base leading-relaxed text-ink/80">
                    We’ll miss you. If your plans change, you can update your reply.
                </p>
            )}

            {link ? (
                <div className="space-y-2 border-t border-taupe/20 pt-4">
                    <h3 className="font-display text-2xl text-olive">Keep your personal link</h3>
                    <p className="text-base leading-relaxed text-ink/80">Use it to see or change your reply.</p>
                    <p className="rounded-xs border border-olive/30 bg-white p-3 text-base break-all text-ink select-all">
                        {link}
                    </p>
                    <div className="grid gap-2">
                        <LinkButton href={whatsAppSelfUrl(link, mobile)} target="_blank" rel="noreferrer">
                            Send to my WhatsApp
                        </LinkButton>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                                copyInviteText(link).then(
                                    () => setCopied("yes"),
                                    () => setCopied("failed"),
                                );
                            }}
                        >
                            Copy link
                        </Button>
                    </div>
                    <p role="status" className="text-center text-base text-ink">
                        {copied === "yes"
                            ? "Link copied"
                            : copied === "failed"
                              ? "We couldn’t copy it. Press and hold the link to copy it."
                              : ""}
                    </p>
                </div>
            ) : null}

            {onChangeReply ? (
                <div className="text-center">
                    <Button type="button" variant="ghost" onClick={onChangeReply}>
                        Change my reply
                    </Button>
                </div>
            ) : null}
        </section>
    );
}
