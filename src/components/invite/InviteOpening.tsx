import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "../Button";
import { LetterWings } from "../WingedLetter";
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
import { flight, poseTransform } from "../../lib/letterFlight";
import { prefersReducedMotion } from "../../lib/reducedMotion";
import { InviteCard } from "./InviteCard";
import { Monogram } from "./Monogram";
import { useLetterFlight, type FlightStage } from "./useLetterFlight";
import "./inviteEnvelope.css";

/**
 * "loading" and "error" are the stage before the invitation arrives (the winged letter still flies or
 * rests); "landing" is the swoop into the sealed envelope. The seal can be pressed from "sealed" on.
 */
type Phase = "loading" | "error" | "landing" | "sealed" | "opening" | "open";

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
    onRsvp: () => void;
    onViewSite: () => void;
};

/** How long the loader waits before it adds the "scenic route" line. */
export const inviteSlowMs = 6000;

/** The swoop to the centre takes `flight.landMs`; with reduced motion the envelope just fades in. */
const reducedLandMs = 500;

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

/** How long the page fades to white before the home page shows (the home page then fades in as long). */
export const inviteLeaveFadeMs = 1100;

const petalCount = { mobile: 6, desktop: 10 };

/**
 * The stage a personal invite link opens on. While the guest signs in it shows a winged letter flying in
 * loops; once the invitation is ready the letter swoops to the centre and becomes the sealed envelope (the
 * same drawing, so nothing jumps). Tapping the seal plays the opening: the folded note card rises out,
 * the envelope glides away and the card unfolds. The first opening on a device always plays through, so a
 * stray tap can't skip it; once it has, later opens show a Skip button from the moment the invitation is ready.
 * Reduced motion shows a still letter, fades to the envelope and opens straight to the card.
 */
