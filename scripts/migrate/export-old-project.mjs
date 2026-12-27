// Copies every table we can still read from the OLD Supabase project into
// ./migration-export/*.json. Sign in with your ADMIN account so admin-only
// rows (all orders, all profiles, roles) are included.
//
// Run:  node scripts/migrate/export-old-project.mjs
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import readline from "node:readline";

// The OLD (Lovable-owned) project. Hard-coded because .env now points at the new one.
// This publishable key is public (it was shipped in the old website's code).
const URL = "https://yxdeaseatlbhvbnujfum.supabase.co";
const KEY = "sb_publishable_LoKR16X5QrPa72R4QgXFmA_w13xjRgx";
if (!URL || !KEY) { console.error("Old project details missing."); process.exit(1); }

// Parents first, so the import can follow the same order.
const TABLES = [
  "profiles", "user_roles", "app_settings", "partners",
  "events", "ticket_types", "orders",
  "challenges", "challenge_entries",
  "bookings", "transactions", "payment_intents",
];

const ask = (q, hidden = false) => new Promise((res) => {
  if (!hidden || !process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => { rl.close(); res(a.trim()); });
    return;
  }
  // Hidden input: nothing you type or paste is shown, only a count of characters.
  process.stdout.write(q);
  const stdin = process.stdin;
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  let value = "";
  const onData = (chunk) => {
    for (const ch of chunk) {
      if (ch === "\r" || ch === "\n") {
        stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData);
        process.stdout.write("\n");
        res(value.trim());
        return;
      }
      if (ch === "\u0003") { process.stdout.write("\n"); process.exit(1); }
      if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
      else if (ch >= " ") value += ch;
    }
    process.stdout.write(`\r${q}[${value.length} characters]   `);
  };
  stdin.on("data", onData);
});

const supabase = createClient(URL, KEY, { auth: { persistSession: false } });

console.log(`Old project: ${URL}\n`);
console.log("How do you want to sign in?");
console.log("  1) Email + password");
console.log("  2) Paste my session from the website (if you're logged in there in your browser)");
console.log("  3) Don't sign in (public data only)");
const how = await ask("Choose 1, 2 or 3: ");

let who = "anonymous";
if (how === "1") {
  const email = (await ask("Admin email: ")).toLowerCase();
  const password = await ask("Admin password: ", true);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error(`Sign-in failed: ${error.message}`);
    console.error("If you normally log in with Google, or it keeps failing, run this again and choose option 2.");
    process.exit(1);
  }
  who = data.user.email;
} else if (how === "2") {
  const raw = await ask("Paste the session text: ");
  let parsed;
  try { parsed = JSON.parse(raw); } catch { console.error("That wasn't the session text. Copy it again (see instructions)."); process.exit(1); }
  const s = parsed.currentSession || parsed;
  const { data, error } = await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
  if (error || !data.user) { console.error(`Session didn't work: ${error?.message || "no user"}. Log in on the website again and copy a fresh one.`); process.exit(1); }
  who = data.user.email;
}
console.log(`Exporting as: ${who}\n`);

mkdirSync("migration-export", { recursive: true });
const summary = {};

for (const table of TABLES) {
  const rows = [];
  let from = 0;
  let failed = null;
  while (true) {
    const { data, error } = await supabase.from(table).select("*").range(from, from + 999);
    if (error) { failed = error.message; break; }
    rows.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }
  if (failed && rows.length === 0) {
    console.log(`  ${table.padEnd(18)} skipped (${failed})`);
    summary[table] = { rows: 0, note: failed };
    continue;
  }
  writeFileSync(`migration-export/${table}.json`, JSON.stringify(rows, null, 2));
  console.log(`  ${table.padEnd(18)} ${rows.length} rows`);
  summary[table] = { rows: rows.length };
}

writeFileSync("migration-export/_summary.json", JSON.stringify({ exportedAt: new Date().toISOString(), from: URL, by: who, tables: summary }, null, 2));
console.log("\nDone. Files are in ./migration-export (kept out of git). Keep them private: they contain users' personal data.");

