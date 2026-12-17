export type TxType = "برداشت" | "واریز";

export interface Tx {
  id: string;
  date: string; // 1405.08.30
  time: string; // 13:17
  type: TxType;
  subtype: string;
  total: number;
  amount: number;
  rand: number;
  balance: number;
  account: string;
  title: string;
  source: string;
  category: string;
}

export interface Data {
  tx: Tx[];
  accounts: string[][]; // [آخر کارت، نام حساب]
  rules: string[][]; // [کلیدواژه، دسته]
  budgets: string[][]; // [دسته، سقف ماهانه]
  settings: Record<string, string>;
  balance?: { value: number; at: string } | null;
  categories: string[];
  parents: Record<string, string>; // زیردسته -> دسته‌ی اصلی
}

export interface NewTx {
  id: string;
  date: string;
  time: string;
  type: TxType;
  amount: number;
  account: string;
  title: string;
  category: string;
}

// همان عملیات‌هایی که Apps Script می‌فهمد
export type Op =
  | { action: "add"; t: NewTx }
  | { action: "update"; id: string; title: string; category: string }
  | { action: "delete"; id: string }
  | { action: "budget"; category: string; amount: number }
  | { action: "setting"; key: string; value: string }
  | { action: "rule"; keyword: string; category: string }
  | { action: "rule_update"; id: string; keyword: string; category: string }
  | { action: "rule_delete"; id: string }
  | { action: "category_add"; name: string; parent?: string }
  | { action: "category_move"; name: string; parent: string }
  | { action: "category_rename"; from: string; to: string }
  | { action: "category_delete"; name: string };

// دسته‌ی ویژه: تراکنش‌های این دسته از همه‌جای برنامه حذف می‌شوند
export const IGNORE_CAT = "__ignore__";

export const EMPTY: Data = { tx: [], accounts: [], rules: [], budgets: [], settings: {}, categories: [], parents: {} };
export const DEFAULT_CATS = ["خوراک", "حمل‌ونقل", "قبض", "خرید", "سلامت", "سایر"];
export const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";

export const toFaDigits = (s: string) => s.replace(/\d/g, (d) => FA[+d]);
export const faNum = (n: number) => toFaDigits(Math.round(n).toLocaleString("en-US").replace(/,/g, "٬"));
export const toFaMoney = (n: number) => `${faNum(n)} تومان`;

export function toEnDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String(FA.indexOf(d))).replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
}

// نام دسته و عنوان را مرتب می‌کند تا نسخه‌های ظاهراً یکسان (ی/ي، نیم‌فاصله) یکی شوند
export const cleanName = (s: string): string =>
  s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u00A0\t]/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim();

export const parseAmount = (s: string) => +toEnDigits(s).replace(/\D/g, "") || 0;

