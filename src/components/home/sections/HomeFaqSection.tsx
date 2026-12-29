import { Plus } from "lucide-react";
import { FlowerDivider } from "../FlowerDivider";
import { useReadyContent } from "../../content/ContentContext";

export function HomeFaqSection({
    openFaqItems,
    onToggleFaq,
}: {
    openFaqItems: Set<string>;
    onToggleFaq: (question: string) => void;
}) {
    const { content } = useReadyContent();
    if (content.faq.length === 0) return null;

    return (
        <section
            id="faq"
            className="py-16 md:py-20"
        >
            <FlowerDivider number={2} />
            <div className="section-shell">
                <div className="reveal mb-10 text-center md:mb-16">
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">FAQ</p>
                    <h2 className="mt-2 font-script text-4xl leading-tight text-olive-mid md:text-section">Good to know</h2>
                </div>
                <div className="reveal reveal-delay-1 mx-auto max-w-3xl divide-y divide-olive/20 border-y border-olive/20 text-left">
                    {content.faq.map((item, index) => {
                        const isOpen = openFaqItems.has(item.question);

                        return (
                            <div
                                key={`${index}-${item.question}`}
                                className="py-5"
                            >
                                <button
                                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 text-left text-xl text-olive transition-colors hover:text-apricot"
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() => onToggleFaq(item.question)}
                                >
                                    <span>{item.question}</span>
                                    <Plus
                                        className={`shrink-0 text-apricot transition duration-300 motion-reduce:transition-none ${isOpen ? "rotate-45" : ""}`}
                                        size={20}
                                        aria-hidden="true"
                                    />
                                </button>
                                <div
                                    className={`grid transition-[grid-template-rows] duration-500 ease-out ${
                                        isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                                    }`}
                                >
                                    <div className="overflow-hidden">
                                        <p className="pt-3 text-base leading-relaxed text-ink/80">{item.answer}</p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
