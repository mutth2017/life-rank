// Show a player's own Google Calendar in the game, read only. The secret address is kept in private.calendar_links and never sent back.
// Events are read from Google on every request and are not stored. Never log the address or an error that could hold it.
import { createClient } from "npm:@supabase/supabase-js@2";
import ICAL from "npm:ical.js@2.2.1";
import { goodDay, readEvents, secretUrl } from "./ics.js";

const cors = {
  "Access-Control-Allow-Origin": "https://mutth2017.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const MAX = 8_000_000;

// The feed text, or the reason it cannot be read
async function feed(url: string): Promise<{ text?: string; error?: string }> {
  try {
    const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!r.ok) { await r.body?.cancel(); return { error: [401, 403, 404, 410].includes(r.status) ? "gone" : "google" }; }
    const parts: Uint8Array[] = []; let size = 0;
    for await (const p of r.body!) { size += p.length; if (size > MAX) return { error: "big" }; parts.push(p); }
    const text = await new Blob(parts as BlobPart[]).text();
    return text.startsWith("BEGIN:VCALENDAR") ? { text } : { error: "gone" };
  } catch { return { error: "google" }; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "")?.[1];
  const user = jwt ? (await db.auth.getUser(jwt)).data.user?.id : null;      // the account comes only from the checked token
  if (!user) return reply({ error: "login" }, 401);
  const { action, url, from, to } = await req.json().catch(() => ({}));

  if (action === "remove") {
    const { error } = await db.rpc("calendar_link_set", { p_user: user, p_url: null });
    return error ? reply({ error: "server" }, 500) : reply({ linked: false });
  }
  if (action === "save") {
    const good = secretUrl(url); if (!good) return reply({ error: "url" }, 400);
    const f = await feed(good); if (!f.text) return reply({ error: f.error }, 502);
    let name = ""; try { name = readEvents(ICAL, f.text, "2027-01-01", "2027-01-01").name; } catch { return reply({ error: "read" }, 502); }
    const { error } = await db.rpc("calendar_link_set", { p_user: user, p_url: good });
    return error ? reply({ error: "server" }, 500) : reply({ linked: true, name });
  }
  if (action !== "events" && action !== "status") return reply({ error: "action" }, 400);
  const { data: link, error } = await db.rpc("calendar_link_get", { p_user: user });
  if (error) return reply({ error: "server" }, 500);
  if (action === "status" || !link) return reply({ linked: !!link, events: [] });
  if (!goodDay(from) || !goodDay(to) || Date.parse(to) < Date.parse(from) || Date.parse(to) - Date.parse(from) > 31 * 864e5) return reply({ error: "day" }, 400);
  const f = await feed(link); if (!f.text) return reply({ error: f.error }, 502);
  try { return reply({ linked: true, ...readEvents(ICAL, f.text, from, to) }); } catch { return reply({ error: "read" }, 502); }
});
