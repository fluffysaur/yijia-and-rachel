import { useEffect, useRef, type RefObject } from "react";
import { flight, landPose, loopPose, poseTransform, restPose, type Pose } from "../../lib/letterFlight";

export type FlightStage = "loop" | "land" | "rest" | "done" | "off";

type Dot = { x: number; y: number; born: number };

/**
 * Flies the letter on the invite stage: loops while loading, swoops to the centre when ready and settles
 * when something fails. The pose is kept between stages, so each one carries on from where the last
 * stopped. Only transform and opacity change, written straight to the elements (no re-renders).
 * `done` clears the transform for good; `off` leaves the letter alone, for reduced motion.
 */
export function useLetterFlight(
    stage: FlightStage,
    flyerRef: RefObject<HTMLElement | null>,
    trailRef: RefObject<HTMLElement | null>,
) {
    const poseRef = useRef<Pose>({ ...flight.start });
    const dotsRef = useRef<Dot[]>([]);
    const nextDotRef = useRef(0);

    useEffect(() => {
        const flyer = flyerRef.current;
        const trail = trailRef.current;
        if (stage === "off" || !flyer || !trail) return;
        if (stage === "done") {
            flyer.style.transform = "none";
            return;
        }

        const elements = Array.from(trail.children) as HTMLElement[];
        const from = { ...poseRef.current };
        const started = performance.now();
        let frame = 0;
        let last: Pose | null = null;

        const step = (now: number) => {
            const seconds = (now - started) / 1000;
            const pose = stage === "loop" ? loopPose(seconds, from) : stage === "land" ? landPose(seconds, from) : restPose(seconds, from);
            poseRef.current = pose;
            const finishedLanding = stage === "land" && seconds >= flight.landMs / 1000;
            // Back to no transform once landed, so the envelope is drawn crisp.
            flyer.style.transform = finishedLanding ? "none" : poseTransform(pose);

            if (stage === "loop" && (!last || Math.hypot(pose.x - last.x, pose.y - last.y) > flight.gap)) {
                last = pose;
                dotsRef.current[nextDotRef.current++ % elements.length] = { x: pose.x, y: pose.y, born: now };
            }

            const lifeMs = stage === "loop" ? flight.fadeMs : flight.settleMs;
            let alive = false;
            elements.forEach((element, index) => {
                const dot = dotsRef.current[index];
                if (!dot) return;
                const opacity = Math.max(0, 0.9 * (1 - (now - dot.born) / lifeMs));
                if (opacity > 0) alive = true;
                element.style.transform = `translate(${dot.x.toFixed(1)}px, ${dot.y.toFixed(1)}px)`;
                element.style.opacity = opacity.toFixed(2);
            });

            const settled = stage !== "loop" && seconds * 1000 > (stage === "land" ? flight.landMs : flight.restMs) && !alive;
            if (!settled) frame = requestAnimationFrame(step);
        };

        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [stage, flyerRef, trailRef]);
}
