import type { ButtonHTMLAttributes, AnchorHTMLAttributes, ReactNode, Ref } from "react";
import { Link } from "react-router";
import { clsx } from "clsx";

const variants = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  // Destructive actions such as removing an invite.
  danger: "btn-danger",
  ghost: "btn-ghost"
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
        "btn inline-flex min-h-11 admin-fine:min-h-9 cursor-pointer items-center justify-center gap-2 rounded-xs px-6 py-2 admin-fine:px-4 admin-fine:py-1 transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function LinkButton({ className, variant = "primary", to, href, children, ...props }: LinkButtonProps) {
  const classes = clsx(
    "btn inline-flex min-h-11 admin-fine:min-h-9 cursor-pointer items-center justify-center gap-2 rounded-xs px-6 py-2 admin-fine:px-4 admin-fine:py-1 transition-all duration-300",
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
