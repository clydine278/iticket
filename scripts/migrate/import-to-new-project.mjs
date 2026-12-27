// Loads ./migration-export/*.json (made by export-old-project.mjs) into the
// NEW Supabase project. Run supabase/new-project/01_schema.sql there first.
//
// Run:  node scripts/migrate/import-to-new-project.mjs
//
// It asks for the new project's URL and its service_role key (Project Settings
// -> API). The key is only used for this run and is never saved.
//
// Every user is re-created with the SAME id and email, but no password, so
// their tickets, events and bookings stay linked. They sign in again with
// "Forgot password?" on the login page. Safe to run more than once.
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import readline from "node:readline";

const DIR = "migration-export";
if (!existsSync(`${DIR}/profiles.json`)) {
  console.error(`No ${DIR}/profiles.json found. Run export-old-project.mjs first.`);
  process.exit(1);
}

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

const load = (t) => (existsSync(`${DIR}/${t}.json`) ? JSON.parse(readFileSync(`${DIR}/${t}.json`, "utf8")) : []);

const url = (await ask("NEW project URL (https://xxxx.supabase.co): ")).replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) { console.error("That doesn't look like a Supabase project URL."); process.exit(1); }
const oldUrl = (() => { try { return JSON.parse(readFileSync(`${DIR}/_summary.json`, "utf8")).from; } catch { return ""; } })();
if (oldUrl && oldUrl.replace(/\/+$/, "") === url) { console.error("That's the OLD project. Enter the new one."); process.exit(1); }
// Make sure we can reach the project before doing anything.
for (let i = 1; ; i++) {
  try { await fetch(`${url}/auth/v1/health`); break; }
  catch (e) {
    if (i >= 4) {
      console.error(`\nCan't reach ${url} (${e.cause?.code || e.message}).`);
      console.error("Your internet's DNS isn't finding it. Toggle Wi-Fi / use a hotspot, or set DNS to 8.8.8.8, then run this again.");
      process.exit(1);
    }
    console.log(`  Can't reach the project yet, retrying (${i}/3)…`);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
const key = await ask("NEW project service_role key: ", true);

// Default: only ADD rows the new project doesn't have yet, never overwrite.
// The new project is live, so its rows are newer than anything in the export.
// Pass --overwrite to copy old values over existing rows (first import only).
const OVERWRITE = process.argv.includes("--overwrite");
console.log(OVERWRITE ? "Mode: overwrite existing rows" : "Mode: add missing rows only (existing rows are left alone)");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const report = {};
const note = (t, k, n = 1) => { report[t] ??= {}; report[t][k] = (report[t][k] || 0) + n; };

/** Upsert rows (or insert only missing ones); if the new schema lacks a column, drop it and retry. */
const write = (table, rows, onConflict) =>
  OVERWRITE
    ? db.from(table).upsert(rows, { onConflict })
    : db.from(table).upsert(rows, { onConflict, ignoreDuplicates: true }).select(onConflict.split(",")[0]);
const added = (table, n, data) => {
  if (OVERWRITE) return note(table, "imported", n);
  const a = Array.isArray(data) ? data.length : 0;
  if (a) note(table, "added", a);
  if (n - a) note(table, "already there", n - a);
};
async function put(table, rows, onConflict = "id") {
  if (!rows.length) { note(table, "rows", 0); return; }
  let data = rows.map((r) => ({ ...r }));
  const dropped = [];
  for (let i = 0; i < data.length; i += 500) {
    let chunk = data.slice(i, i + 500);
    for (let attempt = 0; attempt < 20; attempt++) {
      const { data: res, error } = await retry(() => write(table, chunk, onConflict));
      if (!error) { added(table, chunk.length, res); break; }
      const col = error.message.match(/Could not find the '([^']+)' column/)?.[1];
      if (col) {
        dropped.push(col);
        data = data.map(({ [col]: _, ...rest }) => rest);
        chunk = chunk.map(({ [col]: _, ...rest }) => rest);
        continue;
      }
      // Fall back to one row at a time so one bad row doesn't sink the batch.
      for (const row of chunk) {
        const { data: r1, error: e1 } = await retry(() => write(table, [row], onConflict));
        if (e1) { note(table, "failed"); console.log(`    ${table} ${row.id || row.reference || ""}: ${e1.message}`); }
        else added(table, 1, r1);
      }
      break;
    }
  }
  if (dropped.length) console.log(`    (${table}: old column(s) not in new schema, skipped: ${[...new Set(dropped)].join(", ")})`);
}

// ---------- 1. users ----------
// When two old profiles share an email, keep the one that owns the most data.
const owned = (id) =>
  load("orders").filter((r) => r.user_id === id).length +
  load("transactions").filter((r) => r.user_id === id).length +
  load("events").filter((r) => r.organizer_id === id).length +
  load("challenges").filter((r) => r.creator_id === id).length +
  load("challenge_entries").filter((r) => r.user_id === id).length +
  load("bookings").filter((r) => r.artist_id === id || r.organizer_id === id).length;
const byEmail = new Map();
for (const p of load("profiles")) {
  const e = String(p.email || "").toLowerCase();
  const cur = byEmail.get(e);
  if (!e || !cur || owned(p.id) > owned(cur.id)) byEmail.set(e || p.id, p);
}
const profiles = load("profiles").filter((p) => !p.email || byEmail.get(p.email.toLowerCase())?.id === p.id);
const dupSkipped = load("profiles").length - profiles.length;
if (dupSkipped) console.log(`  (${dupSkipped} duplicate-email profile(s) left out; kept the one with data)`);
console.log(`\n1) Creating ${profiles.length} user accounts (same id + email, no password)…`);
// Retry calls that fail because of a flaky connection.
const retry = async (fn) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fn();
      if (r?.error && /fetch failed|ENOTFOUND|network/i.test(String(r.error.message)) && i < 5) throw r.error;
      return r;
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
};

