import { useReadyContent } from "../../content/ContentContext";

export function HomeContactSection() {
    const { content } = useReadyContent();

    return (
        <section
            id="contact"
            className="bg-white py-20"
        >
            <div className="section-shell reveal max-w-3xl text-center">
                <p className="text-label uppercase tracking-[0.24em] text-rose-text font-medium">Need help?</p>
                <h2 className="mt-2 font-display text-5xl md:text-6xl text-ink">{content.contact.title}</h2>
                <p className="mt-4 text-ink/80 leading-relaxed text-base">{content.contact.body}</p>
            </div>
        </section>
    );
}
