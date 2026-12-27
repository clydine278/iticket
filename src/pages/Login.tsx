import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, Mail, Lock, Info, ArrowLeft, MailCheck } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as any;
  const from = state?.redirectTo ?? state?.from ?? "/dashboard";
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot" | "sent">(
    new URLSearchParams(location.search).get("reset") ? "forgot" : "login",
  );
  const [showResetHint, setShowResetHint] = useState(false);

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { toast.error("Enter your email address"); return; }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    setMode("sent");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      if (/invalid login credentials/i.test(error.message)) {
        setShowResetHint(true);
        toast.error("Wrong email or password");
      } else {
        toast.error(error.message);
      }
    } else {
      toast.success("Welcome back!");
      navigate(from, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm space-y-6"
        >
          {mode === "sent" ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <MailCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold mb-1">Check your email</h1>
                <p className="text-sm text-muted-foreground">
                  If an account exists for <b className="text-foreground">{email}</b>, we've sent a link to set a new password. It can take a minute; check spam too.
                </p>
              </div>
              <Button variant="outline" className="w-full rounded-full" onClick={() => setMode("login")}>Back to sign in</Button>
            </div>
          ) : mode === "forgot" ? (
            <div className="space-y-6">
              <div className="text-center">
                <h1 className="font-display text-2xl font-bold mb-1">Reset your password</h1>
                <p className="text-muted-foreground text-sm">Enter your email and we'll send you a link to set a new one.</p>
              </div>
              <form onSubmit={sendReset} className="space-y-4">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input type="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 text-sm pl-9" />
                </div>
                <Button type="submit" disabled={loading} className="w-full rounded-full">
                  {loading ? "Sending..." : "Send reset link"}
                </Button>
              </form>
              <button onClick={() => setMode("login")} className="mx-auto flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
            </div>
          ) : (
          <>
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold mb-1">Welcome Back</h1>
            <p className="text-muted-foreground text-sm">Sign in to your iticket account</p>
          </div>

          <div className="flex gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              <b>We've moved to a new system.</b> Your account, tickets and events are safe, but you'll need to{" "}
              <button type="button" onClick={() => setMode("forgot")} className="font-semibold text-primary hover:underline">set a new password</button>{" "}
              the first time you sign in.
            </p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 text-sm pl-9"
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs text-muted-foreground block">Password</label>
                <button type="button" onClick={() => setMode("forgot")} className="text-xs font-medium text-primary hover:underline">Forgot password?</button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type={showPw ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 text-sm pl-9 pr-9"
                />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
            {showResetHint && (
              <p className="rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
                Had an account before the move?{" "}
                <button type="button" onClick={() => setMode("forgot")} className="font-semibold text-primary hover:underline">Reset your password</button>{" "}
                to get back in.
              </p>
            )}
            <Button type="submit" disabled={loading} className="w-full rounded-full">
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to="/create-account" className="text-primary font-medium hover:underline">
              Create one
            </Link>
          </p>
          </>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default Login;
