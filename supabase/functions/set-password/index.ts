// Choose an ID and a password for an existing account with a one-time setup code (no email). The code itself is the authentication:
// 192 random bits, single use, short expiry, stored only as a SHA-256 hash.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://mutth2017.github.io",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const { code, id, password } = await req.json().catch(() => ({}));
  if (typeof code !== "string" || code.length < 32 || code.length > 100) return reply({ error: "code" }, 400);
  if (typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) return reply({ error: "password" }, 400);
  if (typeof id !== "string" || !/^[a-z0-9_]{3,20}$/.test(id)) return reply({ error: "id" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)));
  const hash = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  const { data: uid, error } = await db.rpc("setup_code_claim", { p_hash: hash });
  if (error) { console.error("claim", error.message); return reply({ error: "server" }, 500); }
  if (!uid) return reply({ error: "code" }, 400);
  const { error: e } = await db.auth.admin.updateUserById(uid, { email: `${id}@id.life-rank.invalid`, password, email_confirm: true });
  if (e) {
    console.error("update", e.message);
    await db.rpc("setup_code_release", { p_hash: hash });
    if (e.code === "email_exists") return reply({ error: "taken" }, 409);
    return reply({ error: e.code === "weak_password" ? "weak" : "server" }, e.code === "weak_password" ? 400 : 500);
  }
  const { error: m } = await db.rpc("id_moved", { p_user: uid, p_id: id });
  if (m) console.error("moved", m.message);   // the account works by user id; only the friends list would show the old name
  return reply({ ok: true });
});
