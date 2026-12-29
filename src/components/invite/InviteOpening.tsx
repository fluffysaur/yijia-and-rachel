import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "../Button";
import { MonogramRing } from "../MonogramRing";
import { BotanicalFallingLeaves } from "../effects/BotanicalFallingLeaves";
import { openingTimeline, type Invitation } from "../../lib/inviteOpening";
import {
    createInviteSoundPlayer,
    markInviteSeen,
    readInviteSeen,
    readInviteSoundMuted,
    writeInviteSoundMuted,
    type InviteSound,
    type InviteSoundPlayer,
} from "../../lib/inviteSounds";
import { prefersReducedMotion } from "../../lib/reducedMotion";
import { InviteCard } from "./InviteCard";
import { Monogram } from "./Monogram";
import "./inviteEnvelope.css";

/**
 * "loading" and "error" are the stage before the invitation arrives (the monogram ring draws or stands
 * still); "settling" is the fade into the sealed envelope. The seal can be pressed from "sealed" on.
 */
type Phase = "loading" | "error" | "settling" | "sealed" | "opening" | "open";

/** What the stage shows when the invitation could not be loaded. */
export type InviteLoadError = {
    message: string;
    onRetry: () => void;
    /** Left out when a password would not help, so the button stays hidden. */
    onPassword?: () => void;
};

type InviteOpeningProps = {
    /** Null while the guest is being signed in and the invitation loads. */
    invitation: Invitation | null;
    /** With no invitation yet: the reason the wait ended. */
    loadError?: InviteLoadError | null;
    /** Admin preview mode: mutes sound by default, skips seen/localStorage writes, and keeps actions inert. */
    preview?: boolean;
    onRsvp: () => void;
    onViewSite: () => void;
};

/** The ring and its words stay hidden this long, so a fast load goes straight to the envelope. */
export const inviteLoaderDelayMs = 500;

/** How long the loader waits before it says that loading is slow. */
export const inviteSlowMs = 6000;

/** The ring turning into the seal as the envelope fades in; shorter with reduced motion. */
export const inviteSettleMs = 1200;
const reducedSettleMs = 500;

/** True once `active` has lasted `ms`; starts over each time `active` turns on again. */
function useElapsed(active: boolean, ms: number) {
    const [elapsed, setElapsed] = useState(false);
    useEffect(() => {
        if (!active) return;
        const timer = window.setTimeout(() => setElapsed(true), ms);
        return () => {
            window.clearTimeout(timer);
            setElapsed(false);
        };
    }, [active, ms]);
    return elapsed;
}

/** How long the page fades to ivory before the home page shows (the home page then fades in as long). */
export const inviteLeaveFadeMs = 1100;

const petalCount = { mobile: 6, desktop: 10 };

/**
 * The stage a personal invite link opens on. While the guest signs in it shows the monogram in a slowly
 * drawn ring; once the invitation is ready the ring becomes the wax seal, in the same spot and at the same
 * size, as the envelope fades in around it. Tapping the seal plays the opening: the folded note card rises out,
 * the envelope glides away and the card unfolds. The first opening on a device always plays through, so a
 * stray tap can't skip it; once it has, later opens show a Skip button from the moment the invitation is ready.
 * Reduced motion shows a still ring, fades to the envelope and opens straight to the card.
 */
