// Sign up with an ID and a password, no email. At most 10 accounts: the database refuses more (private.invited_only).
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
  const { id, password } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !/^[a-z0-9_]{3,20}$/.test(id)) return reply({ error: "id" }, 400);
  if (typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) return reply({ error: "password" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: state, error } = await db.rpc("id_reserve", { p_id: id });
  if (error) { console.error("reserve", error.message); return reply({ error: "server" }, 500); }
  if (state !== "ok") return reply({ error: state === "bad" ? "id" : state }, 409);
  const { error: e } = await db.auth.admin.createUser({ email: `${id}@id.life-rank.invalid`, password, email_confirm: true });
  if (e) {
    console.error("create", e.message);
    await db.rpc("id_release", { p_id: id });
    if (e.code === "email_exists") return reply({ error: "taken" }, 409);
    return e.code === "weak_password" ? reply({ error: "weak" }, 400) : reply({ error: "server" }, 500);
  }
  return reply({ ok: true });
});
