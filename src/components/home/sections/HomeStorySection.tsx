import { siteConfig } from "../../../content/siteConfig";
import { useReadyContent } from "../../content/ContentContext";

export function HomeStorySection() {
    const { content } = useReadyContent();

    return (
        <section id="story">
            <img
                src={siteConfig.hero.image}
                alt={siteConfig.hero.imageAlt}
                className="hero-background-fade h-95 w-full object-cover object-[center_35%] md:h-135"
            />
            <div className="section-shell grid justify-items-center gap-10 py-16 text-center md:gap-12 md:py-20">
                <div className="reveal max-w-xl space-y-4 text-balance text-base leading-relaxed text-ink/80 md:text-body-lg">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">A little background</p>
                    <h2 className="font-script text-4xl leading-tight text-olive-mid md:text-section">{content.story.title}</h2>
                    {content.story.paragraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                    ))}
                </div>
                <img
                    className="reveal reveal-delay-1 aspect-[4/5] w-full max-w-lg object-cover"
                    src={siteConfig.story.image}
                    alt={siteConfig.story.imageAlt}
                    loading="lazy"
                />
            </div>
        </section>
    );
}
