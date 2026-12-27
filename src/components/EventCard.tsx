import { Link } from "react-router-dom";
import { format } from "date-fns";
import { MapPin, Share2, Clock, ArrowUpRight } from "lucide-react";
import EventBanner from "@/components/EventBanner";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export type EventCardData = {
  id: string;
  title: string;
  date: string;
  venue?: string | null;
  city?: string | null;
  category?: string | null;
  banner_url?: string | null;
  ticket_types?: { price: number | string; quantity?: number; sold?: number | null }[];
};

export const priceLabel = (ev: EventCardData) => {
  const prices = (ev.ticket_types || []).map((t) => Number(t.price)).filter((p) => Number.isFinite(p));
  if (prices.length === 0) return "Free";
  const min = Math.min(...prices);
  if (min === 0 && Math.max(...prices) === 0) return "Free";
  const paid = prices.filter((p) => p > 0);
  return `From ₦${Math.min(...paid).toLocaleString()}`;
};

const isSoldOut = (ev: EventCardData) => {
  const types = ev.ticket_types || [];
  if (types.length === 0 || types.some((t) => t.quantity === undefined)) return false;
  return types.every((t) => Number(t.quantity) - Number(t.sold || 0) <= 0);
};

export const shareEvent = async (ev: { id: string; title: string }) => {
  const url = `${window.location.origin}/event/${ev.id}`;
  if (navigator.share) {
    try { await navigator.share({ title: ev.title, text: `Check out ${ev.title}!`, url }); } catch { /* cancelled */ }
  } else {
    await navigator.clipboard.writeText(url);
    toast({ title: "Link copied!", description: "Event link copied to clipboard." });
  }
};

type Props = { event: EventCardData; className?: string; to?: string };

/** Event card that always shows the whole banner (no cropping). */
const EventCard = ({ event, className, to }: Props) => {
  const d = new Date(event.date);
  const soldOut = isSoldOut(event);
  const price = priceLabel(event);

  return (
    <Link
      to={to || `/dashboard/event/${event.id}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl",
        className,
      )}
    >
      <div className="relative">
        <EventBanner src={event.banner_url} alt={event.title} className="aspect-[16/9] w-full" />

        {/* Date badge */}
        <div className="absolute left-3 top-3 z-[2] flex flex-col items-center rounded-xl bg-background/90 px-2.5 py-1 text-center shadow-md backdrop-blur">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">{format(d, "MMM")}</span>
          <span className="font-display text-lg font-bold leading-none">{format(d, "d")}</span>
        </div>

        <button
          type="button"
          aria-label="Share event"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); shareEvent(event); }}
          className="absolute right-3 top-3 z-[2] flex h-8 w-8 items-center justify-center rounded-full bg-background/90 shadow-md backdrop-blur transition-colors hover:bg-background"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>

        {soldOut && (
          <span className="absolute bottom-3 left-3 z-[2] rounded-full bg-destructive px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-destructive-foreground">
            Sold out
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {event.category && (
          <span className="w-fit rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-primary">
            {event.category}
          </span>
        )}
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug sm:text-base">{event.title}</h3>
        <div className="space-y-1 text-[11px] text-muted-foreground sm:text-xs">
          <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 shrink-0" />{format(d, "EEE, MMM d · h:mm a")}</p>
          {(event.venue || event.city) && (
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{[event.venue, event.city].filter(Boolean).join(", ")}</span>
            </p>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className={cn("text-sm font-bold", price === "Free" ? "text-emerald-600" : "text-primary")}>{price}</span>
          <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary">
            Get tickets <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
};

export default EventCard;
