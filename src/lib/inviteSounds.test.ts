import { afterEach, describe, expect, it, vi } from "vitest";
import {
    inviteSoundClips,
    inviteSoundMutedKey,
    playInviteSound,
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

    it("stays silent while a moment has no clip", () => {
        const audio = vi.fn();
        vi.stubGlobal("Audio", audio);
        playInviteSound("seal", { ...inviteSoundClips, seal: null });
        expect(audio).not.toHaveBeenCalled();
    });

    it("plays a moment's clip when it has one", () => {
        const play = vi.fn().mockResolvedValue(undefined);
        const audio = vi.fn(function (this: { play: typeof play; volume: number }) {
            this.play = play;
            this.volume = 1;
        });
        vi.stubGlobal("Audio", audio);
        playInviteSound("seal", { ...inviteSoundClips, seal: "/sounds/seal.mp3" });
        expect(audio).toHaveBeenCalledWith("/sounds/seal.mp3");
        expect(play).toHaveBeenCalled();
    });
});
