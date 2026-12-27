import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/Logo";
import { useAuth } from "@/contexts/AuthContext";
import { Home, Ticket, LayoutDashboard } from "lucide-react";

const NotFound = () => {
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6">
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative max-w-md text-center">
        <motion.div initial={{ rotate: -12, scale: 0.8 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 12 }} className="mx-auto mb-6 w-fit">
          <LogoMark className="h-20 w-20" />
        </motion.div>
        <p className="font-display text-7xl font-extrabold tracking-tight text-primary">404</p>
        <h1 className="mt-2 font-display text-2xl font-bold">This page has no ticket</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn't find <span className="break-all font-mono text-foreground">{pathname}</span>. The link may be old or mistyped.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Button asChild className="gap-2 rounded-xl">
            {user ? <Link to="/dashboard"><LayoutDashboard className="h-4 w-4" /> Go to dashboard</Link> : <Link to="/"><Home className="h-4 w-4" /> Go home</Link>}
          </Button>
          <Button asChild variant="outline" className="gap-2 rounded-xl">
            <Link to={user ? "/dashboard/browse-events" : "/buy-tickets"}><Ticket className="h-4 w-4" /> Find events</Link>
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default NotFound;
