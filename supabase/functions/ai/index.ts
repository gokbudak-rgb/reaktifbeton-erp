// ReaktifTakip yapay zekâ köprüsü: giriş yapmış ve aktif kullanıcının isteğini Anthropic API'ye iletir.
// Gerekli gizli değer: ANTHROPIC_API_KEY (Supabase › Edge Functions › Secrets)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "ai_key_missing" }, 503);
    const auth = req.headers.get("Authorization") || "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: "unauthorized" }, 401);
    const { data: me } = await sb.from("app_users").select("aktif").eq("id", u.user.id).maybeSingle();
    if (!me?.aktif) return json({ error: "forbidden" }, 403);

    const body = await req.json();
    const prompt = String(body.prompt || "").slice(0, 400000);
    const images = Array.isArray(body.images) ? body.images.slice(0, 8) : [];
    const content: unknown[] = images
      .filter((x: any) => x && x.data && /^image\/(jpeg|png|webp|gif)$/.test(x.media_type))
      .map((x: any) => ({ type: "image", source: { type: "base64", media_type: x.media_type, data: x.data } }));
    content.push({ type: "text", text: prompt });

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: Deno.env.get("AI_MODEL") || "claude-sonnet-5-5", max_tokens: Math.min(Number(body.max_tokens) || 8000, 16000), messages: [{ role: "user", content }] }),
    });
    const d = await r.json();
    if (!r.ok) return json({ error: d?.error?.type === "rate_limit_error" ? "rate_limited" : "ai_error", detail: d?.error?.message || r.status }, r.status === 429 ? 429 : 502);
    const text = (d.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
    return json({ text });
  } catch (e) {
    return json({ error: "ai_error", detail: String((e as Error)?.message || e) }, 500);
  }
});
