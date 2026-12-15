import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "../Button";
import { BotanicalFallingLeaves } from "../effects/BotanicalFallingLeaves";
import { openingTimeline, type Invitation } from "../../lib/inviteOpening";
import {
    createInviteSoundPlayer,
    readInviteSoundMuted,
    writeInviteSoundMuted,
    type InviteSound,
    type InviteSoundPlayer,
} from "../../lib/inviteSounds";
import { prefersReducedMotion } from "../../lib/reducedMotion";
import { InviteCard } from "./InviteCard";
import { Monogram } from "./Monogram";
import "./inviteEnvelope.css";

type Phase = "sealed" | "opening" | "open";

type InviteOpeningProps = Invitation & {
    onRsvp: () => void;
    onViewSite: () => void;
};

/** How long the page fades to white before the home page shows (the home page then fades in as long). */
export const inviteLeaveFadeMs = 1100;

const petalCount = { mobile: 6, desktop: 10 };

/**
 * The sealed envelope a personal invite link opens on. Tapping the seal plays the opening: the folded
 * note card rises out, the envelope glides away and the card unfolds. It always plays through, so a
 * stray tap can't skip it. Reduced motion opens straight to the card with a crossfade.
 */
export function InviteOpening({ addressee, events, replied, onRsvp, onViewSite }: InviteOpeningProps) {
    const [reducedMotion] = useState(prefersReducedMotion);
    const [phase, setPhase] = useState<Phase>("sealed");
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
        >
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
                        <div
                            className="invite-envelope"
                            aria-hidden={phase === "opening" ? true : undefined}
                        >
                            <p className="invite-kicker font-script text-5xl leading-tight text-ivory">You&rsquo;re invited</p>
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
                            <p className="invite-hint text-label uppercase tracking-[0.24em] text-gold">Tap the seal to open</p>
                        </div>
                    )}

                    <InviteCard
                        ref={headingRef}
                        addressee={addressee}
                        events={events}
                    />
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
                        {replied ? "View your RSVP" : "RSVP"}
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
