import { clsx } from "clsx";
import monogramUrl from "../../assets/monogram.svg";

const maskStyle = {
    maskImage: `url("${monogramUrl}")`,
    WebkitMaskImage: `url("${monogramUrl}")`,
    maskSize: "contain",
    WebkitMaskSize: "contain",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
};

/** The couple's Y&R monogram, painted in the current background colour through the traced SVG as a mask. */
export function Monogram({ className }: { className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={clsx("block", className)}
            style={maskStyle}
        />
    );
}
