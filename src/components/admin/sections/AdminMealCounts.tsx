import type { AdminSummary } from "../../../types/rsvp";

const cardClass =
    "relative rounded-xs border border-taupe/15 bg-white/95 p-6 shadow-xs before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10 sm:p-8";
const eyebrowClass = "text-xs font-medium uppercase tracking-[0.16em] text-taupe whitespace-nowrap";

// One tint per meal, in the order of `dinnerMealOptions`; the swatch and the bar segment share it.
const mealColours = ["bg-ink/80", "bg-olive-mid", "bg-bloom-coral"];

/** Dinner meals as one bar split by meal, with a legend row per meal. */
export function AdminMealCounts({ summary, className = "" }: { summary: AdminSummary; className?: string }) {
    const meals = Object.entries(summary.mealCounts);
    const total = meals.reduce((sum, [, count]) => sum + count, 0);

    return (
        <article id="meals" className={`${cardClass} scroll-mt-24 ${className}`}>
            <h2 className="font-display text-2xl text-ink">Dinner meals</h2>
            <p className={`mt-6 ${eyebrowClass}`}>Meals chosen</p>
            <p className="mt-2 font-display text-6xl leading-none text-ink lining-nums tabular-nums">{total}</p>
            <div
                className="mt-6 flex h-2 gap-0.5 bg-taupe/15"
                role="img"
                aria-label={`Meal breakdown: ${meals.map(([meal, count]) => `${meal} ${count}`).join(", ")}`}
            >
                {meals.map(([meal, count], index) =>
                    count > 0 ? (
                        <div
                            key={meal}
                            className={mealColours[index % mealColours.length]}
                            style={{ flexGrow: count, flexBasis: 0 }}
                        />
                    ) : null,
                )}
            </div>
            <dl className="mt-6 divide-y divide-taupe/15">
                {meals.map(([meal, count], index) => (
                    <div key={meal} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                        <span
                            aria-hidden="true"
                            className={`size-3 shrink-0 ${mealColours[index % mealColours.length]}`}
                        />
                        <dt className="flex-1 text-base text-ink/80">{meal}</dt>
                        <dd className="font-display text-2xl leading-none text-ink lining-nums tabular-nums">{count}</dd>
                    </div>
                ))}
            </dl>
        </article>
    );
}
