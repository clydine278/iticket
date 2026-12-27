import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { CalendarDays } from "lucide-react";

type Props = {
  src?: string | null;
  alt: string;
  /** Tailwind aspect / height classes for the frame, e.g. "aspect-[16/9]" */
  className?: string;
  imgClassName?: string;
  onClick?: () => void;
};

/**
 * Shows the WHOLE banner image, never cropped. Any empty space around it is
 * filled with a blurred copy of the same image, so odd sizes still look good.
 */
const EventBanner = ({ src, alt, className, imgClassName, onClick }: Props) => {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setAttempt(0); setFailed(false); }, [src]);

  // Retry once (flaky networks), then fall back to the placeholder.
  const onError = () => {
    if (attempt === 0) setTimeout(() => setAttempt(1), 1500);
    else setFailed(true);
  };
  const url = src && attempt > 0 ? `${src}${src.includes("?") ? "&" : "?"}r=${attempt}` : src;

  if (!src || failed) {
    return (
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-primary/20 via-muted to-muted",
          className,
        )}
      >
        <CalendarDays className="h-10 w-10 text-muted-foreground/40" />
      </div>
    );
  }

  return (
    <div
      className={cn("relative overflow-hidden bg-muted", onClick && "cursor-zoom-in", className)}
      onClick={onClick}
    >
      <img
        src={url!}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
      />
      <img
        key={attempt}
        src={url!}
        alt={alt}
        loading="lazy"
        onError={onError}
        className={cn("relative z-[1] mx-auto h-full w-full object-contain", imgClassName)}
      />
    </div>
  );
};

export default EventBanner;
