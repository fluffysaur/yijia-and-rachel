import type { AdminSummary } from "../../../types/rsvp";

export function AdminMealCounts({ summary }: { summary: AdminSummary }) {
    return (
        <section
            id="meals"
            className="relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs scroll-mt-24 before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8"
        >
            <h2 className="font-display text-2xl text-ink">Dinner Meal Counts</h2>
            <dl className="mt-6 grid divide-y divide-taupe/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {Object.entries(summary.mealCounts).map(([meal, count]) => (
                    <div key={meal} className="py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
                        <dt className="text-xs font-medium uppercase tracking-[0.16em] text-taupe">{meal}</dt>
                        <dd className="mt-2 font-display text-4xl leading-none text-ink lining-nums tabular-nums">{count}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
