// Keep in sync with api/admin/_lib/invitePassword.js (the server generates the same shape).
const NUMBER_MIN = 1000;
const NUMBER_RANGE = 9000;

function randomInt(max: number) {
    // Rejection sampling keeps every value equally likely.
    const limit = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    do {
        crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % max;
}

/** Normalize an invite password for comparison by ignoring case, spaces, and hyphens. */
export function normalizeInvitePassword(value: string): string {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "");
}

/** Turn a guest's full name into a lowercase hyphenated slug, dropping accents and punctuation. */
export function formatInviteNameSlug(guestName = ""): string {
    const ascii = String(guestName ?? "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    if (!/[a-z]/.test(ascii)) return "guest";
    const slug = ascii
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return slug || "guest";
}

export function createInvitePassword(guestName = ""): string {
    const slug = formatInviteNameSlug(guestName);
    const num = NUMBER_MIN + randomInt(NUMBER_RANGE);
    return `${slug}-${num}`;
}

// No i, l, o, 0 or 1: people do sometimes type a link by hand.
const LINK_CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

/** The code of a general invite link: 16 random characters (about 79 bits), such as "k7mq-x2vd-9hrt-p4wc". */
export function createLinkCode(): string {
    const chars = Array.from({ length: 16 }, () => LINK_CODE_CHARS[randomInt(LINK_CODE_CHARS.length)]);
    return [0, 4, 8, 12].map((start) => chars.slice(start, start + 4).join("")).join("-");
}

/** Generate one password for `guestName` that does not collide with `takenNormalized` (mutates the set). */
export function createUniquePasswordForName(
    guestName = "",
    takenNormalized: Set<string> = new Set(),
    generate: (name?: string) => string = createInvitePassword,
): string {
    if (generate !== createInvitePassword) {
        for (;;) {
            const candidate = generate(guestName);
            const normalized = normalizeInvitePassword(candidate);
            if (normalized && !takenNormalized.has(normalized)) {
                takenNormalized.add(normalized);
                return candidate;
            }
        }
    }

    for (let attempt = 0; attempt < 16; attempt += 1) {
        const candidate = createInvitePassword(guestName);
        const normalized = normalizeInvitePassword(candidate);
        if (normalized && !takenNormalized.has(normalized)) {
            takenNormalized.add(normalized);
            return candidate;
        }
    }

    const slug = formatInviteNameSlug(guestName);
    const start = randomInt(NUMBER_RANGE);
    for (let offset = 0; offset < NUMBER_RANGE; offset += 1) {
        const num = NUMBER_MIN + ((start + offset) % NUMBER_RANGE);
        const candidate = `${slug}-${num}`;
        const normalized = normalizeInvitePassword(candidate);
        if (!takenNormalized.has(normalized)) {
            takenNormalized.add(normalized);
            return candidate;
        }
    }

    for (let suffix = 2; ; suffix += 1) {
        const num = NUMBER_MIN + randomInt(NUMBER_RANGE);
        const candidate = `${slug}-${num}-${suffix}`;
        const normalized = normalizeInvitePassword(candidate);
        if (!takenNormalized.has(normalized)) {
            takenNormalized.add(normalized);
            return candidate;
        }
    }
}
