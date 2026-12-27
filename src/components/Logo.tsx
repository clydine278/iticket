import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * iticket brand mark: a ticket stub with a perforated tear line and an "i"
 * cut out of it. Pure SVG, so it stays sharp at any size and in both themes.
 */
export const LogoMark = ({ className }: { className?: string }) => {
  // Unique ids so several logos on one page never clash.
  const uid = useId().replace(/:/g, "");
  const g = `iticket-g-${uid}`;
  const m = `iticket-m-${uid}`;
  return (
  <svg viewBox="0 0 40 40" className={cn("h-9 w-9 shrink-0", className)} aria-hidden="true">
    <defs>
      <linearGradient id={g} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FF8A3D" />
        <stop offset="0.55" style={{ stopColor: "hsl(var(--primary))" }} />
        <stop offset="1" stopColor="#C2410C" />
      </linearGradient>
      <mask id={m}>
        <rect width="40" height="40" fill="white" />
        {/* side notches of the ticket */}
        <circle cx="4" cy="20" r="4" fill="black" />
        <circle cx="36" cy="20" r="4" fill="black" />
        {/* perforation */}
        {[10, 14, 26, 30].map((y) => (
          <rect key={y} x="26.4" y={y - 1} width="1.6" height="2" rx="0.8" fill="black" />
        ))}
        {/* the "i" */}
        <circle cx="16" cy="12.5" r="2.6" fill="black" />
        <rect x="13.6" y="17" width="4.8" height="12" rx="2.4" fill="black" />
      </mask>
    </defs>
    <rect x="2" y="6" width="36" height="28" rx="7" fill={`url(#${g})`} mask={`url(#${m})`} transform="rotate(-8 20 20)" />
  </svg>
  );
};

type LogoProps = {
  className?: string;
  markClassName?: string;
  /** Hide the word "iticket" (e.g. collapsed sidebar). */
  iconOnly?: boolean;
  textClassName?: string;
};

const Logo = ({ className, markClassName, iconOnly, textClassName }: LogoProps) => (
  <span className={cn("inline-flex items-center gap-2", className)}>
    <LogoMark className={markClassName} />
    {!iconOnly && (
      <span className={cn("font-display text-lg font-extrabold tracking-tight", textClassName)}>
        i<span className="text-primary">ticket</span>
      </span>
    )}
  </span>
);

export default Logo;
