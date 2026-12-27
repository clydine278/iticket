import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const Partnerships = () => {
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from("partners").select("*").order("created_at", { ascending: false });
      setPartners(data || []);
      setLoading(false);
    };
    fetch();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container flex-1 py-10">
        <section className="relative mb-10 overflow-hidden rounded-3xl border border-border/60 bg-card p-6 text-center sm:p-10">
          <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[28rem] rounded-full bg-primary/20 blur-3xl" />
          <p className="relative text-xs font-semibold uppercase tracking-wider text-primary">Our partners</p>
          <h1 className="relative mt-2 font-display text-3xl font-bold sm:text-4xl">Built with great people</h1>
          <p className="relative mx-auto mt-2 max-w-lg text-sm text-muted-foreground">Brands and organizations that help us bring you better events.</p>
        </section>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-3xl bg-muted/50" />)}
          </div>
        ) : partners.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-border/60 py-14 text-center text-sm text-muted-foreground">Partners are coming soon.</p>
        ) : (
          <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {partners.map((partner) => (
              <motion.div key={partner.id} variants={fadeUp}>
                <a href={partner.website_url || undefined} target={partner.website_url ? "_blank" : undefined} rel="noopener noreferrer"
                  className="group flex h-full flex-col items-center rounded-3xl border border-border/60 bg-card p-6 text-center transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
                  {partner.logo_url ? (
                    <img src={partner.logo_url} alt={partner.name} className="mb-4 h-16 w-16 rounded-2xl object-contain" />
                  ) : (
                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 font-display text-lg font-bold text-primary">{partner.name?.slice(0, 2).toUpperCase()}</div>
                  )}
                  <h3 className="font-semibold">{partner.name}</h3>
                  {partner.website_url && <p className="mt-1 truncate text-xs text-muted-foreground group-hover:text-primary">{partner.website_url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</p>}
                </a>
              </motion.div>
            ))}
          </motion.div>
        )}

        <section className="mt-12 flex flex-col items-center gap-4 rounded-3xl border border-border/60 bg-card p-6 text-center sm:flex-row sm:p-8 sm:text-left">
          <div className="flex-1">
            <h2 className="font-display text-xl font-bold">Want to partner with iticket?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Sponsorships, venues, media and more. Let's talk.</p>
          </div>
          <Link to="/support" className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Get in touch</Link>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default Partnerships;
