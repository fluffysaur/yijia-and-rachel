import { siteConfig } from "../../../content/siteConfig";
import { Button } from "../../Button";
import { useReadyContent } from "../../content/ContentContext";
import { FlowerDivider } from "../FlowerDivider";

export function HomeRsvpCtaSection({ onOpenRsvp }: { onOpenRsvp: () => void }) {
    const { content } = useReadyContent();

    return (
        <section className="py-16 text-center md:py-20">
            <FlowerDivider number={5} />
            <div className="section-shell">
                <img
                    src={siteConfig.rsvp.image}
                    alt={siteConfig.rsvp.imageAlt}
                    loading="lazy"
                    className="reveal mx-auto aspect-[4/5] w-full max-w-md object-cover"
                />
                <p className="reveal mt-10 text-label uppercase tracking-[0.12em] text-apricot">Kindly Reply</p>
                <h2 className="reveal mt-2 font-script text-4xl leading-tight text-olive-mid md:text-section">Will you join us?</h2>
                <p className="reveal mx-auto mt-4 max-w-xl text-balance text-base leading-relaxed text-ink/80 md:text-body-lg">
                    Let us know who can make it, and share any meal preferences.
                </p>
                <Button
                    className="reveal mt-6 min-w-48"
                    onClick={onOpenRsvp}
                >
                    Open RSVP
                </Button>
                {content.contact.body ? (
                    <div
                        id="contact"
                        className="reveal mx-auto mt-14 max-w-xl wrap-anywhere"
                    >
                        <p className="text-label uppercase tracking-[0.12em] text-apricot">Need help?</p>
                        <p className="mt-2 text-balance text-base leading-relaxed text-ink/80">{content.contact.body}</p>
                    </div>
                ) : null}
            </div>
        </section>
    );
}
