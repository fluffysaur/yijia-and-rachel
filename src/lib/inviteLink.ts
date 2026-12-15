/** Path of the personal invite link. The password travels after `#`, so it never reaches the server. */
export const inviteLinkPath = "/invite";

/** The guest's personal link, or the plain site address when the invite has no password yet. */
export function buildInviteLink(siteUrl: string, password: string | null | undefined) {
    const origin = siteUrl.replace(/\/+$/, "");
    const value = password?.trim() ?? "";
    if (!value) return origin;
    return `${origin}${inviteLinkPath}#${encodeURIComponent(value)}`;
}

/** The password carried by a personal link's hash (`#…`), or null if there is none or it is malformed. */
export function readInviteLinkPassword(hash: string) {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    try {
        const value = decodeURIComponent(raw).trim();
        return value || null;
    } catch {
        return null;
    }
}
