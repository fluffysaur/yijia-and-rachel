import { clsx } from "clsx";
import monogramRaw from "../assets/monogram.svg?raw";

const monogramPathMatch = monogramRaw.match(/\bd="([^"]+)"/);
const monogramPath = monogramPathMatch ? monogramPathMatch[1] : "";

type MonogramMarkProps = {
    className?: string;
    strokeWidth?: number;
};

/** Inline SVG rendering of the couple's Y&R monogram, supporting stroke thickening at small sizes. */
export function MonogramMark({ className, strokeWidth = 0 }: MonogramMarkProps) {
    return (
        <svg
            data-monogram=""
            viewBox="309 349 610 565"
            fill="currentColor"
            stroke={strokeWidth > 0 ? "currentColor" : "none"}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
            aria-hidden="true"
            className={clsx("shrink-0", className)}
        >
            <path fillRule="evenodd" d={monogramPath} />
        </svg>
    );
}
