import { IGNORE_CAT, categorizeTitle, cleanName, isBank, jnow, parseSms, splitBody, titleHas } from "./sms-parse.js";

const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });

async function sha256Hex(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function ensureCat(db, name) {
  const n = cleanName(name || "");
  if (n && n !== IGNORE_CAT) await db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, '')").bind(n).run();
}

async function parentOf(db, name) {
  const r = await db.prepare("SELECT parent FROM categories WHERE name = ?").bind(name).first();
  return r ? r.parent || "" : "";
}

async function hasChildren(db, name) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM categories WHERE parent = ?").bind(name).first();
  return !!(r && r.n > 0);
}

// فقط دو سطح: زیردسته نمی‌تواند فرزند داشته باشد، و دسته‌ی اصلی‌ای که زیردسته دارد نمی‌تواند زیردسته شود
async function canBeChild(db, name, parent) {
  if (!parent) return true;
  if (parent === name) return false;
  if (await parentOf(db, parent)) return false;
  return !(await hasChildren(db, name));
}

async function storeSms(env, body) {
  const { title, raw } = splitBody(body);
  if (!isBank(raw)) return { ignored: true };
  const id = await sha256Hex(raw);
  const p = parseSms(raw);
  const now = jnow();
  if (!p) {
    await env.DB.prepare("INSERT OR IGNORE INTO review (id, raw, received) VALUES (?, ?, ?)")
      .bind(id, raw, `${now.date} ${now.time}`)
      .run();
    return { parsed: false };
  }
  const date = p.date || now.date;
  const time = p.time || now.time;
  const rules = (await env.DB.prepare("SELECT keyword, category FROM rules ORDER BY id").all()).results;
  const category = categorizeTitle(title, rules);
  await ensureCat(env.DB, category);
  await env.DB.prepare(
    `INSERT INTO tx (id, date, time, type, subtype, total, amount, rand, balance, account, title, source, category, raw, sort_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'sms', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, category = excluded.category WHERE excluded.title <> ''`
  )
    .bind(id, date, time, p.type, p.subtype, p.total, p.amount, p.rand, p.balance, title, category, raw, `${date} ${time}`)
    .run();
  return { parsed: true };
}

// بعد از تغییر یا حذف قانون: تراکنش‌های مرتبط دوباره دسته‌بندی می‌شوند
// فقط تراکنش‌هایی که دسته‌شان خالی است یا برابر دسته‌ی قدیمی قانون است و عنوانشان کلیدواژه‌ی قدیمی یا جدید را دارد
async function recategorize(db, oldKw, oldCat, newKw) {
  const rules = (await db.prepare("SELECT keyword, category FROM rules ORDER BY id").all()).results.map((r) => ({
    keyword: r.keyword,
    category: r.category,
  }));
  const cands = (
    await db.prepare("SELECT id, title, category FROM tx WHERE title <> '' AND (category = '' OR category = ?)").bind(oldCat).all()
  ).results;
  const stmts = [];
  for (const t of cands) {
    const related = (oldKw && titleHas(t.title, oldKw)) || (newKw && titleHas(t.title, newKw));
    if (!related) continue;
    const next = categorizeTitle(t.title, rules);
    if (next !== t.category) stmts.push(db.prepare("UPDATE tx SET category = ? WHERE id = ?").bind(next, t.id));
  }
  if (stmts.length) await db.batch(stmts);
}

async function loadAll(env) {
  const db = env.DB;
  const [tx, acc, rules, budgets, settings, cats] = await db.batch([
    db.prepare("SELECT id, date, time, type, subtype, total, amount, rand, balance, account, title, source, category FROM tx WHERE category <> ? ORDER BY sort_at").bind(IGNORE_CAT),
    db.prepare("SELECT last4, name FROM accounts ORDER BY last4"),
    db.prepare("SELECT id, keyword, category FROM rules ORDER BY id"),
    db.prepare("SELECT category, amount FROM budgets"),
    db.prepare("SELECT key, value FROM settings"),
    db.prepare("SELECT name, parent FROM categories ORDER BY name"),
  ]);
  const lb = await db
    .prepare("SELECT balance, sort_at FROM tx WHERE source = 'sms' AND balance IS NOT NULL ORDER BY sort_at DESC, rowid DESC LIMIT 1")
    .first();
  const parents = {};
  for (const c of cats.results) if (c.parent) parents[c.name] = c.parent;
  return {
    tx: tx.results.map((r) => ({
      id: r.id, date: r.date, time: r.time, type: r.type, subtype: r.subtype || "",
      total: r.total || 0, amount: r.amount || 0, rand: r.rand || 0, balance: r.balance || 0,
      account: r.account || "", title: r.title || "", source: r.source, category: r.category || "",
    })),
    accounts: acc.results.map((r) => [String(r.last4), String(r.name)]),
    rules: rules.results.map((r) => [r.keyword, r.category, String(r.id)]),
    budgets: budgets.results.map((r) => [r.category, String(r.amount)]),
    settings: Object.fromEntries(settings.results.map((r) => [r.key, String(r.value)])),
    categories: cats.results.map((r) => r.name),
    parents,
    balance: lb ? { value: lb.balance, at: lb.sort_at } : null,
  };
}

