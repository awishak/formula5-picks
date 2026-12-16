// Read-only: what players wrote on the last card of the season deck.
// node --env-file=.env.local scripts/read-season-comments.mjs
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
const { data, error } = await sb.from("season_comments").select("*").order("created_at", { ascending: true }).range(0, 999);
if (error) { console.log(/season_comments/.test(error.message) || error.code === "PGRST205" ? "The table is not there yet. Paste scripts/season_comments.sql into Supabase first." : error.message); process.exit(0); }
if (!data.length) console.log("No comments yet.");
data.forEach(r => console.log(`${new Date(r.created_at).toLocaleString("en-US", { timeZone: "America/Los_Angeles" })}  ${r.player_name}\n  ${r.message}\n`));
