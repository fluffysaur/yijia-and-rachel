/** The moments in the envelope opening that can play a soft paper sound. */
export type InviteSound = "seal" | "slide" | "lift";

/**
 * Sound files under `public/sounds/`, one per moment. `null` stays silent.
 * CC0 clips from Freesound, trimmed to mono 48 kbps (keep the set under 60 KB):
 * seal: "Soft Two-Finger Snap" by jackieAZ (freesound.org/s/388958),
 * slide: "Sliding Envelope" by MTJohnson (freesound.org/s/444431),
 * lift: "flipCard.wav" by Splashdust (freesound.org/s/84322).
 */
export const inviteSoundClips: Record<InviteSound, string | null> = {
    seal: "/sounds/invite-seal.mp3",
    slide: "/sounds/invite-slide.mp3",
    lift: "/sounds/invite-lift.mp3",
};

export const inviteSoundMutedKey = "wedding-invite-sound-muted";

export function readInviteSoundMuted(storage: Storage = localStorage): boolean {
    try {
        return storage.getItem(inviteSoundMutedKey) === "true";
    } catch {
        return false;
    }
}

export function writeInviteSoundMuted(muted: boolean, storage: Storage = localStorage) {
    try {
        storage.setItem(inviteSoundMutedKey, String(muted));
    } catch {
        // Private mode can refuse storage; the choice then lasts for this visit only.
    }
}

/** Plays a moment's clip if it has one. Browsers may refuse; the opening never waits on sound. */
export function playInviteSound(sound: InviteSound, clips: Record<InviteSound, string | null> = inviteSoundClips) {
    const src = clips[sound];
    if (!src || typeof Audio === "undefined") return;
    const audio = new Audio(src);
    audio.volume = 0.6;
    void audio.play().catch(() => undefined);
}
