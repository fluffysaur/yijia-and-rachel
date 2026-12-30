import flower1 from "../../assets/flower-1.webp";
import flower2 from "../../assets/flower-2.webp";
import flower3 from "../../assets/flower-3.webp";
import flower4 from "../../assets/flower-4.webp";
import flower5 from "../../assets/flower-5.webp";

const flowers = {
    1: { src: flower1, width: 283, height: 539 },
    2: { src: flower2, width: 276, height: 460 },
    3: { src: flower3, width: 247, height: 517 },
    4: { src: flower4, width: 262, height: 473 },
    5: { src: flower5, width: 260, height: 442 },
} as const;

export function FlowerDivider({ number }: { number: keyof typeof flowers }) {
    const flower = flowers[number];
    return (
        <div className="reveal mx-auto mb-6 flex max-w-xl items-center justify-center gap-6 px-4 md:mb-8 md:px-8">
            <span
                aria-hidden="true"
                className="h-px flex-1 bg-linear-to-r from-transparent to-olive/35"
            />
            <img
                src={flower.src}
                width={flower.width}
                height={flower.height}
                alt=""
                loading="lazy"
                className="h-28 w-auto shrink-0 md:h-36"
            />
            <span
                aria-hidden="true"
                className="h-px flex-1 bg-linear-to-l from-transparent to-olive/35"
            />
        </div>
    );
}
