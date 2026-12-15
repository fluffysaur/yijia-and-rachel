// Keep in sync with api/admin/_lib/invitePassword.js (the server generates the same shape).
// 128 short, common, easy-to-spell words appended to the main guest's name.
export const invitePasswordWords = [
    "rose", "gold", "sage", "ivory", "dove", "pearl", "bloom", "vow",
    "joy", "lace", "ring", "toast", "amber", "apple", "arch", "bay",
    "bell", "berry", "birch", "brook", "cake", "calm", "candle", "cape",
    "cedar", "cherry", "clay", "clover", "coral", "cotton", "cove", "crane",
    "cream", "daisy", "dawn", "dew", "dune", "elm", "ember", "fawn",
    "fern", "field", "fig", "finch", "flame", "flora", "foam", "frost",
    "garden", "glen", "glow", "grace", "grove", "hazel", "heart", "hill",
    "honey", "hope", "iris", "jade", "kite", "lake", "leaf", "lemon",
    "light", "lily", "lime", "linen", "lotus", "maple", "marble", "mint",
    "mist", "moon", "moss", "nest", "noon", "oak", "ocean", "olive",
    "palm", "park", "path", "peach", "petal", "pine", "plum", "pond",
    "poppy", "rain", "raven", "reed", "river", "robin", "ruby", "sail",
    "sand", "satin", "shell", "silk", "sky", "snow", "spring", "star",
    "stone", "summer", "sun", "swan", "tide", "tulip", "velvet", "violet",
    "wave", "willow", "wind", "cloud", "forest", "acorn", "basil", "comet",
    "gem", "lark", "mango", "opal", "pebble", "spruce", "sugar", "twig",
] as const;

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
    const word = invitePasswordWords[randomInt(invitePasswordWords.length)];
    return `${slug}-${word}`;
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
    const start = randomInt(invitePasswordWords.length);
    for (let offset = 0; offset < invitePasswordWords.length; offset += 1) {
        const word = invitePasswordWords[(start + offset) % invitePasswordWords.length];
        const candidate = `${slug}-${word}`;
        const normalized = normalizeInvitePassword(candidate);
        if (!takenNormalized.has(normalized)) {
            takenNormalized.add(normalized);
            return candidate;
        }
    }

    for (let suffix = 2; ; suffix += 1) {
        const word = invitePasswordWords[randomInt(invitePasswordWords.length)];
        const candidate = `${slug}-${word}-${suffix}`;
        const normalized = normalizeInvitePassword(candidate);
        if (!takenNormalized.has(normalized)) {
            takenNormalized.add(normalized);
            return candidate;
        }
    }
}
