import type { ButtonHTMLAttributes, AnchorHTMLAttributes, ReactNode, Ref } from "react";
import { Link } from "react-router";
import { clsx } from "clsx";

const variants = {
  primary: "border border-ink bg-ink text-white shadow-xs hover:bg-taupe hover:border-taupe transition-all duration-300 btn-shimmer",
  secondary: "border border-taupe/30 bg-white/90 text-ink shadow-xs hover:border-ink hover:bg-cream/60 transition-all duration-300",
  ghost: "text-ink hover:bg-cream/60 transition-colors duration-300",
  // For dark backdrops such as the invite envelope's evening stage.
  inverse: "border border-ivory/30 text-ivory hover:bg-ivory/10 transition-colors duration-300",
  light: "border border-ivory bg-ivory text-ink hover:bg-cream hover:border-cream transition-colors duration-300"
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

const baseButtonClasses =
  "min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs px-6 py-2 text-control font-medium uppercase tracking-[0.14em] transition";

const STANDALONE_DISPLAY_RE = /(?:^|\s)(?:hidden|block|inline-block|flex|inline-flex|grid|inline-grid)(?=\s|$)/;

function buttonClasses(variant: keyof typeof variants, className?: string, extra?: string) {
  return clsx(
    !STANDALONE_DISPLAY_RE.test(className ?? "") && "inline-flex",
    baseButtonClasses,
    extra,
    variants[variant],
    className,
  );
}

export function Button({ className, variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      className={buttonClasses(variant, className, "disabled:cursor-not-allowed disabled:opacity-50")}
      {...props}
    />
  );
}

export function LinkButton({ className, variant = "primary", to, href, children, ...props }: LinkButtonProps) {
  const classes = buttonClasses(variant, className);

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
