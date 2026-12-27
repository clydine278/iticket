import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import DashboardLayout from "@/layouts/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Mail, MessageCircle, LifeBuoy, Clock, ArrowUpRight } from "lucide-react";

const WHATSAPP = "2348146686952";
const EMAIL = "itedsoftwares@gmail.com";

const FAQ = [
  { q: "Where is my ticket after I pay?", a: "Go to Dashboard → My Tickets. Each ticket has its own QR code. If you paid but don't see it, wait a minute and refresh. Payment confirmations can take a moment." },
  { q: "I can't log in after the move to the new system", a: "We moved iticket to a new system, so everyone needs to set a new password once. On the login page tap “Forgot password?”, enter your email, and follow the link we send you. Your tickets are still in your account." },
  { q: "How do I get into the event?", a: "Show the QR code on your ticket at the door. Staff scan it and let you in. You can also save the ticket as an image in case your network is poor at the venue." },
  { q: "Can I get a refund?", a: "Refunds depend on the event organizer. Message us with your ticket code and we'll help you reach them." },
  { q: "How do I book an entertainer?", a: "You need an organizer account. Open Hire Entertainer, pick someone, and send a request. Once they accept, you pay securely on iticket to confirm." },
  { q: "How do I join a challenge?", a: "Open Challenges, pick one, post your video on TikTok, Instagram or YouTube, then submit the link. The creator picks the winner when the challenge ends." },
];

const Support = () => {
  const { user, loading } = useAuth();

  const body = (
    <div className="mx-auto max-w-4xl space-y-8 pb-12">
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-6 text-center sm:p-10">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[28rem] rounded-full bg-primary/20 blur-3xl" />
        <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><LifeBuoy className="h-7 w-7" /></div>
        <h1 className="relative font-display text-3xl font-bold">How can we help?</h1>
        <p className="relative mx-auto mt-2 max-w-md text-sm text-muted-foreground">Tickets, payments, bookings or challenges. Reach a real person below.</p>
        <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" /> We usually reply within a few hours</p>
      </motion.section>

      <div className="grid gap-4 sm:grid-cols-2">
        <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer"
          className="group flex items-start gap-4 rounded-3xl border border-border/60 bg-card p-5 transition-colors hover:border-emerald-500/50">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500"><MessageCircle className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between font-display font-bold">WhatsApp <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></p>
            <p className="text-sm text-muted-foreground">Fastest way to reach us</p>
            <p className="mt-2 font-mono text-sm font-medium">0814 668 6952</p>
          </div>
        </a>
        <a href={`mailto:${EMAIL}`} className="group flex items-start gap-4 rounded-3xl border border-border/60 bg-card p-5 transition-colors hover:border-sky-500/50">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-500"><Mail className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between font-display font-bold">Email <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></p>
            <p className="text-sm text-muted-foreground">For anything detailed</p>
            <p className="mt-2 truncate text-sm font-medium">{EMAIL}</p>
          </div>
        </a>
      </div>

      <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Common questions</h2>
        <Accordion type="single" collapsible className="mt-2">
          {FAQ.map((f, i) => (
            <AccordionItem key={i} value={`q${i}`} className="border-border/60">
              <AccordionTrigger className="text-left text-sm font-medium hover:no-underline">{f.q}</AccordionTrigger>
              <AccordionContent className="text-sm leading-6 text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <p className="text-center text-xs text-muted-foreground">
        When you message us, include your ticket code or payment reference. You'll find them in{" "}
        <Link to={user ? "/dashboard/orders" : "/login"} className="text-primary hover:underline">Orders</Link>.
      </p>
    </div>
  );

  if (!loading && user) return <DashboardLayout>{body}</DashboardLayout>;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container flex-1 py-8">{body}</main>
      <Footer />
    </div>
  );
};

export default Support;
