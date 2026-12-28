import { siteConfig } from "../../../content/siteConfig";
import { useReadyContent } from "../../content/ContentContext";

export function HomeStorySection() {
    const { content } = useReadyContent();

    return (
        <section
            id="story"
            className="bg-blush"
        >
            <picture>
                <source
                    media="(min-width: 48rem)"
                    srcSet={siteConfig.hero.image}
                />
                <img
                    src={siteConfig.hero.mobileImage}
                    alt={siteConfig.hero.imageAlt}
                    className="hero-background-fade h-95 w-full object-cover object-[center_20%] md:h-135 md:object-[center_55%]"
                />
            </picture>
            <div className="section-shell grid gap-10 py-20 md:grid-cols-[1.2fr_0.8fr] md:items-center">
                <div className="reveal space-y-4 text-base leading-relaxed text-ink/80">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">A little background</p>
                    <h2 className="font-script text-4xl leading-tight md:text-6xl text-olive-mid">{content.story.title}</h2>
                    {content.story.paragraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                    ))}
                </div>
                <div className="reveal reveal-delay-1 border border-olive/15 bg-ivory p-2">
                    <img
                        className="w-full object-cover"
                        src={siteConfig.story.image}
                        alt={siteConfig.story.imageAlt}
                        loading="lazy"
                    />
                </div>
            </div>
        </section>
    );
}
