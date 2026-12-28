import { useId } from "react";
import { clsx } from "clsx";
import "./wingedLetter.css";

function Wing({ side }: { side: "left" | "right" }) {
    const gradientId = useId();
    return (
        <span
            aria-hidden="true"
            className={clsx("winged-wing", side === "left" ? "winged-wing-left" : "winged-wing-right")}
        >
            <svg viewBox="0 0 80 60">
                <defs>
                    <linearGradient
                        id={gradientId}
                        x1="0"
                        y1="1"
                        x2="1"
                        y2="0"
                    >
                        <stop
                            offset="0"
                            style={{ stopColor: "var(--color-ivory)" }}
                        />
                        <stop
                            offset="1"
                            style={{ stopColor: "var(--color-bloom-blush)" }}
                        />
                    </linearGradient>
                </defs>
                <path
                    d="M0 46C6 18 30 2 77 2C72 10 66 14 59 15C64 17 66 17 69 17C63 27 55 29 48 29C52 31 54 31 57 31C50 41 41 42 34 41C37 43 39 43 41 44C30 53 10 55 0 46Z"
                    fill={`url(#${gradientId})`}
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeLinejoin="round"
                />
                <path
                    d="M10 40C20 24 36 16 59 15M14 43C24 33 34 29 48 29M18 46C24 42 28 41 34 41"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.8"
                    opacity="0.7"
                />
            </svg>
        </span>
    );
}

/**
 * The pair of paper wings that turn an envelope into the winged letter. Place it inside a box that is
 * `position: relative` and sets `--wing-w`, `--wing-top` and `--wing-in` (see wingedLetter.css).
 */
export function LetterWings() {
    return (
        <>
            <Wing side="left" />
            <Wing side="right" />
        </>
    );
}

type WingedLetterProps = {
    /** `sm` for a page-sized loader, `xs` to sit beside a line of text. */
    size?: "sm" | "xs";
    /** `loop` flies a slow figure of eight; `hover` bobs in place. */
    motion?: "loop" | "hover";
    className?: string;
};

/** A small winged letter on a light page. Decorative: pair it with a status line. */
export function WingedLetter({ size = "sm", motion = "loop", className }: WingedLetterProps) {
    return (
        <span
            aria-hidden="true"
            className={clsx("winged-letter", `winged-letter-${size}`, `winged-letter-${motion}`, className)}
        >
            <span className="winged-letter-sway">
                <span className="winged-letter-bob">
                    <LetterWings />
                    <svg
                        className="winged-letter-box"
                        viewBox="0 0 44 30"
                    >
                        <rect
                            x="0.5"
                            y="0.5"
                            width="43"
                            height="29"
                            fill="var(--color-ivory)"
                            stroke="var(--color-olive-mid)"
                        />
                        <path
                            d="M1 1L22 18L43 1"
                            fill="none"
                            stroke="var(--color-olive-mid)"
                        />
                        <circle
                            cx="22"
                            cy="18"
                            r="5"
                            fill="#ce7b55"
                        />
                    </svg>
                </span>
            </span>
        </span>
    );
}
