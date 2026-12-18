/**
 * How the winged letter flies on the invite stage. Poses are offsets from where the envelope rests:
 * x and y in px, rotation in degrees and scale (1 is the full-size envelope).
 */
export type Pose = { x: number; y: number; r: number; s: number };

export const flight = {
    /** Half-width and half-height of the figure of eight, and how far above the resting spot it flies. */
    ax: 54,
    ay: 48,
    y0: -64,
    /** The small letter's scale. */
    scale: 0.3,
    /** Where the letter first appears: off to the left, a little below the loop. */
    start: { x: -260, y: 60, r: 0, s: 0.3 } satisfies Pose,
    /** The error pose: resting a little below the loop, above the message. */
    rest: { x: 0, y: 72, r: 0, s: 0.3 } satisfies Pose,
    enterMs: 1100,
    landMs: 1000,
    restMs: 600,
    /** Trail: one dot for every `gap` px flown, fading over `fadeMs` (`settleMs` once the letter has stopped). */
    dots: 40,
    gap: 9,
    fadeMs: 2400,
    settleMs: 700,
} as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.25 * Math.pow(t - 1, 3) + 1.25 * Math.pow(t - 1, 2);
const mix = (from: number, to: number, k: number) => from + (to - from) * k;

/**
 * Flying loops: eases out of `from` onto the figure of eight, leaning into the direction of travel.
 * The lean comes from the horizontal speed worked out from the path itself (not from frame to frame),
 * as in the mockup (about a tenth of a degree per px/s), so it is the same at any frame rate.
 */
export function loopPose(seconds: number, from: Pose): Pose {
    const enter = flight.enterMs / 1000;
    const e = clamp(seconds / enter, 0, 1);
    const k = easeOutCubic(e);
    const dk = e < 1 ? (3 * Math.pow(1 - e, 2)) / enter : 0;
    const a = seconds * 1.25 - 0.6;
    const loopX = flight.ax * Math.sin(a);
    const loopY = flight.y0 + flight.ay * Math.sin(2 * a);
    const speedX = dk * (loopX - from.x) + k * flight.ax * 1.25 * Math.cos(a);
    const bank = clamp(speedX * 0.1, -16, 16);
    return {
        x: mix(from.x, loopX, k),
        y: mix(from.y, loopY, k),
        r: mix(from.r, bank, k),
        s: mix(from.s, flight.scale, k),
    };
}

/** The swoop to the centre, growing into the full-size envelope with a small overshoot. */
export function landPose(seconds: number, from: Pose): Pose {
    const t = clamp(seconds / (flight.landMs / 1000), 0, 1);
    const k = easeInOutCubic(t);
    return {
        x: mix(from.x, 0, k),
        y: mix(from.y, 0, k) - 36 * Math.sin(Math.PI * k) * (1 - k),
        r: mix(from.r, 0, k),
        s: mix(from.s, 1, easeOutBack(k)),
    };
}

/** Settling to the resting spot, small, for the error state. */
export function restPose(seconds: number, from: Pose): Pose {
    const k = easeInOutCubic(clamp(seconds / (flight.restMs / 1000), 0, 1));
    return {
        x: mix(from.x, flight.rest.x, k),
        y: mix(from.y, flight.rest.y, k),
        r: mix(from.r, 0, k),
        s: mix(from.s, flight.rest.s, k),
    };
}

export function poseTransform({ x, y, r, s }: Pose): string {
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${s.toFixed(3)})`;
}
