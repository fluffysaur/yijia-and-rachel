// A guest's own link to a reply sent through a general link, to copy or send to themselves.
import { useState } from "react";
import { siteConfig } from "../../content/siteConfig";
import { buildInviteLink } from "../../lib/inviteLink";
import { buildShareUrl, copyInviteText } from "../../lib/inviteSend";
import { Button, LinkButton } from "../Button";

/**
 * A WhatsApp message to the guest's own number, or to a chat they pick. A wa.me share link carries the
 * personal link in its text, as the couple's own send links do, and works without the app installed.
 */
function whatsAppSelfUrl(link: string, mobile: string | null) {
    const text = `My RSVP for ${siteConfig.couple.names}'s wedding: ${link}`;
    if (!mobile) return buildShareUrl("whatsapp", text, link);
    return `https://wa.me/${mobile.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function PersonalLink({
    invitePassword,
    mobile = null,
    canChange,
}: {
    invitePassword: string;
    /** The number they just typed, as "+65…". It is never sent back, so it is unknown after a reload. */
    mobile?: string | null;
    /** False once replies can no longer be changed. */
    canChange: boolean;
}) {
    const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
    const link = buildInviteLink(window.location.origin, invitePassword);

    return (
        <div className="border-t border-taupe/20 pt-4">
            <div className="max-w-xl space-y-2">
                <h3 className="font-display text-2xl text-olive">Keep your personal link</h3>
                <p className="text-base leading-relaxed text-ink/80">
                    {canChange ? "Use it to see or change your reply." : "Use it to see your reply."}
                </p>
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
        </div>
    );
}
