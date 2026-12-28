import { clsx } from "clsx";
import { Monogram } from "./invite/Monogram";
import "./monogramRing.css";

type MonogramRingProps = {
    /** `lg` matches the wax seal, `md` suits a page, `sm` sits beside a line of text (ring only). */
    size?: "sm" | "md" | "lg";
    className?: string;
};

/** The loader: the couple's monogram while a fine line slowly draws a ring around it. Decorative: pair it with a status line. */
export function MonogramRing({ size = "md", className }: MonogramRingProps) {
    return (
        <span
            aria-hidden="true"
            className={clsx("monogram-ring", `monogram-ring-${size}`, className)}
        >
            <svg viewBox="0 0 80 80">
                <circle
                    className="monogram-ring-track"
                    cx="40"
                    cy="40"
                    r="39"
                />
                <circle
                    className="monogram-ring-draw"
                    cx="40"
                    cy="40"
                    r="39"
                    pathLength="100"
                />
            </svg>
            {size !== "sm" && <Monogram className="monogram-ring-initials bg-current" />}
        </span>
    );
}