export function InviteOpening({ invitation, loadError = null, onRsvp, onViewSite }: InviteOpeningProps) {
    const [reducedMotion] = useState(prefersReducedMotion);
    // "waiting" until the invitation arrives; mounted with one, the stage starts sealed.
    const [stage, setPhase] = useState<"waiting" | "landing" | "sealed" | "opening" | "open">(invitation ? "sealed" : "waiting");
    if (invitation && stage === "waiting") setPhase("landing");
    const phase: Phase = stage === "waiting" ? (loadError ? "error" : "loading") : stage;
    // Where the letter starts, so the first frame already has it small and off to the side.
    const [cameFromLoader] = useState(() => !invitation);
    const flyerRef = useRef<HTMLDivElement | null>(null);
    const trailRef = useRef<HTMLDivElement | null>(null);
    const alertRef = useRef<HTMLParagraphElement | null>(null);
    const slow = useElapsed(phase === "loading", inviteSlowMs);
    // "sequence" when the opening ran; "fade" when motion is reduced.
    const [arrival, setArrival] = useState<"sequence" | "fade">("sequence");
    const [petals, setPetals] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [muted, setMuted] = useState(readInviteSoundMuted);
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
    const seenBefore = useMemo(() => (groupKey ? readInviteSeen(groupKey) : false), [groupKey]);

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

    // Remember a full opening (not a reduced-motion fade, not a skip).
    useEffect(() => {
        if (phase === "open" && arrival === "sequence" && !reducedMotion && groupKey) markInviteSeen(groupKey);
    }, [phase, arrival, reducedMotion, groupKey]);

    // The seal wakes once the letter has landed. A timer, not `animationend`, so it can't be missed.
    useEffect(() => {
        if (phase !== "landing") return;
        const timer = window.setTimeout(() => setPhase("sealed"), reducedMotion ? reducedLandMs : flight.landMs);
        return () => window.clearTimeout(timer);
    }, [phase, reducedMotion]);

    useEffect(() => {
        if (phase === "error") alertRef.current?.focus();
    }, [phase, loadError?.message]);

    const flightStage: FlightStage = reducedMotion
        ? "off"
        : phase === "loading"
          ? "loop"
          : phase === "landing"
            ? "land"
            : phase === "error"
              ? "rest"
              : "done";
    useLetterFlight(flightStage, flyerRef, trailRef);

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
        writeInviteSoundMuted(next);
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

    /** Fade to white, then continue with the page scrolled back to the top. */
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

    return (
        <main
            className="invite-stage relative grid min-h-dvh place-items-center px-4 py-24"
            data-phase={phase}
            data-arrival={arrival}
            data-reduced={reducedMotion ? "" : undefined}
            data-flew={cameFromLoader ? "" : undefined}
        >
            {!reducedMotion && seenBefore && phase !== "open" && phase !== "loading" && phase !== "error" && (
                <button
                    type="button"
                    className="absolute right-16 top-4 z-40 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xs border border-ivory/30 px-4 text-label uppercase tracking-[0.14em] text-ivory transition-colors duration-300 hover:bg-ivory/10"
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
                    className="absolute right-4 top-4 z-40 inline-flex size-11 cursor-pointer items-center justify-center rounded-xs border border-ivory/30 text-ivory transition-colors duration-300 hover:bg-ivory/10"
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
                                ref={trailRef}
                                className="invite-trail"
                                aria-hidden="true"
                            >
                                {Array.from({ length: flight.dots }, (_, index) => (
                                    <i
                                        key={index}
                                        className="invite-trail-dot"
                                    />
                                ))}
                            </div>
                            <div
                                ref={flyerRef}
                                className="invite-flyer"
                                aria-hidden={phase === "sealed" ? undefined : true}
                                style={cameFromLoader && !reducedMotion ? { transform: poseTransform(flight.start) } : undefined}
                            >
                                <LetterWings />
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
                                                        stopColor="#f6ecdc"
                                                    />
                                                    <stop
                                                        offset="1"
                                                        stopColor="#ead9c2"
                                                    />
                                                </linearGradient>
                                            </defs>
                                            <path
                                                d="M0 0H540L270 212Z"
                                                fill="url(#invite-flap-paper)"
                                                stroke="rgba(192,164,107,.9)"
                                                strokeWidth="1.5"
                                                vectorEffect="non-scaling-stroke"
                                            />
                                            <path
                                                d="M20 3L270 194L520 3"
                                                fill="none"
                                                stroke="rgba(192,164,107,.35)"
                                                strokeWidth="1"
                                                vectorEffect="non-scaling-stroke"
                                            />
                                        </svg>
                                        <div className="invite-env-flap-liner" />
                                    </div>
                                </div>
                                <div className="invite-env-part invite-seal-slot">
                                    <i className="invite-ripple" />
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
                            <p
                                className="invite-kicker font-script text-5xl leading-tight text-ivory"
                                aria-hidden={phase === "sealed" ? undefined : true}
                            >
                                You&rsquo;re invited
                            </p>
                            <p
                                className="invite-hint text-label uppercase tracking-[0.24em] text-bloom-coral"
                                aria-hidden={phase === "sealed" ? undefined : true}
                            >
                                Tap the seal to open
                            </p>
                            {(phase === "loading" || phase === "landing") && (
                                <div
                                    role="status"
                                    className="invite-status"
                                >
                                    <p className="font-display text-2xl italic text-ivory">Your invitation is on its way…</p>
                                    {slow && (
                                        <p className="invite-status-slow text-base leading-relaxed text-ivory/80">
                                            It’s taking the scenic route. Nearly there.
                                        </p>
                                    )}
                                </div>
                            )}
                            {phase === "error" && loadError && (
                                <div className="invite-status grid gap-4">
                                    <p
                                        ref={alertRef}
                                        role="alert"
                                        tabIndex={-1}
                                        className="font-display text-xl italic text-ivory outline-none"
                                    >
                                        {loadError.message}
                                    </p>
                                    <Button
                                        type="button"
                                        variant="light"
                                        onClick={loadError.onRetry}
                                    >
                                        Try again
                                    </Button>
                                    {loadError.onPassword ? (
                                        <Button
                                            type="button"
                                            variant="inverse"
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
                        variant="light"
                        onClick={() => leave(onRsvp)}
                    >
                        {invitation?.replied ? "View your RSVP" : "RSVP"}
                    </Button>
                    <Button
                        type="button"
                        variant="inverse"
                        onClick={() => leave(onViewSite)}
                    >
                        View site
                    </Button>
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
                    className="invite-leave fixed inset-0 z-50 bg-white"
                />
            )}
        </main>
    );
}
