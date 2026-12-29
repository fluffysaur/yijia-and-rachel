import { siteConfig } from "../../../content/siteConfig";
import { FlowerDivider } from "../FlowerDivider";
import { useReadyContent } from "../../content/ContentContext";

const numerals = ["I", "II", "III", "IV", "V"];

export function HomeQaSection() {
    const { content } = useReadyContent();
    if (content.qa.length === 0) return null;

    return (
        <section
            id="qa"
            className="py-16 text-center md:py-20"
        >
            <FlowerDivider number={4} />
            <div className="section-shell">
                <img
                    src={siteConfig.qa.image}
                    alt={siteConfig.qa.imageAlt}
                    loading="lazy"
                    className="reveal mx-auto aspect-[4/5] w-full max-w-md object-cover"
                />
                <div className="reveal mt-10 mb-10 text-center md:mb-14">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">In conversation</p>
                    <h2 className="mt-2 font-script text-4xl leading-tight text-olive-mid md:text-section">Q&A</h2>
                </div>

                <div className="reveal reveal-delay-1 grid gap-12 text-center md:grid-cols-3">
                    {content.qa.map((item, index) => (
                        <article key={`${index}-${item.question}`}>
                            <span className="text-label tracking-[0.12em] text-apricot">{numerals[index] ?? index + 1}</span>
                            <h3 className="mt-3 text-balance text-2xl text-olive">“{item.question}”</h3>
                            <p className="mt-3 text-balance text-base leading-relaxed text-ink/80">{item.answer}</p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
