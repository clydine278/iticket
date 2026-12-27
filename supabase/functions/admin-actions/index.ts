import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const ACCOUNT_TYPES = ["personal", "artist", "organizer"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Update an app_settings row, creating it if missing. */
const putSetting = async (admin: any, key: string, value: number) => {
  const { data, error } = await admin.from("app_settings").update({ value: String(value), updated_at: new Date().toISOString() }).eq("key", key).select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    const { error: insErr } = await admin.from("app_settings").insert({ key, value: String(value) });
    if (insErr) throw insErr;
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: { user: caller }, error: authErr } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
  if (authErr || !caller) return json({ error: "Unauthorized" }, 401);

  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", caller.id);
  if (!(roles || []).some((r: { role: string }) => r.role === "admin")) {
    return json({ error: "Admin access required" }, 403);
  }

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { action, targetId } = body;

  const needsTarget = action !== "update_fees" && action !== "update_challenge_fee";
  if (needsTarget && (typeof targetId !== "string" || !UUID_RE.test(targetId))) {
    return json({ error: "A valid targetId is required" }, 400);
  }
  if (needsTarget && targetId === caller.id && action !== "set_account_type") {
    return json({ error: "You can't change your own roles or access" }, 400);
  }

  try {
    switch (action) {
      // ---------- platform fees ----------
      case "update_fees": {
        const { artistFee, challengeEntryFee } = body;
        if (artistFee !== undefined) {
          const n = Number(artistFee);
          if (!Number.isFinite(n) || n < 0) return json({ error: "Invalid artist fee" }, 400);
          await putSetting(admin, "artist_fee", n);
          await putSetting(admin, "artist_fee_amount", n);
        }
        if (challengeEntryFee !== undefined) {
          const n = Number(challengeEntryFee);
          if (!Number.isFinite(n) || n < 0) return json({ error: "Invalid challenge fee" }, 400);
          await putSetting(admin, "challenge_entry_fee", n);
        }
        return json({ success: true });
      }
      case "update_challenge_fee": {
        const n = Number(body.entryFee);
        if (!Number.isFinite(n) || n < 0) return json({ error: "Invalid challenge fee" }, 400);
        await putSetting(admin, "challenge_entry_fee", n);
        return json({ success: true });
      }

      // ---------- account type ----------
      case "set_account_type": {
        const accountType = String(body.accountType || "");
        if (!ACCOUNT_TYPES.includes(accountType)) return json({ error: "Invalid account type" }, 400);

        const { data: target, error: tErr } = await admin.auth.admin.getUserById(targetId);
        if (tErr || !target?.user) return json({ error: "User not found" }, 404);

        const { error: pErr } = await admin.from("profiles").update({ account_type: accountType, updated_at: new Date().toISOString() }).eq("id", targetId);
        if (pErr) throw pErr;

        // The app also reads the type from the login token, so keep it in step.
        const { error: mErr } = await admin.auth.admin.updateUserById(targetId, {
          user_metadata: { ...(target.user.user_metadata || {}), account_type: accountType },
        });
        if (mErr) throw mErr;

        return json({ success: true, accountType });
      }

      // ---------- staff roles ----------
      case "make_admin":
      case "make_mod": {
        const role = action === "make_admin" ? "admin" : "moderator";
        const { data: existing } = await admin.from("user_roles").select("id").eq("user_id", targetId).eq("role", role).maybeSingle();
        if (!existing) {
          const { error } = await admin.from("user_roles").insert({ user_id: targetId, role });
          if (error) throw error;
        }
        return json({ success: true });
      }
      case "revoke_admin":
      case "revoke_mod": {
        const role = action === "revoke_admin" ? "admin" : "moderator";
        const { error } = await admin.from("user_roles").delete().eq("user_id", targetId).eq("role", role);
        if (error) throw error;
        return json({ success: true });
      }

      // ---------- access ----------
      case "suspend_user":
      case "ban_user":
      case "reactivate_user": {
        const status = action === "suspend_user" ? "suspended" : action === "ban_user" ? "banned" : "active";
        const ban_duration = action === "suspend_user" ? "720h" : action === "ban_user" ? "876000h" : "none";
        const { error: bErr } = await admin.auth.admin.updateUserById(targetId, { ban_duration });
        if (bErr) throw bErr;
        const { error: sErr } = await admin.from("profiles").update({ status }).eq("id", targetId);
        if (sErr) throw sErr;
        return json({ success: true, status });
      }

      default:
        return json({ error: "Invalid action" }, 400);
    }
  } catch (error) {
    console.error("admin-actions error:", error);
    return json({ error: (error as Error).message || "Action failed" }, 500);
  }
});
