export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    try {
      const authHeader = request.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (!token) {
        return new Response(JSON.stringify({ ok: false, error: "Missing token" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      const supabaseUrl = env.SUPABASE_URL;
      const secretKey = env.SUPABASE_SECRET_KEY;

      // Verify caller identity
      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: secretKey
        }
      });
      if (!userRes.ok) {
        return new Response(JSON.stringify({ ok: false, error: "Invalid session" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const caller = await userRes.json();

      // Check owner role in profiles
      const profRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${caller.id}&select=role`,
        {
          headers: {
            Authorization: `Bearer ${secretKey}`,
            apikey: secretKey
          }
        }
      );
      const profiles = await profRes.json();
      if (!profiles?.[0] || profiles[0].role !== "owner") {
        return new Response(JSON.stringify({ ok: false, error: "Owner role required" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      const { targetEmail, amount } = await request.json();
      const numericAmount = Number(amount);
      if (!targetEmail || !Number.isFinite(numericAmount) || numericAmount === 0) {
        return new Response(JSON.stringify({ ok: false, error: "Invalid payload" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      // Find target profile by email
      const targetRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?email=eq.${encodeURIComponent(targetEmail.trim())}&select=id,email`,
        {
          headers: {
            Authorization: `Bearer ${secretKey}`,
            apikey: secretKey
          }
        }
      );
      const targets = await targetRes.json();
      const target = targets?.[0];
      if (!target) {
        return new Response(JSON.stringify({ ok: false, error: "Target user not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      // Write audit log to ledger_logs
      const logRes = await fetch(`${supabaseUrl}/rest/v1/ledger_logs`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          apikey: secretKey,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify({
          actor_id: caller.id,
          target_user_id: target.id,
          amount: numericAmount,
          reason: "owner_grant"
        })
      });

      if (!logRes.ok) {
        const errText = await logRes.text();
        return new Response(JSON.stringify({ ok: false, error: errText }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      return new Response(JSON.stringify({ ok: true, target: target.email, amount: numericAmount }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: err.message || "Server error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
  }
};