// برای مقایسه‌ی متن: اعداد انگلیسی، «ی» و «ک» عربی، نیم‌فاصله و اعراب حذف
export function norm(s: string): string {
  return toEnDigits(s)
    .replace(/[\u200C\u200E\u200F\u064B-\u0652\u0670]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// تاریخ و ساعت امروز به وقت تهران و تقویم شمسی
export function jnow(now = new Date()): { date: string; time: string } {
  const p: Record<string, string> = {};
  new Intl.DateTimeFormat("en-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Tehran",
  })
    .formatToParts(now)
    .forEach((x) => (p[x.type] = x.value));
  return { date: `${p.year}.${p.month}.${p.day}`, time: `${p.hour}:${p.minute}` };
}

export function addMonths(key: string, n: number): string {
  let [y, m] = key.split(".").map(Number);
  m += n;
  while (m < 1) {
    m += 12;
    y--;
  }
  while (m > 12) {
    m -= 12;
    y++;
  }
  return `${y}.${String(m).padStart(2, "0")}`;
}

export const monthOf = (date: string) => date.slice(0, 7);

export const sortKey = (t: { date: string; time: string }) =>
  `${t.date} ${(t.time || "00:00").split(":").map((x) => x.padStart(2, "0")).join(":")}`;

export const recentTx = (d: Data) => [...d.tx].sort((a, b) => (sortKey(a) < sortKey(b) ? 1 : -1));

export const inMonth = (d: Data, month: string, type?: TxType) =>
  d.tx.filter((t) => monthOf(t.date) === month && (!type || t.type === type));

export const sumOf = (l: Tx[]) => l.reduce((a, t) => a + t.total, 0);

export function byCategory(l: Tx[]): Record<string, number> {
  return l.reduce<Record<string, number>>((m, t) => {
    const c = t.category || "نامشخص";
    m[c] = (m[c] || 0) + t.total;
    return m;
  }, {});
}

// اولین قانونی که کلیدواژه‌اش داخل عنوان باشد
export function categorize(title: string, rules: string[][]): string {
  const n = norm(title);
  const r = rules.find((x) => x[0] && n.includes(norm(x[0])));
  return r ? r[1] : "";
}

export function categoriesOf(d: Data): string[] {
  const parents = d.parents ?? {};
  const all = [
    ...(d.categories ?? []),
    ...Object.keys(parents),
    ...Object.values(parents),
    ...d.budgets.map((r) => r[0]),
    ...d.rules.map((r) => r[1]),
    ...d.tx.map((t) => t.category),
  ]
    .map(cleanName)
    .filter((c) => c && c !== IGNORE_CAT);
  const seen = new Map<string, string>();
  for (const c of all) if (!seen.has(norm(c))) seen.set(norm(c), c);
  return [...seen.values()];
}

export function balanceOf(d: Data): number | null {
  return d.balance ? d.balance.value : null;
}

// ---- دسته‌های اصلی و زیردسته‌ها ----
export function mainOf(d: Data, name: string): string {
  return (d.parents ?? {})[name] || name;
}

export function mainNames(d: Data): string[] {
  return categoriesOf(d).filter((n) => !(d.parents ?? {})[n]);
}

export function subsOf(d: Data, main: string): string[] {
  return categoriesOf(d).filter((n) => (d.parents ?? {})[n] === main);
}

// خرج هر دسته‌ی اصلی، شامل همه‌ی زیردسته‌هایش
export function byMain(d: Data, l: Tx[]): Record<string, number> {
  return l.reduce<Record<string, number>>((m, t) => {
    const c = mainOf(d, cleanName(t.category || "")) || "نامشخص";
    m[c] = (m[c] || 0) + t.total;
    return m;
  }, {});
}

// خرج هر زیردسته، و جمع آن در دسته‌ی اصلی‌اش
export function spentWithParents(d: Data, l: Tx[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of l) {
    const leaf = cleanName(t.category || "") || "نامشخص";
    out[leaf] = (out[leaf] || 0) + t.total;
    const main = mainOf(d, leaf);
    if (main !== leaf) out[main] = (out[main] || 0) + t.total;
  }
  return out;
}

// فقط دو سطح: آیا name می‌تواند زیردسته‌ی parent شود؟
export function canBeChildOf(d: Data, name: string, parent: string): boolean {
  if (!parent) return true;
  if (parent === name) return false;
  const parents = d.parents ?? {};
  if (parents[parent]) return false;
  return !Object.values(parents).some((v) => v === name);
}

// دوباره‌دسته‌بندی تراکنش‌های مرتبط با یک قانون (همان قاعده‌ی سرور)
function recategorizeTx(tx: Tx[], oldKw: string | null, oldCat: string, newKw: string | null, rules: string[][]): Tx[] {
  return tx.map((t) => {
    if (!t.title || !(t.category === "" || t.category === oldCat)) return t;
    const related = (oldKw && norm(t.title).includes(norm(oldKw))) || (newKw && norm(t.title).includes(norm(newKw)));
    if (!related) return t;
    const next = categorize(t.title, rules);
    return next === t.category ? t : { ...t, category: next };
  });
}

// تراکنش‌های نادیده در برنامه نمایش داده نمی‌شوند
const hideIgnored = (tx: Tx[]): Tx[] => tx.filter((t) => t.category !== IGNORE_CAT);

export function applyOp(d: Data, op: Op): Data {
  const parents = d.parents ?? {};
  const cats = d.categories ?? [];
  switch (op.action) {
    case "add": {
      const t = op.t;
      const tx: Tx = {
        id: t.id, date: t.date, time: t.time, type: t.type, subtype: "", total: t.amount, amount: t.amount,
        rand: 0, balance: 0, account: t.account, title: t.title, source: "manual", category: t.category,
      };
      return { ...d, tx: [...d.tx, tx] };
    }
    case "update":
      return { ...d, tx: d.tx.map((t) => (t.id === op.id ? { ...t, title: op.title, category: op.category } : t)) };
    case "delete":
      return { ...d, tx: d.tx.filter((t) => t.id !== op.id) };
    case "budget": {
      const has = d.budgets.some((r) => r[0] === op.category);
      const budgets = has
        ? d.budgets.map((r) => (r[0] === op.category ? [r[0], String(op.amount)] : r))
        : [...d.budgets, [op.category, String(op.amount)]];
      return { ...d, budgets };
    }
    case "setting":
      return { ...d, settings: { ...d.settings, [op.key]: op.value } };
    case "rule": {
      if (d.rules.some((r) => r[0] === op.keyword && r[1] === op.category)) return d;
      const rules = [...d.rules, [op.keyword, op.category]];
      return { ...d, rules, tx: hideIgnored(recategorizeTx(d.tx, null, "", cleanName(op.keyword), rules)) };
    }
    case "rule_update": {
      const old = d.rules.find((r) => r[2] === op.id);
      if (!old) return d;
      const kw = cleanName(op.keyword), cat = cleanName(op.category);
      if (!kw || !cat) return d;
      const rules = d.rules.map((r) => (r[2] === op.id ? [kw, cat, op.id] : r));
      return { ...d, rules, tx: hideIgnored(recategorizeTx(d.tx, old[0], old[1], kw, rules)) };
    }
    case "rule_delete": {
      const old = d.rules.find((r) => r[2] === op.id);
      if (!old) return d;
      const rules = d.rules.filter((r) => r[2] !== op.id);
      return { ...d, rules, tx: hideIgnored(recategorizeTx(d.tx, old[0], old[1], null, rules)) };
    }
    case "category_add": {
      const name = cleanName(op.name);
      const parent = cleanName(op.parent ?? "");
      if (!name) return d;
      const nextCats = cats.some((c) => norm(c) === norm(name)) ? cats : [...cats, name];
      const nextParents = { ...parents };
      if (parent && canBeChildOf(d, name, parent)) nextParents[name] = parent;
      return { ...d, categories: nextCats, parents: nextParents };
    }
    case "category_move": {
      const name = cleanName(op.name), parent = cleanName(op.parent);
      if (!name) return d;
      const nextParents = { ...parents };
      if (!parent) {
        delete nextParents[name];
      } else {
        if (!canBeChildOf(d, name, parent)) return d;
        nextParents[name] = parent;
      }
      return { ...d, parents: nextParents };
    }
    case "category_rename": {
      const from = cleanName(op.from), to = cleanName(op.to);
      if (!to || from === to) return d;
      const nextParents: Record<string, string> = {};
      for (const [k, v] of Object.entries(parents)) {
        if (k === from) continue;
        nextParents[k] = v === from ? to : v;
      }
      if (parents[from]) nextParents[to] = parents[from];
      return {
        ...d,
        categories: [...new Set([...cats.filter((c) => c !== from), to])],
        parents: nextParents,
        tx: d.tx.map((t) => (t.category === from ? { ...t, category: to } : t)),
        rules: d.rules.map((r) => (r[1] === from ? [r[0], to, r[2]] : r)),
        budgets: d.budgets.map((r) => (r[0] === from ? [to, r[1]] : r)),
      };
    }
    case "category_delete": {
      const name = cleanName(op.name);
      const gone = new Set([name, ...Object.entries(parents).filter(([, v]) => v === name).map(([k]) => k)]);
      const nextParents: Record<string, string> = {};
      for (const [k, v] of Object.entries(parents)) if (!gone.has(k) && !gone.has(v)) nextParents[k] = v;
      return {
        ...d,
        categories: cats.filter((c) => !gone.has(c)),
        parents: nextParents,
        tx: d.tx.map((t) => (gone.has(t.category) ? { ...t, category: "" } : t)),
        rules: d.rules.filter((r) => !gone.has(r[1])),
        budgets: d.budgets.filter((r) => !gone.has(r[0])),
      };
    }
  }
}

export function daysInMonth(key: string): number {
  const m = +key.slice(5);
  return m <= 6 ? 31 : m <= 11 ? 30 : 29;
}

// تراکنش‌های احتمالاً تکراری: مبلغ و نوع یکسان و کمتر از ۵ دقیقه فاصله
export function findDuplicates(tx: Tx[]): Set<string> {
  const mins = (t: Tx) => {
    const [h, m] = (t.time || "0:0").split(":").map(Number);
    return h * 60 + m;
  };
  const out = new Set<string>();
  for (let i = 0; i < tx.length; i++)
    for (let j = i + 1; j < tx.length; j++) {
      const a = tx[i];
      const b = tx[j];
      if (a.total > 0 && a.date === b.date && a.type === b.type && a.total === b.total && Math.abs(mins(a) - mins(b)) <= 5) {
        out.add(a.id);
        out.add(b.id);
      }
    }
  return out;
}

// پیش‌بینی: هزینه‌ی تا امروز تقسیم بر روزهای گذشته، ضربدر روزهای ماه
export function forecastSpend(d: Data, month: string, today: string): number | null {
  if (monthOf(today) !== month) return null;
  const elapsed = +today.slice(8);
  if (!elapsed) return null;
  const spent = sumOf(inMonth(d, month, "برداشت"));
  return Math.round((spent / elapsed) * daysInMonth(month));
}

// هزینه و درآمد ۱۲ ماه سال جاری
export function yearSummary(d: Data, month: string) {
  const y = month.slice(0, 4);
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${y}.${String(i + 1).padStart(2, "0")}`;
    return { key, out: sumOf(inMonth(d, key, "برداشت")), inc: sumOf(inMonth(d, key, "واریز")) };
  });
}

// دسته‌هایی که از ۸۰٪ سقف بودجه‌شان گذشته‌اند
export function budgetAlerts(d: Data, month: string): { category: string; spent: number; limit: number }[] {
  const spent = spentWithParents(d, inMonth(d, month, "برداشت"));
  return d.budgets
    .map((r) => ({ category: r[0], spent: spent[r[0]] || 0, limit: +r[1] || 0 }))
    .filter((x) => x.limit > 0 && x.spent >= x.limit * 0.8)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);
}
