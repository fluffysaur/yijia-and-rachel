import { describe, expect, it } from "vitest";
import { flight, landPose, loopPose, poseTransform, restPose } from "./letterFlight";

describe("letterFlight", () => {
    it("starts the loop where the letter came from and settles onto the figure of eight", () => {
        expect(loopPose(0, flight.start)).toMatchObject({ x: flight.start.x, y: flight.start.y });
        const later = loopPose(20, flight.start);
        expect(Math.abs(later.x)).toBeLessThanOrEqual(flight.ax);
        expect(later.y).toBeGreaterThanOrEqual(flight.y0 - flight.ay);
        expect(later.y).toBeLessThanOrEqual(flight.y0 + flight.ay);
        expect(later.s).toBeCloseTo(flight.scale);
    });

    it("lands on the resting envelope at full size, from wherever the loop was", () => {
        const from = { x: 40, y: -90, r: 9, s: flight.scale };
        expect(landPose(0, from)).toMatchObject(from);
        expect(landPose(flight.landMs / 1000, from)).toEqual({ x: 0, y: 0, r: 0, s: 1 });
        expect(landPose(5, from)).toEqual({ x: 0, y: 0, r: 0, s: 1 });
    });

    it("settles to the error pose and keeps the small scale", () => {
        const from = { x: -30, y: 10, r: 5, s: flight.scale };
        expect(restPose(flight.restMs / 1000, from)).toEqual({ ...flight.rest, r: 0 });
    });

    it("writes the pose as a transform", () => {
        expect(poseTransform({ x: 1.26, y: -2, r: 3, s: 0.3 })).toBe("translate(1.3px, -2.0px) rotate(3.0deg) scale(0.300)");
    });

    it("leans into the direction of travel, within the limit and without steps", () => {
        const frames = Array.from({ length: 60 * 12 }, (_, i) => 3 + i / 60);
        const poses = frames.map((t) => loopPose(t, flight.start));
        let right = 0;
        let left = 0;
        poses.forEach((pose, i) => {
            expect(Math.abs(pose.r)).toBeLessThanOrEqual(16);
            if (i === 0) return;
            const dx = pose.x - poses[i - 1].x;
            if (dx > 0.3) {
                right++;
                expect(pose.r).toBeGreaterThan(0);
            } else if (dx < -0.3) {
                left++;
                expect(pose.r).toBeLessThan(0);
            }
            expect(Math.abs(pose.r - poses[i - 1].r)).toBeLessThan(1);
        });
        expect(right).toBeGreaterThan(50);
        expect(left).toBeGreaterThan(50);
    });

    it("does not snap on entry or when starting again from the rest pose", () => {
        for (const from of [flight.start, flight.rest]) {
            let last = loopPose(0, from);
            expect(last.r).toBeCloseTo(from.r);
            for (let i = 1; i <= 60 * 3; i++) {
                const pose = loopPose(i / 60, from);
                expect(Math.abs(pose.r - last.r)).toBeLessThan(2);
                last = pose;
            }
        }
    });
});
