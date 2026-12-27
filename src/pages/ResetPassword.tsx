import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Navbar from "@/components/Navbar";
import { toast } from "sonner";
import { Eye, EyeOff, Lock, Loader2, KeyRound, AlertTriangle } from "lucide-react";

/** Landing page for the "reset password" email link. */
const ResetPassword = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // The email link signs the user in with a short-lived recovery session.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady("ok");
    });
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    // Supabase puts problems (expired / already used link) in the URL hash.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("error") || hash.get("error_code")) {
      setReady("invalid");
      return () => subscription.unsubscribe();
    }
    const check = async () => {
      if (code) await supabase.auth.exchangeCodeForSession(code).catch(() => undefined);
      const { data: { session } } = await supabase.auth.getSession();
      if (session) setReady("ok");
      else setTimeout(() => setReady((r) => (r === "checking" ? "invalid" : r)), 2500);
    };
    check();
    return () => subscription.unsubscribe();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { toast.error("Use at least 8 characters"); return; }
    if (password !== confirm) { toast.error("The passwords don't match"); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password saved. Welcome back!");
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm space-y-6">
          {ready === "checking" && (
            <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" /> Checking your link…
            </div>
          )}

          {ready === "invalid" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h1 className="mb-1 font-display text-2xl font-bold">Link expired</h1>
                <p className="text-sm text-muted-foreground">
                  Reset links work once and expire after an hour. If you asked for more than one email, only the newest link works.
                </p>
              </div>
              <Button asChild className="w-full rounded-full"><Link to="/login?reset=1">Send me a new link</Link></Button>
            </div>
          )}

          {ready === "ok" && (
            <>
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="mb-1 font-display text-2xl font-bold">Set a new password</h1>
                <p className="text-sm text-muted-foreground">Choose a password you'll use to sign in from now on.</p>
              </div>
              <form onSubmit={save} className="space-y-4">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showPw ? "text" : "password"}
                    autoFocus
                    autoComplete="new-password"
                    placeholder="New password (8+ characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 pl-9 pr-9 text-sm"
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showPw ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Type it again"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="h-10 pl-9 text-sm"
                  />
                </div>
                <Button type="submit" disabled={saving} className="w-full rounded-full">
                  {saving ? "Saving..." : "Save password"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
