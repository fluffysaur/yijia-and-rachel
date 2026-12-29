import type { InviteMessageFormat } from "./inviteMessage";

export type InviteApp = "whatsapp" | "telegram";

export const inviteApps: { id: InviteApp; label: string; format: InviteMessageFormat }[] = [
    { id: "whatsapp", label: "WhatsApp", format: "whatsapp" },
    { id: "telegram", label: "Telegram", format: "telegram" },
];

export function getInviteAppLabel(app: InviteApp) {
    return inviteApps.find((item) => item.id === app)?.label ?? app;
}

/**
 * Copy text to the clipboard. Copying is the only hand-off to the app: a link with the message in it would
 * leave the guest's password in the browser history. Not async on purpose: the write starts on the same tick as the tap,
 * so browsers that need a user gesture (Safari) still allow it. Rejects when copying is not possible.
 */
export function copyInviteText(text: string): Promise<void> {
    if (!navigator.clipboard?.writeText) return Promise.reject(new Error("Clipboard is not available."));
    return navigator.clipboard.writeText(text);
}

/** The app's share page with the message filled in. `link` is the guest's personal link (Telegram wants it as its own field). */
export function buildShareUrl(app: InviteApp, text: string, link: string): string {
    if (app === "telegram") {
        return `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** A WhatsApp chat with one number ("+6580000000"), the message filled in. Never put a password or link in it. */
export function buildWhatsAppChatUrl(mobile: string, text: string): string {
    return `https://wa.me/${mobile.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
