import couple from "../../../assets/art-couple.webp";
import { Button, LinkButton } from "../../Button";
import { siteConfig } from "../../../content/siteConfig";
import { useReadyContent } from "../../content/ContentContext";
import { BotanicalFallingLeaves } from "../../effects/BotanicalFallingLeaves";

export function HomeHeroSection({ onOpenRsvp }: { onOpenRsvp: () => void }) {
    const { content } = useReadyContent();

    return (
        <section className="relative flex items-center overflow-hidden px-4 pb-16 pt-16 md:px-8 md:pb-24 md:pt-20">
            {/* Ambient falling petals confined strictly to hero, behind the text and drawing. */}
            <BotanicalFallingLeaves className="pointer-events-none absolute inset-0 h-full w-full" />
            {/* Fades in on load, not on scroll: the scroll reveal would leave the buttons hidden near the bottom of a laptop screen. */}
            <div className="relative mx-auto w-full max-w-4xl text-center text-olive">
                <p className="auth-rise-in font-script text-4xl leading-tight text-olive-mid md:text-6xl">You’re invited</p>
                <img
                    src={couple}
                    alt=""
                    width={865}
                    height={628}
                    className="auth-rise-in mx-auto mt-2 h-auto max-h-52 w-auto max-w-full object-contain mix-blend-multiply md:mt-3 md:max-h-72"
                />
                <p className="auth-rise-in auth-delay-1 mt-3 text-label uppercase tracking-[0.12em] md:mt-4">
                    {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                </p>
                <h1 className="auth-rise-in auth-delay-1 -mx-2 mt-1 font-script text-4xl leading-tight wrap-break-word text-olive-mid min-[360px]:text-5xl md:text-9xl">
                    {content.hero.headline}
                </h1>
                <div className="auth-rise-in auth-delay-2 relative mx-auto mt-6 flex max-w-80 flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
                    <Button className="sm:min-w-48" onClick={onOpenRsvp}>
                        RSVP now
                    </Button>
                    <LinkButton
                        href="#events"
                        variant="secondary"
                        className="sm:min-w-48"
                    >
                        View details
                    </LinkButton>
                </div>
            </div>
        </section>
    );
}