export function InviteOpening({ invitation, loadError = null, preview = false, onRsvp, onViewSite }: InviteOpeningProps) {
    const [reducedMotion] = useState(prefersReducedMotion);
    // "waiting" until the invitation arrives; mounted with one, the stage starts sealed.
    const [stage, setPhase] = useState<"waiting" | "settling" | "sealed" | "opening" | "open">(invitation ? "sealed" : "waiting");
    if (invitation && stage === "waiting") setPhase("settling");
    const phase: Phase = stage === "waiting" ? (loadError ? "error" : "loading") : stage;
    const alertRef = useRef<HTMLParagraphElement | null>(null);
    const slow = useElapsed(phase === "loading", inviteSlowMs);
    // Once the ring has shown it stays, so trying again after a failure does not hide it for another moment.
    const delayOver = useElapsed(phase === "loading", inviteLoaderDelayMs);
    const [waited, setWaited] = useState(false);
    if (!waited && (delayOver || phase === "error")) setWaited(true);
    // "sequence" when the opening ran; "fade" when motion is reduced.
    const [arrival, setArrival] = useState<"sequence" | "fade">("sequence");
    const [petals, setPetals] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [muted, setMuted] = useState(() => (preview ? true : readInviteSoundMuted()));
    const [previewNotice, setPreviewNotice] = useState(false);
    const mutedRef = useRef(muted);
    const timersRef = useRef<number[]>([]);
    const playerRef = useRef<InviteSoundPlayer | null>(null);
    // The seal sounds on the press, so it lands with the finger rather than on release.
    const sealSoundedRef = useRef(false);
    const headingRef = useRef<HTMLHeadingElement | null>(null);

    const clearTimers = useCallback(() => {
        timersRef.current.forEach((timer) => window.clearTimeout(timer));
        timersRef.current = [];
    }, []);

    useEffect(() => clearTimers, [clearTimers]);

    // Whether this device has already watched this group's opening in full (read once per group).
    const groupKey = invitation?.groupKey;
    const seenBefore = useMemo(() => (preview ? false : groupKey ? readInviteSeen(groupKey) : false), [groupKey, preview]);

    // Load the clips while the guest looks at the envelope, so each cue sounds on time.
    useEffect(() => {
        if (reducedMotion) return;
        const player = createInviteSoundPlayer();
        playerRef.current = player;
        return () => {
            player.close();
            playerRef.current = null;
        };
    }, [reducedMotion]);

    useEffect(() => {
        if (phase === "open") headingRef.current?.focus({ preventScroll: true });
    }, [phase]);

    // Remember a full opening (not a reduced-motion fade, not a skip, not an admin preview).
    useEffect(() => {
        if (!preview && phase === "open" && arrival === "sequence" && !reducedMotion && groupKey) markInviteSeen(groupKey);
    }, [preview, phase, arrival, reducedMotion, groupKey]);

    // The seal wakes once the envelope has settled. A timer, not `animationend`, so it can't be missed.
    useEffect(() => {
        if (phase !== "settling") return;
        const timer = window.setTimeout(() => setPhase("sealed"), reducedMotion ? reducedSettleMs : inviteSettleMs);
        return () => window.clearTimeout(timer);
    }, [phase, reducedMotion]);

    useEffect(() => {
        if (phase === "error") alertRef.current?.focus();
    }, [phase, loadError?.message]);

    const sound = useCallback(
        (name: InviteSound) => {
            if (!mutedRef.current && !reducedMotion) playerRef.current?.play(name);
        },
        [reducedMotion],
    );

    const at = (ms: number, step: () => void) => {
        timersRef.current.push(window.setTimeout(step, ms));
    };

    /** The press on the seal: wake the audio and snap at once; the click that follows opens it. */
    const pressSeal = (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0 || phase !== "sealed" || reducedMotion) return;
        playerRef.current?.prime();
        sound("seal");
        sealSoundedRef.current = true;
    };

    const openSeal = () => {
        if (reducedMotion) {
            setArrival("fade");
            setPhase("open");
            return;
        }
        setPhase("opening");
        // iOS may only let audio start on the release, so wake it again here.
        playerRef.current?.prime();
        if (!sealSoundedRef.current) sound("seal");
        at(openingTimeline.rise, () => sound("slide"));
        at(openingTimeline.unfold, () => {
            setPetals(true);
            sound("lift");
        });
        at(openingTimeline.done, () => setPhase("open"));
    };

    const toggleMuted = () => {
        const next = !muted;
        mutedRef.current = next;
        setMuted(next);
        if (!preview) writeInviteSoundMuted(next);
    };

    /** Jump to the open card: stop pending steps and sounds, then let the heading take focus. */
    const skip = () => {
        clearTimers();
        playerRef.current?.close();
        playerRef.current = null;
        setPetals(false);
        setArrival("fade");
        setPhase("open");
    };

    /** Fade to ivory, then continue with the page scrolled back to the top. */
    const leave = (next: () => void) => {
        const go = () => {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            next();
        };
        if (reducedMotion) {
            go();
            return;
        }
        setLeaving(true);
        at(inviteLeaveFadeMs, go);
    };

    const Stage = preview ? "div" : "main";

    return (
        <Stage
            className={`invite-stage relative grid ${preview ? "min-h-full" : "min-h-dvh"} place-items-center px-4 py-24`}
            data-phase={phase}
            data-arrival={arrival}
            data-reduced={reducedMotion ? "" : undefined}
            data-waited={waited ? "" : undefined}
        >
            {!reducedMotion && seenBefore && phase !== "open" && phase !== "loading" && phase !== "error" && (
                <button
                    type="button"
                    className="absolute right-16 top-4 z-40 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border border-olive/50 bg-ivory/80 px-4 text-label uppercase tracking-[0.14em] text-olive transition-colors duration-300 hover:bg-linen"
                    onClick={skip}
                >
                    Skip
                    <SkipForward
                        aria-hidden="true"
                        className="size-4"
                    />
                </button>
            )}

            {!reducedMotion && (
                <button
                    type="button"
                    aria-label={muted ? "Turn sound on" : "Turn sound off"}
                    aria-pressed={muted}
                    className="absolute right-4 top-4 z-40 inline-flex size-11 cursor-pointer items-center justify-center rounded-xs border border-olive/50 bg-ivory/80 text-olive transition-colors duration-300 hover:bg-linen"
                    onClick={toggleMuted}
                >
                    {muted ? (
                        <VolumeX
                            aria-hidden="true"
                            className="size-4"
                        />
                    ) : (
                        <Volume2
                            aria-hidden="true"
                            className="size-4"
                        />
                    )}
                </button>
            )}

            <div className="invite-unit">
                <div className="invite-card">
                    {phase !== "open" && (
                        <div className="invite-envelope">
                            <div
                                className="invite-letter"
                                aria-hidden={phase === "sealed" ? undefined : true}
                            >
                                <div className="invite-env-part invite-env-back" />
                                <div className="invite-env-part invite-env-pocket">
                                    <div className="invite-env-pocket-paper" />
                                </div>
                                <div className="invite-env-part invite-env-flap">
                                    <div className="invite-env-flap-turn">
                                        <svg
                                            className="invite-env-flap-front"
                                            viewBox="0 0 540 212"
                                            preserveAspectRatio="none"
                                            aria-hidden="true"
                                        >
                                            <defs>
                                                <linearGradient
                                                    id="invite-flap-paper"
                                                    x1="0"
                                                    y1="0"
                                                    x2="0"
                                                    y2="1"
                                                >
                                                    <stop
                                                        offset="0"
                                                        stopColor="#fffcf3"
                                                    />
                                                    <stop
                                                        offset="1"
                                                        stopColor="#f3e9d8"
                                                    />
                                                </linearGradient>
                                            </defs>
                                            <path
                                                d="M0 0H540L270 212Z"
                                                fill="url(#invite-flap-paper)"
                                                stroke="var(--invite-line-strong)"
                                                strokeWidth="1.5"
                                                vectorEffect="non-scaling-stroke"
                                            />
                                            <path
                                                d="M20 3L270 194L520 3"
                                                fill="none"
                                                stroke="var(--invite-line-faint)"
                                                strokeWidth="1"
                                                vectorEffect="non-scaling-stroke"
                                            />
                                        </svg>
                                        <div className="invite-env-flap-liner" />
                                    </div>
                                </div>
                                <div className="invite-env-part invite-seal-slot">
                                    <button
                                        type="button"
                                        className="invite-seal"
                                        aria-label="Open your invitation"
                                        disabled={phase !== "sealed"}
                                        onPointerDown={pressSeal}
                                        onClick={openSeal}
                                    >
                                        <span className="invite-seal-ring" />
                                        <Monogram className="invite-seal-monogram size-12" />
                                    </button>
                                </div>
                            </div>
                            {(phase === "loading" || phase === "error" || phase === "settling") && (
                                <MonogramRing
                                    size="lg"
                                    className="invite-ring"
                                />
                            )}
                            <p
                                className="invite-kicker font-script text-5xl leading-tight text-olive-mid"
                                aria-hidden={phase === "sealed" ? undefined : true}
                            >
                                You&rsquo;re invited
                            </p>
                            <p
                                className="invite-hint font-display text-lg text-olive"
                                aria-hidden={phase === "sealed" ? undefined : true}
                            >
                                Tap the seal to open
                            </p>
                            {(phase === "loading" || phase === "settling") && (
                                <div
                                    role="status"
                                    className="invite-status"
                                >
                                    <p className="font-display text-xl text-olive min-[24rem]:text-2xl">Your invitation is on its way…</p>
                                    {slow && (
                                        <p className="invite-status-slow text-balance text-base leading-relaxed text-taupe">
                                            This is taking a little longer than usual.
                                        </p>
                                    )}
                                </div>
                            )}
                            {phase === "error" && loadError && (
                                <div className="invite-status invite-status-error grid gap-4">
                                    <p
                                        ref={alertRef}
                                        role="alert"
                                        tabIndex={-1}
                                        className="rounded-xs border border-plum/30 bg-bloom-blush px-4 py-3 text-base leading-relaxed text-plum outline-none"
                                    >
                                        {loadError.message}
                                    </p>
                                    <Button
                                        type="button"
                                        onClick={loadError.onRetry}
                                    >
                                        Try again
                                    </Button>
                                    {loadError.onPassword ? (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={loadError.onPassword}
                                        >
                                            Enter your password instead
                                        </Button>
                                    ) : null}
                                </div>
                            )}
                        </div>
                    )}

                    {invitation && (
                        <InviteCard
                            ref={headingRef}
                            addressee={invitation.addressee}
                            events={invitation.events}
                        />
                    )}
                </div>

                <div
                    className="invite-actions mt-6 grid w-full gap-3"
                    inert={phase !== "open"}
                >
                    <Button
                        type="button"
                        aria-disabled={preview || undefined}
                        className={preview ? "opacity-60" : undefined}
                        onClick={() => (preview ? setPreviewNotice(true) : leave(onRsvp))}
                    >
                        {invitation?.replied ? "View your RSVP" : "RSVP"}
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        aria-disabled={preview || undefined}
                        className={preview ? "opacity-60" : undefined}
                        onClick={() => (preview ? setPreviewNotice(true) : leave(onViewSite))}
                    >
                        View site
                    </Button>
                    {preview ? (
                        <p
                            role="status"
                            aria-live="polite"
                            className="min-h-6 text-center text-sm text-taupe"
                        >
                            {previewNotice ? "Preview mode — buttons don't navigate." : ""}
                        </p>
                    ) : null}
                </div>
            </div>

            {petals && (
                <BotanicalFallingLeaves
                    // In front of the card: they pass in a few seconds and never take a tap.
                    className="pointer-events-none absolute inset-0 z-30 h-full w-full"
                    count={petalCount}
                    once
                />
            )}

            {leaving && (
                <div
                    aria-hidden="true"
                    className="invite-leave fixed inset-0 z-50 bg-ivory"
                />
            )}
        </Stage>
    );
}
