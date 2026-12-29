// The screen after a reply through a general link: what was saved for each person, as the server
// answered it, and the guest's personal link.
import { useEffect, useRef } from "react";
import { eventStatuses, shortEventNames } from "../../lib/generalReplyForm";
import { getGuestDisplayName, type InviteGroup } from "../../types/rsvp";
import { Button } from "../Button";
import { EventStatusList } from "./EventStatusList";
import { PersonalLink } from "./PersonalLink";

export function GeneralThankYou({
    inviteGroup,
    invitePassword,
    mobile = null,
    alreadySaved = false,
    onChangeReply,
}: {
    inviteGroup: InviteGroup;
    /** Without it the personal link is left out. */
    invitePassword?: string;
    /** The number they just typed, as "+65…". */
    mobile?: string | null;
    /** An earlier send of this reply had already been saved. */
    alreadySaved?: boolean;
    /** Left out once replies can no longer be changed. */
    onChangeReply?: () => void;
}) {
    const headingRef = useRef<HTMLHeadingElement>(null);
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

            {invitePassword ? (
                <PersonalLink invitePassword={invitePassword} mobile={mobile} canChange={Boolean(onChangeReply)} />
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
