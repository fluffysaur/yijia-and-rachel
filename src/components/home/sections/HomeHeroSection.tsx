import tablescape from "../../../assets/art-tablescape.webp";
import { Button, LinkButton } from "../../Button";
import { siteConfig } from "../../../content/siteConfig";
import { useReadyContent } from "../../content/ContentContext";
import { BotanicalFallingLeaves } from "../../effects/BotanicalFallingLeaves";

export function HomeHeroSection({ onOpenRsvp }: { onOpenRsvp: () => void }) {
    const { content } = useReadyContent();

    return (
        <section className="relative flex items-center overflow-hidden bg-ivory px-4 pb-10 pt-20 md:min-h-svh md:pb-6">
            {/* Ambient falling petals confined strictly to hero, behind the card's text. */}
            <BotanicalFallingLeaves className="pointer-events-none absolute inset-0 h-full w-full" />
            {/* Fades in on load, not on scroll: the scroll reveal would leave the buttons hidden near the bottom of a laptop screen. */}
            <div className="relative mx-auto w-full max-w-3xl border border-olive/20 px-4 py-8 text-center text-olive before:pointer-events-none before:absolute before:inset-2 before:border before:border-olive/10 md:px-12">
                <p className="auth-rise-in font-script text-4xl leading-tight text-olive-mid md:text-6xl">You’re invited</p>
                <img
                    src={tablescape}
                    alt=""
                    width={836}
                    height={518}
                    className="auth-rise-in mx-auto mt-4 h-auto w-full max-w-80 mix-blend-multiply"
                />
                <p className="auth-rise-in auth-delay-1 mt-4 text-label uppercase tracking-[0.12em]">
                    {siteConfig.couple.weekdayLabel}, {siteConfig.couple.dateLabel}
                </p>
                <h1 className="auth-rise-in auth-delay-1 -mx-2 mt-2 font-script text-4xl min-[360px]:text-5xl leading-tight wrap-break-word text-olive-mid md:text-8xl">
                    {content.hero.headline}
                </h1>
                <p className="auth-rise-in auth-delay-2 mt-2 text-body-lg">
                    <span className="block">{content.ceremony.venueName}</span>
                    <span className="block">{siteConfig.couple.locationLabel}</span>
                </p>
                <div className="auth-rise-in auth-delay-3 relative mx-auto mt-6 flex max-w-80 flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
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
