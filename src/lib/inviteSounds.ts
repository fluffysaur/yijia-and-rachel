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

const inviteSoundVolume = 0.6;

type InviteSoundClips = Record<InviteSound, string | null>;

export type InviteSoundPlayer = {
    /** Plays a moment's clip at once. A clip that has not loaded yet stays silent rather than play late. */
    play: (sound: InviteSound) => void;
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
 * badly on iOS). The context is made on the first `play`, inside the seal tap, so browsers allow it.
 * Browsers without Web Audio fall back to preloaded `<audio>` elements.
 */
export function createInviteSoundPlayer(clips: InviteSoundClips = inviteSoundClips): InviteSoundPlayer {
    const entries = (Object.entries(clips) as [InviteSound, string | null][]).filter(
        (entry): entry is [InviteSound, string] => Boolean(entry[1]),
    );
    const Context = audioContextClass();

    if (!Context || typeof OfflineAudioContext === "undefined" || typeof fetch === "undefined") {
        if (typeof Audio === "undefined") return { play: () => undefined, close: () => undefined };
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
    return {
        play: (sound) => {
            try {
                context ??= new Context();
                if (context.state === "suspended") void context.resume().catch(() => undefined);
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
        close: () => {
            void context?.close().catch(() => undefined);
            context = null;
        },
    };
}