async function apply(env, b) {
  const db = env.DB;
  switch (b.action) {
    case "add": {
      const category = cleanName(b.t.category || "");
      await ensureCat(db, category);
      await db
        .prepare(
          `INSERT OR IGNORE INTO tx (id, date, time, type, subtype, total, amount, rand, balance, account, title, source, category, raw, sort_at)
           VALUES (?, ?, ?, ?, '', ?, ?, 0, NULL, ?, ?, 'manual', ?, '', ?)`
        )
        .bind(b.t.id, b.t.date, b.t.time, b.t.type, b.t.amount, b.t.amount, b.t.account, b.t.title, category, `${b.t.date} ${b.t.time}`)
        .run();
      return;
    }
    case "update":
      await ensureCat(db, b.category);
      await db.prepare("UPDATE tx SET title = ?, category = ? WHERE id = ?").bind(b.title, cleanName(b.category || ""), b.id).run();
      return;
    case "delete":
      await db.prepare("DELETE FROM tx WHERE id = ?").bind(b.id).run();
      return;
    case "budget":
      await ensureCat(db, b.category);
      await db
        .prepare("INSERT INTO budgets (category, amount) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET amount = excluded.amount")
        .bind(cleanName(b.category), b.amount)
        .run();
      return;
    case "setting":
      await db
        .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind(b.key, String(b.value))
        .run();
      return;
    case "rule": {
      const kw = cleanName(b.keyword), cat = cleanName(b.category);
      await ensureCat(db, cat);
      await db
        .prepare("INSERT INTO rules (keyword, category) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM rules WHERE keyword = ? AND category = ?)")
        .bind(kw, cat, kw, cat)
        .run();
      // تراکنش‌های قبلی که عنوانشان کلیدواژه‌ی جدید را دارد، همین حالا دسته‌بندی (یا نادیده) می‌شوند
      await recategorize(db, null, "", kw);
      return;
    }
    case "rule_update": {
      const old = await db.prepare("SELECT keyword, category FROM rules WHERE id = ?").bind(b.id).first();
      if (!old) return;
      const kw = cleanName(b.keyword), cat = cleanName(b.category);
      if (!kw || !cat) return;
      await ensureCat(db, cat);
      await db.prepare("UPDATE rules SET keyword = ?, category = ? WHERE id = ?").bind(kw, cat, b.id).run();
      await recategorize(db, old.keyword, old.category, kw);
      return;
    }
    case "rule_delete": {
      const old = await db.prepare("SELECT keyword, category FROM rules WHERE id = ?").bind(b.id).first();
      if (!old) return;
      await db.prepare("DELETE FROM rules WHERE id = ?").bind(b.id).run();
      await recategorize(db, old.keyword, old.category, null);
      return;
    }
    case "category_add": {
      const name = cleanName(b.name), parent = cleanName(b.parent || "");
      if (!name) return;
      await db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, '')").bind(name).run();
      if (parent && (await canBeChild(db, name, parent))) {
        await db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, '')").bind(parent).run();
        await db.prepare("UPDATE categories SET parent = ? WHERE name = ?").bind(parent, name).run();
      }
      return;
    }
    case "category_move": {
      const name = cleanName(b.name), parent = cleanName(b.parent || "");
      if (!name) return;
      if (!parent) {
        await db.prepare("UPDATE categories SET parent = '' WHERE name = ?").bind(name).run();
        return;
      }
      if (!(await canBeChild(db, name, parent))) return;
      await db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, '')").bind(parent).run();
      await db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, '')").bind(name).run();
      await db.prepare("UPDATE categories SET parent = ? WHERE name = ?").bind(parent, name).run();
      return;
    }
    case "category_rename": {
      const from = cleanName(b.from), to = cleanName(b.to);
      if (!to || from === to) return;
      const fromParent = await parentOf(db, from);
      await db.batch([
        db.prepare("INSERT OR IGNORE INTO categories (name, parent) VALUES (?, ?)").bind(to, fromParent),
        db.prepare("UPDATE categories SET parent = ? WHERE parent = ?").bind(to, from),
        db.prepare("DELETE FROM categories WHERE name = ?").bind(from),
        db.prepare("UPDATE tx SET category = ? WHERE category = ?").bind(to, from),
        db.prepare("UPDATE rules SET category = ? WHERE category = ?").bind(to, from),
        db.prepare("UPDATE OR REPLACE budgets SET category = ? WHERE category = ?").bind(to, from),
      ]);
      return;
    }
    case "category_delete": {
      const name = cleanName(b.name);
      const kids = (await db.prepare("SELECT name FROM categories WHERE parent = ?").bind(name).all()).results.map((r) => r.name);
      const stmts = [];
      for (const g of [name, ...kids]) {
        stmts.push(db.prepare("UPDATE tx SET category = '' WHERE category = ?").bind(g));
        stmts.push(db.prepare("DELETE FROM rules WHERE category = ?").bind(g));
        stmts.push(db.prepare("DELETE FROM budgets WHERE category = ?").bind(g));
        stmts.push(db.prepare("DELETE FROM categories WHERE name = ?").bind(g));
      }
      await db.batch(stmts);
      return;
    }
    default:
      throw new Error("unknown action");
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api" && url.pathname !== "/sms") return env.ASSETS.fetch(request);
    if (!env.APP_TOKEN || url.searchParams.get("token") !== env.APP_TOKEN) return json({ ok: false, error: "auth" }, 401);
    try {
      if (url.pathname === "/sms") {
        if (request.method !== "POST") return json({ ok: false }, 405);
        return json({ ok: true, ...(await storeSms(env, await request.text())) });
      }
      if (request.method === "GET") return json({ ok: true, ...(await loadAll(env)) });
      if (request.method === "POST") {
        await apply(env, JSON.parse(await request.text()));
        return json({ ok: true });
      }
      return json({ ok: false }, 405);
    } catch (err) {
      return json({ ok: false, error: String(err && err.message ? err.message : err) }, 503);
    }
  },
};
