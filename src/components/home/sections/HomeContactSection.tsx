import { useReadyContent } from "../../content/ContentContext";
import { MonogramMark } from "../../MonogramMark";

export function HomeContactSection() {
    const { content } = useReadyContent();

    return (
        <section
            id="contact"
            className="bg-ivory py-20"
        >
            <div className="section-shell">
                <div className="reveal relative mx-auto max-w-2xl border border-olive/20 px-6 py-10 text-center wrap-anywhere before:pointer-events-none before:absolute before:inset-2 before:border before:border-olive/10 md:px-12">
                    <MonogramMark className="mx-auto mb-4 h-14 w-auto text-olive" />
                    <p className="text-label uppercase tracking-[0.12em] text-apricot">Need help?</p>
                    <h2 className="mt-2 font-script text-4xl leading-tight md:text-6xl text-olive-mid">{content.contact.title}</h2>
                    {content.contact.body ? (
                        <p className="mt-4 text-base leading-relaxed text-ink/80">{content.contact.body}</p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
