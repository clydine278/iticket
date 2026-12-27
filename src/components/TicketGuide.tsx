import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Check, ChevronDown, CreditCard, HelpCircle, MousePointerClick, QrCode, ListChecks } from "lucide-react";

type Props = {
  /** 1 = choose tickets, 2 = review, 3 = paying, 4 = done */
  step: number;
  isFree?: boolean;
  className?: string;
};

const STORAGE_KEY = "iticket:guide-collapsed-v2";

/**
 * "How to get your ticket" guide. It sits in the page flow above the ticket
 * list (never floating over it), highlights the step the buyer is on, and can
 * be collapsed to a single line.
 */
const TicketGuide = ({ step, isFree, className }: Props) => {
  // Hidden by default; stays open only if the user chose to open it.
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    setCollapsed(localStorage.getItem(STORAGE_KEY) !== "0");
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  };

  const steps = [
    { icon: MousePointerClick, title: "Pick tickets", text: "Tap + next to the ticket type you want." },
    { icon: ListChecks, title: "Review", text: "Check your order summary and total." },
    isFree
      ? { icon: Check, title: "Get ticket", text: "Tap \"Get Ticket for Free\". No payment needed." }
      : { icon: CreditCard, title: "Pay securely", text: "Pay with card, transfer or USSD on Paystack." },
    { icon: QrCode, title: "Show QR at the gate", text: "Your ticket appears in My Tickets with a QR code." },
  ];

  return (
    <section
      aria-label="How to get your ticket"
      className={cn("rounded-2xl border border-border/50 bg-muted/30", className)}
    >
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left"
        aria-expanded={!collapsed}
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <HelpCircle className="h-4 w-4 text-primary" />
          How to get your ticket
          {collapsed && (
            <span className="hidden sm:inline text-xs font-normal text-muted-foreground">
              · Step {Math.min(step, 4)} of 4: {steps[Math.min(step, 4) - 1].title}
            </span>
          )}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {collapsed ? "Show" : "Hide"}
          <ChevronDown className={cn("h-4 w-4 transition-transform", !collapsed && "rotate-180")} />
        </span>
      </button>

      {!collapsed && (
        <ol className="grid grid-cols-2 gap-2 px-3 pb-3 sm:grid-cols-4">
          {steps.map((s, i) => {
            const n = i + 1;
            const done = n < step;
            const active = n === step;
            const Icon = s.icon;
            return (
              <li
                key={s.title}
                className={cn(
                  "flex gap-2.5 rounded-xl border p-2.5 transition-colors",
                  active ? "border-primary/50 bg-primary/5" : "border-transparent bg-background/60",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    done ? "bg-primary text-primary-foreground" : active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-xs font-semibold", !active && !done && "text-muted-foreground")}>
                    {n}. {s.title}
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">{s.text}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

export default TicketGuide;
