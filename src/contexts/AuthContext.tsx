import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  accountStatus: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  accountStatus: null,
  signOut: async () => {},
});

let typeRefreshTried = false;

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);

  const fetchStatus = async (userId: string, metaType?: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("status, account_type")
      .eq("id", userId)
      .single();
    setAccountStatus(data?.status || "active");
    // An admin changed this account's type: refresh the login so the new type takes effect.
    if (data?.account_type && metaType && data.account_type !== metaType && !typeRefreshTried) {
      typeRefreshTried = true; // only once, so a mismatch can never cause a refresh loop
      await supabase.auth.refreshSession();
    }
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
        if (session?.user) {
          setTimeout(() => fetchStatus(session.user.id, session.user.user_metadata?.account_type), 0);
        } else {
          setAccountStatus(null);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      if (session?.user) fetchStatus(session.user.id, session.user.user_metadata?.account_type);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, accountStatus, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
