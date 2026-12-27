import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { verifyPayment } from "@/lib/payments";

type Kind = "tickets" | "artist_fee" | "booking_payment" | "challenge_entry";

// Payment references start with a prefix the server picks from the payment kind,
// so we can still tell what was paid for if the callback URL lost its ?type param.
const kindFromReference = (ref: string): Kind | null => {
  const p = ref.split("-")[0]?.toUpperCase();
  if (p === "TIX") return "tickets";
  if (p === "ARTI") return "artist_fee";
  if (p === "BOOK") return "booking_payment";
  if (p === "CHAL") return "challenge_entry";
  return null;
};

const COPY: Record<Kind, { title: string; body: string; cta: string; to: string }> = {
  tickets: {
    title: "Payment Successful!",
    body: "Your tickets have been confirmed. Check your tickets page for details.",
    cta: "View My Tickets",
    to: "/dashboard/tickets",
  },
  artist_fee: {
    title: "Registration Complete!",
    body: "Your entertainer registration fee has been paid. Your profile is now live and verified.",
    cta: "Go to Dashboard",
    to: "/dashboard",
  },
  booking_payment: {
    title: "Booking Paid!",
    body: "Your payment for this booking has been received. You can follow it on your bookings page.",
    cta: "View My Bookings",
    to: "/dashboard/bookings",
  },
  challenge_entry: {
    title: "Entry Fee Paid!",
    body: "Your challenge entry fee has been paid. You can now submit your entry.",
    cta: "Go to Challenges",
    to: "/dashboard/browse-challenges",
  },
};

const PaymentCallback = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [status, setStatus] = useState<"verifying" | "success" | "failed">("verifying");
  const [error, setError] = useState("");
  const reference = searchParams.get("reference") || searchParams.get("trxref") || "";
  const typeParam = searchParams.get("type") as Kind | null;
  const [kind, setKind] = useState<Kind | null>(
    (typeParam && typeParam in COPY ? typeParam : null) ?? kindFromReference(reference),
  );
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (!reference || !user || started.current === reference) return;
    started.current = reference;

    (async () => {
      try {
        // The server checks the payment with Paystack and fulfils it.
        const res = await verifyPayment(reference);
        if (res?.kind && res.kind in COPY) setKind(res.kind as Kind);
        setStatus("success");
      } catch (err: any) {
        setError(err.message);
        setStatus("failed");
      }
    })();
  }, [reference, user]);

  const copy = COPY[kind ?? "tickets"];

  return (
    <DashboardLayout>
      <div className="max-w-md mx-auto py-12">
        <Card className="border-border/40">
          <CardContent className="p-8 text-center space-y-4">
            {!reference && (
              <>
                <XCircle className="w-12 h-12 text-destructive mx-auto" />
                <h2 className="text-lg font-bold">No payment found</h2>
                <p className="text-sm text-muted-foreground">This link has no payment reference.</p>
                <Button variant="outline" onClick={() => navigate("/dashboard")} className="w-full">
                  Go to Dashboard
                </Button>
              </>
            )}
            {reference && status === "verifying" && (
              <>
                <Loader2 className="w-12 h-12 text-primary mx-auto animate-spin" />
                <h2 className="text-lg font-bold">Verifying your payment...</h2>
                <p className="text-sm text-muted-foreground">Please wait while we confirm your transaction.</p>
              </>
            )}
            {reference && status === "success" && (
              <>
                <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
                <h2 className="text-lg font-bold">{copy.title}</h2>
                <p className="text-sm text-muted-foreground">{copy.body}</p>
                <Button onClick={() => navigate(copy.to)} className="w-full">
                  {copy.cta}
                </Button>
              </>
            )}
            {reference && status === "failed" && (
              <>
                <XCircle className="w-12 h-12 text-destructive mx-auto" />
                <h2 className="text-lg font-bold">Payment Failed</h2>
                <p className="text-sm text-muted-foreground">{error || "Something went wrong with your payment."}</p>
                <Button variant="outline" onClick={() => (kind === "artist_fee" ? navigate("/dashboard") : navigate(-1))} className="w-full">
                  {kind === "artist_fee" ? "Back to Dashboard" : "Try Again"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default PaymentCallback;