const existingUsers = [];
for (let page = 1; ; page++) {
  const { data, error } = await retry(() => db.auth.admin.listUsers({ page, perPage: 1000 }));
  if (error) { console.error(`Couldn't list users in the new project: ${error.message}. Check your connection and run again.`); process.exit(1); }
  existingUsers.push(...data.users);
  if (data.users.length < 1000) break;
}
const existing = new Set(existingUsers.map((u) => u.id));
const takenEmails = new Map(existingUsers.map((u) => [String(u.email || "").toLowerCase(), u.id]));
const userIds = new Set(existing);

for (const p of profiles) {
  if (existing.has(p.id)) { note("users", "already there"); userIds.add(p.id); continue; }
  if (!p.email) { note("users", "skipped (no email)"); console.log(`    skipped ${p.full_name || p.id}: no email`); continue; }
  const owner = takenEmails.get(p.email.toLowerCase());
  if (owner && owner !== p.id && !OVERWRITE) {
    // Someone already uses this email in the new project (they may have signed up
    // there and have new data). Never delete a live account: leave it alone.
    note("users", "skipped (email already used)");
    console.log(`    ${p.email}: already has a different account in the new project, left alone`);
    continue;
  }
  if (owner && owner !== p.id) {
    // An earlier run imported the empty duplicate. Swap it for the account that owns the data.
    const { error: delErr } = await retry(() => db.auth.admin.deleteUser(owner));
    if (delErr) { note("users", "failed"); console.log(`    ${p.email}: couldn't replace the empty duplicate: ${delErr.message}`); continue; }
    existing.delete(owner); userIds.delete(owner);
    note("users", "swapped duplicate");
    console.log(`    ${p.email}: replaced the empty duplicate account with the one that owns the data`);
  }
  const { error } = await retry(() => db.auth.admin.createUser({
    id: p.id,
    email: p.email.toLowerCase(),
    email_confirm: true,
    user_metadata: {
      full_name: p.full_name || "",
      // usernames are unique; a placeholder avoids clashes on blank ones (the real value is copied in step 2)
      username: p.username || `user_${p.id.slice(0, 8)}`,
      stage_name: p.stage_name || "",
      account_type: p.account_type || "personal", phone: p.phone, city: p.city, country: p.country,
    },
  }));
  if (error) { note("users", "failed"); console.log(`    ${p.email}: ${error.message}`); continue; }
  note("users", "created");
  userIds.add(p.id);
  takenEmails.set(p.email.toLowerCase(), p.id);
}

// ---------- 2. tables, parents first ----------
const keep = (table, rows, test) => {
  const ok = rows.filter(test);
  if (rows.length - ok.length) note(table, "skipped (linked row missing)", rows.length - ok.length);
  return ok;
};

console.log("2) Copying data…");
const profRows = keep("profiles", profiles, (p) => userIds.has(p.id));
await put("profiles", profRows);
const people = new Set(profRows.map((p) => p.id));

await put("user_roles", keep("user_roles", load("user_roles"), (r) => people.has(r.user_id)), "user_id,role");
await put("app_settings", load("app_settings"), "key");
await put("partners", load("partners"));

const events = keep("events", load("events"), (e) => people.has(e.organizer_id));
await put("events", events);
const eventIds = new Set(events.map((e) => e.id));

const types = keep("ticket_types", load("ticket_types"), (t) => eventIds.has(t.event_id));
await put("ticket_types", types);
const typeIds = new Set(types.map((t) => t.id));

await put("orders", keep("orders", load("orders"), (o) => people.has(o.user_id) && eventIds.has(o.event_id) && typeIds.has(o.ticket_type_id)));

const challenges = keep("challenges", load("challenges"), (c) => people.has(c.creator_id));
await put("challenges", challenges);
const challengeIds = new Set(challenges.map((c) => c.id));
await put("challenge_entries", keep("challenge_entries", load("challenge_entries"), (e) => people.has(e.user_id) && challengeIds.has(e.challenge_id)));

const bookings = keep("bookings", load("bookings"), (b) => people.has(b.artist_id) && people.has(b.organizer_id))
  .map((b) => (b.event_id && !eventIds.has(b.event_id) ? { ...b, event_id: null } : b));
await put("bookings", bookings);
await put("transactions", keep("transactions", load("transactions"), (t) => people.has(t.user_id)));
await put("payment_intents", keep("payment_intents", load("payment_intents"), (p) => people.has(p.user_id))
  .map((p) => (p.event_id && !eventIds.has(p.event_id) ? { ...p, event_id: null } : p)), "reference");

// ---------- summary ----------
console.log("\nSummary:");
for (const [t, r] of Object.entries(report)) {
  console.log(`  ${t.padEnd(18)} ${Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(", ")}`);
}
writeFileSync(`${DIR}/_import-report.json`, JSON.stringify({ importedAt: new Date().toISOString(), to: url, report }, null, 2));
console.log("\nDone. Users now sign in with \"Forgot password?\" on the login page to set a new password.");
