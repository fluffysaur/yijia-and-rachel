/** The moments in the envelope opening that can play a soft paper sound. */
export type InviteSound = "seal" | "slide" | "lift";

/**
 * Sound files under `public/sounds/`, one per moment. `null` stays silent.
 * CC0 clips from Freesound, mono 48 kbps with the lead-in silence cut so each sounds on its cue
 * (keep the set under 60 KB):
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

/** Per-group storage name, so families sharing a phone each get a first opening. */
const inviteSeenName = (groupKey: string) => `wedding-invite-opened:${groupKey}`;

/** True once this device has seen the invite group's envelope open in full. Any storage failure counts as not seen. */
export function readInviteSeen(groupKey: string, storage: Storage = localStorage): boolean {
    try {
        return storage.getItem(inviteSeenName(groupKey)) === "true";
    } catch {
        return false;
    }
}

export function markInviteSeen(groupKey: string, storage: Storage = localStorage) {
    try {
        storage.setItem(inviteSeenName(groupKey), "true");
    } catch {
        // Private mode can refuse storage; the next visit then plays in full again.
    }
}

const inviteSoundVolume = 0.6;

type InviteSoundClips = Record<InviteSound, string | null>;

export type InviteSoundPlayer = {
    /** Plays a moment's clip at once. A clip that has not loaded yet stays silent rather than play late. */
    play: (sound: InviteSound) => void;
    /** Starts the audio output ahead of the first cue. Call it from a press, which browsers count as a gesture. */
    prime: () => void;
    /** Releases the audio context; call when the opening leaves the page. */
    close: () => void;
};

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | undefined {
    if (typeof window === "undefined") return undefined;
    return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
}

/**
 * Fetches and decodes every clip up front, so each cue sounds the moment the opening reaches it.
 * Web Audio plays a decoded buffer with no start-up lag (a fresh `new Audio()` per cue lags,
 * badly on iOS). The context is made just after the page paints, since the first one can block for
 * ~200ms in Chrome; browsers hold it paused until a tap, and `prime` or `play` resume it then.
 * Browsers without Web Audio fall back to preloaded `<audio>` elements.
 */
export function createInviteSoundPlayer(clips: InviteSoundClips = inviteSoundClips): InviteSoundPlayer {
    const entries = (Object.entries(clips) as [InviteSound, string | null][]).filter(
        (entry): entry is [InviteSound, string] => Boolean(entry[1]),
    );
    const Context = audioContextClass();

    if (!Context || typeof OfflineAudioContext === "undefined" || typeof fetch === "undefined") {
        if (typeof Audio === "undefined") return { play: () => undefined, prime: () => undefined, close: () => undefined };
        const elements = new Map(
            entries.map(([sound, src]) => {
                const audio = new Audio(src);
                audio.preload = "auto";
                audio.volume = inviteSoundVolume;
                return [sound, audio] as const;
            }),
        );
        return {
            play: (sound) => {
                const audio = elements.get(sound);
                if (!audio) return;
                audio.currentTime = 0;
                void audio.play().catch(() => undefined);
            },
            prime: () => undefined,
            close: () => elements.forEach((audio) => audio.pause()),
        };
    }

    // Decoding needs no running context, so an offline one keeps the browser's autoplay rules quiet.
    const decoder = new OfflineAudioContext(1, 1, 44100);
    const buffers = new Map<InviteSound, AudioBuffer>();
    for (const [sound, src] of entries) {
        void fetch(src)
            .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(src))))
            .then((data) => decoder.decodeAudioData(data))
            .then((buffer) => buffers.set(sound, buffer))
            .catch(() => undefined);
    }

    let context: AudioContext | null = null;
    let closed = false;
    const warmUp = window.setTimeout(() => {
        try {
            if (!closed) context ??= new Context();
        } catch {
            // Made on the first tap instead.
        }
    }, 0);
    const wake = () => {
        context ??= new Context();
        if (context.state === "suspended") void context.resume().catch(() => undefined);
        return context;
    };
    return {
        play: (sound) => {
            try {
                const context = wake();
                const buffer = buffers.get(sound);
                if (!buffer) return;
                const source = context.createBufferSource();
                const gain = context.createGain();
                gain.gain.value = inviteSoundVolume;
                source.buffer = buffer;
                source.connect(gain).connect(context.destination);
                source.start();
            } catch {
                // Sound is a nicety; the opening never waits on it.
            }
        },
        prime: () => {
            try {
                wake();
            } catch {
                // A browser that refuses now will be asked again on the next cue.
            }
        },
        close: () => {
            closed = true;
            window.clearTimeout(warmUp);
            void context?.close().catch(() => undefined);
            context = null;
        },
    };
}
