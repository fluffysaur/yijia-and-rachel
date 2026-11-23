// Keep in sync with api/admin/_lib/invitePassword.js (the server generates the same shape).
// 128 words (7 bits each) x 3 + four digits ≈ 34 bits; login rate limiting makes guessing impractical.
export const invitePasswordWords = [
    "rose", "gold", "sage", "ivory", "dove", "pearl", "bloom", "vow",
    "joy", "lace", "ring", "toast", "amber", "apple", "aspen", "autumn",
    "bay", "bell", "berry", "birch", "blossom", "breeze", "brook", "candle",
    "cedar", "cherry", "clover", "coral", "cotton", "cove", "crane", "cream",
    "daisy", "dawn", "dew", "elm", "ember", "fern", "fig", "finch",
    "flame", "flora", "garden", "glow", "grove", "harbor", "hazel", "heart",
    "heron", "honey", "iris", "jade", "jasmine", "juniper", "kite", "lake",
    "lantern", "laurel", "lemon", "lily", "linen", "lotus", "maple", "marble",
    "meadow", "melody", "mint", "moon", "moss", "nectar", "oak", "ocean",
    "olive", "orchid", "palm", "peach", "petal", "pine", "plum", "poppy",
    "quill", "rain", "raven", "reed", "river", "robin", "ruby", "sail",
    "satin", "shell", "silk", "sky", "snow", "sparrow", "spring", "star",
    "stone", "summer", "sun", "swan", "thistle", "tide", "tulip", "velvet",
    "violet", "willow", "wind", "wren", "cocoa", "cloud", "forest", "island",
    "acorn", "basil", "comet", "dahlia", "feather", "gem", "lark", "mango",
    "opal", "pebble", "quartz", "saffron", "spruce", "sugar", "twig", "zinnia",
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

export function createInvitePassword() {
    const words = Array.from({ length: 3 }, () => invitePasswordWords[randomInt(invitePasswordWords.length)]);
    const number = 1000 + randomInt(9000);
    return `${words.join("-")}-${number}`;
}
