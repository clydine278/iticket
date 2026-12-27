import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

/**
 * Supabase sometimes sends email links to the site's home page instead of
 * /reset-password (e.g. if the redirect URL isn't allowed). Send password
 * recovery links and link errors to the right page.
 */
const AuthLinkRedirect = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.pathname === "/reset-password") return;
    const hash = location.hash || "";
    const isRecovery = /type=recovery/.test(hash);
    const isLinkError = /error_code=/.test(hash);
    if (isRecovery || isLinkError) navigate(`/reset-password${hash}`, { replace: true });
  }, [location.pathname, location.hash, navigate]);

  // The auth library may read the link before we do; catch its recovery event too.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
        navigate("/reset-password", { replace: true });
      }
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  return null;
};

export default AuthLinkRedirect;
