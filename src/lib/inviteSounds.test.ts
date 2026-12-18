// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    createInviteSoundPlayer,
    inviteSoundMutedKey,
    markInviteSeen,
    readInviteSeen,
    readInviteSoundMuted,
    writeInviteSoundMuted,
} from "./inviteSounds";

describe("invite sounds", () => {
    afterEach(() => {
        localStorage.clear();
        vi.unstubAllGlobals();
    });

    it("remembers the mute choice", () => {
        expect(readInviteSoundMuted()).toBe(false);
        writeInviteSoundMuted(true);
        expect(localStorage.getItem(inviteSoundMutedKey)).toBe("true");
        expect(readInviteSoundMuted()).toBe(true);
        writeInviteSoundMuted(false);
        expect(readInviteSoundMuted()).toBe(false);
    });

    it("remembers an opening per group and never throws when storage fails", () => {
        expect(readInviteSeen("group-maple")).toBe(false);
        markInviteSeen("group-maple");
        expect(readInviteSeen("group-maple")).toBe(true);
        expect(readInviteSeen("group-oak")).toBe(false);
        const broken = {
            getItem: () => {
                throw new Error("denied");
            },
            setItem: () => {
                throw new Error("denied");
            },
        } as unknown as Storage;
        expect(() => markInviteSeen("group-maple", broken)).not.toThrow();
        expect(readInviteSeen("group-maple", broken)).toBe(false);
    });

    describe("player with Web Audio", () => {
        const clips = { seal: "/sounds/seal.mp3", slide: "/sounds/slide.mp3", lift: null };

        function stubWebAudio() {
            const started: AudioBuffer[] = [];
            const contexts: { resume: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }[] = [];
            const decoded = (url: string) => ({ url }) as unknown as AudioBuffer;
            vi.stubGlobal(
                "fetch",
                vi.fn((url: string) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) })),
            );
            vi.stubGlobal(
                "OfflineAudioContext",
                vi.fn(function () {
                    return { decodeAudioData: (data: string) => Promise.resolve(decoded(data)) };
                }),
            );
            const Context = vi.fn(function () {
                const context = {
                    state: "suspended",
                    destination: {},
                    resume: vi.fn().mockResolvedValue(undefined),
                    close: vi.fn().mockResolvedValue(undefined),
                    createGain: () => ({ gain: { value: 1 }, connect: (node: unknown) => node }),
                    createBufferSource: () => {
                        const source = {
                            buffer: null as AudioBuffer | null,
                            connect: (node: unknown) => node,
                            start: () => started.push(source.buffer!),
                        };
                        return source;
                    },
                };
                contexts.push(context);
                return context;
            });
            vi.stubGlobal("AudioContext", Context);
            return { started, contexts, Context };
        }

        it("loads every clip up front and plays one the moment it is cued", async () => {
            const { started, contexts, Context } = stubWebAudio();
            const player = createInviteSoundPlayer(clips);
            expect(fetch).toHaveBeenCalledTimes(2);
            // Let the fetches and decodes settle, and the context warm up after the first paint.
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(Context).toHaveBeenCalledTimes(1);

            player.play("seal");
            expect(started).toEqual([{ url: "/sounds/seal.mp3" }]);
            expect(contexts[0].resume).toHaveBeenCalled();

            player.play("slide");
            expect(Context).toHaveBeenCalledTimes(1);
            expect(started).toHaveLength(2);

            player.close();
            expect(contexts[0].close).toHaveBeenCalled();
        });

        it("wakes the audio output on prime without playing anything", () => {
            const { started, contexts } = stubWebAudio();
            const player = createInviteSoundPlayer(clips);
            player.prime();
            expect(contexts).toHaveLength(1);
            expect(contexts[0].resume).toHaveBeenCalled();
            expect(started).toHaveLength(0);

            player.play("seal");
            expect(contexts).toHaveLength(1);
        });

        it("stays silent for a moment with no clip, or one that has not loaded yet", () => {
            const { started } = stubWebAudio();
            const player = createInviteSoundPlayer(clips);
            player.play("seal");
            player.play("lift");
            expect(started).toHaveLength(0);
        });
    });

    it("falls back to preloaded audio elements without Web Audio", () => {
        const play = vi.fn().mockResolvedValue(undefined);
        const audio = vi.fn(function (this: { play: typeof play; volume: number; currentTime: number }) {
            this.play = play;
            this.volume = 1;
            this.currentTime = 4;
        });
        vi.stubGlobal("AudioContext", undefined);
        vi.stubGlobal("Audio", audio);
        const player = createInviteSoundPlayer({ seal: "/sounds/seal.mp3", slide: null, lift: null });
        expect(audio).toHaveBeenCalledWith("/sounds/seal.mp3");
        expect(play).not.toHaveBeenCalled();

        player.play("seal");
        player.play("slide");
        expect(play).toHaveBeenCalledTimes(1);
        expect(audio.mock.instances[0]).toMatchObject({ currentTime: 0, volume: 0.6 });
    });
});
