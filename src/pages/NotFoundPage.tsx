import chapel from "../assets/art-chapel.webp";
import { Layout } from "../components/Layout";
import { LinkButton } from "../components/Button";

export function NotFoundPage() {
  return (
    <Layout>
      <main className="section-shell flex min-h-[60vh] flex-col items-center justify-center pt-36 pb-20">
        <div className="relative flex w-full max-w-xl flex-col items-center border border-olive/20 px-6 py-8 text-center before:pointer-events-none before:absolute before:inset-2 before:border before:border-olive/10">
          <p className="text-label tracking-[0.12em] text-apricot">404</p>
          <h1 className="mt-2 font-script text-4xl leading-tight text-olive-mid md:text-6xl">Not this door</h1>
          {/* No transform, fade or z-index around the drawing: multiply would show its white box. */}
          <img src={chapel} alt="" width={473} height={593} className="mt-4 h-52 w-auto mix-blend-multiply md:h-64" />
          <p className="mt-4 text-base leading-relaxed text-ink/80">This page does not exist. Return to the wedding site.</p>
          <LinkButton to="/" className="mt-6">
            Go home
          </LinkButton>
        </div>
      </main>
    </Layout>
  );
}
