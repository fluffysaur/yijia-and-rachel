import type { ButtonHTMLAttributes, AnchorHTMLAttributes, ReactNode, Ref } from "react";
import { Link } from "react-router";
import { clsx } from "clsx";

const variants = {
  primary: "border border-olive bg-olive text-ivory shadow-xs hover:bg-olive-mid hover:border-olive-mid transition-all duration-300 btn-shimmer",
  secondary: "border border-olive/50 bg-ivory/90 text-olive hover:border-olive hover:bg-linen transition-all duration-300",
  // Destructive actions such as removing an invite.
  danger: "border border-plum bg-plum text-white shadow-xs hover:bg-plum/85 transition-all duration-300",
  ghost: "text-olive hover:bg-linen transition-colors duration-300",
  // For dark backdrops such as the invite envelope's evening stage.
  inverse: "border border-ivory/30 text-ivory hover:bg-ivory/10 transition-colors duration-300",
  light: "border border-ivory bg-ivory text-ink hover:bg-linen hover:border-linen transition-colors duration-300"
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  ref?: Ref<HTMLButtonElement>;
};

type LinkButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to?: string;
  href?: string;
  variant?: keyof typeof variants;
  children: ReactNode;
};

export function Button({ className, variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        "inline-flex min-h-11 admin-fine:min-h-9 cursor-pointer items-center justify-center gap-2 rounded-xs px-6 py-2 admin-fine:px-4 admin-fine:py-1 font-sans text-control font-medium uppercase tracking-[0.14em] transition disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function LinkButton({ className, variant = "primary", to, href, children, ...props }: LinkButtonProps) {
  const classes = clsx(
    "inline-flex min-h-11 admin-fine:min-h-9 cursor-pointer items-center justify-center gap-2 rounded-xs px-6 py-2 admin-fine:px-4 admin-fine:py-1 font-sans text-control font-medium uppercase tracking-[0.14em] transition",
    variants[variant],
    className
  );

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <a href={href} className={classes} {...props}>
      {children}
    </a>
  );
}
