import bouquet from "../../../assets/art-bouquet.webp";
import { Button } from "../../Button";

export function HomeRsvpCtaSection({ onOpenRsvp }: { onOpenRsvp: () => void }) {
    return (
        <section className="bg-blush py-20">
            <div className="section-shell text-center">
                <img
                    src={bouquet}
                    alt=""
                    width={677}
                    height={943}
                    loading="lazy"
                    className="reveal mx-auto h-48 w-auto mix-blend-multiply"
                />
                <p className="reveal mt-4 text-label uppercase tracking-[0.12em] text-apricot">Kindly Reply</p>
                <h2 className="reveal mt-2 font-script text-4xl leading-tight text-olive-mid md:text-6xl">Will you join us?</h2>
                <p className="reveal mt-4 text-base leading-relaxed text-ink/80">
                    Let us know who can make it, and share any meal preferences.
                </p>
                <Button
                    className="reveal mt-6 min-w-48"
                    onClick={onOpenRsvp}
                >
                    Open RSVP
                </Button>
            </div>
        </section>
    );
}
