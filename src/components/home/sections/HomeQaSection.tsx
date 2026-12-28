import { useReadyContent } from "../../content/ContentContext";

const numerals = ["I", "II", "III", "IV", "V"];

export function HomeQaSection() {
    const { content } = useReadyContent();
    if (content.qa.length === 0) return null;

    return (
        <section
            id="qa"
            className="bg-lilac py-20"
        >
            <div className="section-shell">
                <div className="reveal mb-10 text-center">
                    <p className="text-label uppercase tracking-[0.12em] text-plum">In conversation</p>
                    <h2 className="mt-2 font-script text-4xl leading-tight md:text-6xl text-olive-mid">Q&A</h2>
                </div>

                <div className="reveal reveal-delay-1 grid gap-x-10 md:grid-cols-3">
                    {content.qa.map((item, index) => (
                        <article
                            key={`${index}-${item.question}`}
                            className="border-t border-olive/20 py-8"
                        >
                            <span className="text-label tracking-[0.12em] text-apricot">{numerals[index] ?? index + 1}</span>
                            <h3 className="mt-4 text-2xl text-olive">“{item.question}”</h3>
                            <p className="mt-4 text-base leading-relaxed text-ink/80">{item.answer}</p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
