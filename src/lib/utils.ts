import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format a challenge prize for display. Prizes are free text (e.g. "20000",
 * "₦20,000" or "$500 Cash + VIP Tickets"): plain amounts are shown as naira,
 * anything else is shown as entered.
 */
export function formatPrize(prize: string | number | null | undefined): string {
  if (prize === null || prize === undefined) return "";
  const text = String(prize).trim();
  const amount = Number(text.replace(/^₦|^NGN/i, "").replace(/[,\s]/g, ""));
  if (text !== "" && Number.isFinite(amount) && /\d/.test(text)) {
    return `₦${amount.toLocaleString()}`;
  }
  return text;
}
