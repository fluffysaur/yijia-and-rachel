export function AdminInlineStatus({
    variant,
    children,
    className = "",
}: {
    variant: "success" | "error";
    children: React.ReactNode;
    className?: string;
}) {
    const isError = variant === "error";

    return (
        <p
            role={isError ? "alert" : "status"}
            className={`rounded-xs border px-3 py-2 text-base ${
                isError
                    ? "border-rose/30 bg-rose/10 font-medium text-rose-text"
                    : "border-sage/40 bg-sage/10 text-sage-text"
            } ${className}`.trim()}
        >
            {children}
        </p>
    );
}
