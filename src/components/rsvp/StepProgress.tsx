/** A thin bar per step, with the step in words. */
export function StepProgress({ step, total }: { step: number; total: number }) {
    return (
        <div>
            <div className="flex gap-1" aria-hidden="true">
                {Array.from({ length: total }, (_, index) => (
                    <span key={index} className={`h-0.5 flex-1 ${index < step ? "bg-olive" : "bg-taupe/20"}`} />
                ))}
            </div>
            <p className="mt-1 text-base text-taupe">
                Step {step} of {total}
            </p>
        </div>
    );
}
