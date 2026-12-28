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
                    ? "border-plum/30 bg-bloom-blush font-medium text-plum"
                    : "border-olive/40 bg-olive/5 text-olive"
            } ${className}`.trim()}
        >
            {children}
        </p>
    );
}
