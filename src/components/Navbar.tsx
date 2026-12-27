import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import ThemeToggle from "@/components/ThemeToggle";
import Logo from "@/components/Logo";

const navLinks = [
  { label: "Home", path: "/" },
  { label: "Buy Tickets", path: "/buy-tickets" },
  { label: "Book Entertainer", path: "/book-artist" },
  { label: "Join Challenge", path: "/challenges" },
];

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { user, signOut, loading } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <nav className="bg-nav/90 text-nav-foreground sticky top-0 z-50 backdrop-blur-md border-b border-nav-foreground/10">
      <div className="container flex items-center justify-between h-14">
        <Link to="/" aria-label="iticket home" className="group">
          <Logo markClassName="h-8 w-8 transition-transform group-hover:-rotate-3" />
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-6">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`text-sm transition-colors ${
                location.pathname === link.path
                  ? "text-primary font-medium"
                  : "text-nav-foreground/70 hover:text-nav-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-2">
          <ThemeToggle className="text-nav-foreground hover:bg-nav-foreground/10" />
          {user ? (
            <>
              <Link to="/dashboard">
                <Button size="sm" className="rounded-full text-xs font-semibold px-5 gap-1.5 shadow-md shadow-primary/20">
                  <LayoutDashboard size={14} /> Dashboard
                </Button>
              </Link>
              <Button size="sm" variant="outline" onClick={handleSignOut} className="rounded-full text-xs font-semibold px-5 gap-1 border-primary/50 text-primary hover:bg-primary/10 hover:text-primary">
                <LogOut size={14} /> Sign Out
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button size="sm" variant="outline" className="rounded-full text-xs font-semibold px-5 border-primary/50 text-primary hover:bg-primary/10 hover:text-primary">
                  Login
                </Button>
              </Link>
              <Link to="/create-account">
                <Button size="sm" className="rounded-full text-xs font-semibold px-5">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-1">
          {user && !loading && (
            <Link to="/dashboard" aria-label="Go to dashboard">
              <Button size="sm" className="h-8 rounded-full text-[11px] font-semibold px-3 gap-1">
                <LayoutDashboard size={13} /> Dashboard
              </Button>
            </Link>
          )}
          <ThemeToggle className="text-nav-foreground hover:bg-nav-foreground/10" />
          <button onClick={() => setOpen(!open)}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="md:hidden overflow-hidden border-t border-nav-foreground/10"
          >
            <div className="container py-3 space-y-2">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setOpen(false)}
                  className={`block py-2 text-sm ${
                    location.pathname === link.path ? "text-primary font-medium" : "text-nav-foreground/70"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              {user ? (
                <>
                  <Link to="/dashboard" onClick={() => setOpen(false)}>
                    <Button size="sm" variant="outline" className="rounded-full text-xs font-semibold px-5 w-full mt-2 border-primary/50 text-primary hover:bg-primary/10 hover:text-primary">
                      Dashboard
                    </Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => { setOpen(false); handleSignOut(); }} className="rounded-full text-xs font-semibold px-5 w-full mt-2 gap-1 border-primary/50 text-primary hover:bg-primary/10 hover:text-primary">
                    <LogOut size={14} /> Sign Out
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setOpen(false)}>
                    <Button size="sm" variant="outline" className="rounded-full text-xs font-semibold px-5 w-full mt-2 border-primary/50 text-primary hover:bg-primary/10 hover:text-primary">
                      Login
                    </Button>
                  </Link>
                  <Link to="/create-account" onClick={() => setOpen(false)}>
                    <Button size="sm" className="rounded-full text-xs font-semibold px-5 w-full mt-2">
                      Create Account
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
