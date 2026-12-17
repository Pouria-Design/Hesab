import { byMain, cleanName, inMonth, mainOf, sumOf, type Data } from "./finance";

export interface FlowNode { id: string; label: string; col: number; value: number; color: string }
export interface FlowLink { source: string; target: string; value: number; color: string }
export interface Flow { nodes: FlowNode[]; links: FlowLink[] }
export interface PlacedNode extends FlowNode { x: number; y: number; h: number }
export interface PlacedLink extends FlowLink { sx: number; tx: number; y0: number; y1: number; h: number }

const COLORS = ["#465fff", "#12b76a", "#f79009", "#f04438", "#7a5af8", "#06aed4", "#ee46bc", "#16b364", "#fdb022", "#667085"];
const MAX_MAINS = 8;
const REST = "__rest__";

// ستون ۰: درآمد و موجودی ← ستون ۱: کل ← ستون ۲: دسته‌های اصلی و پس‌انداز ← ستون ۳: زیردسته‌ها
export function buildFlow(d: Data, month: string): Flow {
  const exps = inMonth(d, month, "برداشت");
  const income = sumOf(inMonth(d, month, "واریز"));
  const total = sumOf(exps);
  const pool = Math.max(total, income);
  const fromBalance = Math.max(0, total - income);
  const saved = Math.max(0, pool - total);
  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];
  const addNode = (n: FlowNode) => {
    if (n.value <= 0) return false;
    nodes.push(n);
    return true;
  };

  if (!addNode({ id: "pool", label: "کل", col: 1, value: pool, color: "#465fff" })) return { nodes: [], links: [] };
  if (addNode({ id: "income", label: "درآمد", col: 0, value: income, color: "#12b76a" }))
    links.push({ source: "income", target: "pool", value: income, color: "#12b76a" });
  if (addNode({ id: "balance", label: "از موجودی", col: 0, value: fromBalance, color: "#06aed4" }))
    links.push({ source: "balance", target: "pool", value: fromBalance, color: "#06aed4" });

  const mains = Object.entries(byMain(d, exps)).sort((a, b) => b[1] - a[1]) as [string, number][];
  const shown: { key: string; label: string; value: number }[] = mains.slice(0, MAX_MAINS).map(([k, v]) => ({ key: k, label: k, value: v }));
  const rest = mains.slice(MAX_MAINS).reduce((a, [, v]) => a + v, 0);
  if (rest > 0) shown.push({ key: REST, label: "سایر", value: rest });

  // زیردسته‌ها هر دسته‌ی اصلی؛ اگر خرج مستقیم روی دسته‌ی اصلی باشد، به‌عنوان «مستقیم» جدا می‌شود
  const subMap = new Map<string, Map<string, number>>();
  for (const t of exps) {
    const leaf = cleanName(t.category || "");
    const main = leaf ? mainOf(d, leaf) : "نامشخص";
    const sub = leaf && leaf !== main ? leaf : `${main} (مستقیم)`;
    const m = subMap.get(main) ?? new Map<string, number>();
    m.set(sub, (m.get(sub) ?? 0) + t.total);
    subMap.set(main, m);
  }

  shown.forEach((m, i) => {
    const color = COLORS[i % COLORS.length];
    const id = `m:${m.key}`;
    if (!addNode({ id, label: m.label, col: 2, value: m.value, color })) return;
    links.push({ source: "pool", target: id, value: m.value, color });
    if (m.key === REST) return;
    const subs = [...(subMap.get(m.key) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]);
    for (const [name, v] of subs) {
      const sid = `s:${m.key}:${name}`;
      if (addNode({ id: sid, label: name, col: 3, value: v, color })) links.push({ source: id, target: sid, value: v, color });
    }
  });

  if (addNode({ id: "saved", label: "پس‌انداز", col: 2, value: saved, color: "#12b76a" }))
    links.push({ source: "pool", target: "saved", value: saved, color: "#12b76a" });

  return { nodes, links };
}

// محاسبه‌ی مختصات: هر ستون عمودی وسط قرار می‌گیرد و مقیاس همه‌ی ستون‌ها یکسان است
export function layout(flow: Flow, W: number, H: number, nodeW = 14, gap = 12): { nodes: PlacedNode[]; links: PlacedLink[] } | null {
  if (!flow.nodes.length) return null;
  // جای برچسب‌ها: ستون اول برچسبش سمت چپ است و ستون آخر سمت راست
  const X0 = 190;
  const X3 = W - 250;
  const colX = (c: number) => X0 + (c * (X3 - X0)) / 3;
  const perCol = [0, 1, 2, 3].map((c) => flow.nodes.filter((n) => n.col === c));
  const scale = Math.min(
    ...perCol.filter((ns) => ns.length).map((ns) => (H - gap * (ns.length - 1)) / ns.reduce((a, n) => a + n.value, 0))
  );
  const nodes: PlacedNode[] = [];
  perCol.forEach((ns, c) => {
    const hs = ns.map((n) => n.value * scale);
    let y = (H - (hs.reduce((a, h) => a + h, 0) + gap * (ns.length - 1))) / 2;
    ns.forEach((n, i) => {
      nodes.push({ ...n, x: colX(c), y, h: hs[i] });
      y += hs[i] + gap;
    });
  });
  const byId = new Map(nodes.map((n) => [n.id, n] as const));
  const outC = new Map<string, number>();
  const inC = new Map<string, number>();
  const links: PlacedLink[] = [];
  for (const l of flow.links) {
    const s = byId.get(l.source);
    const t = byId.get(l.target);
    if (!s || !t) continue;
    const h = l.value * scale;
    const y0 = s.y + (outC.get(s.id) ?? 0);
    const y1 = t.y + (inC.get(t.id) ?? 0);
    outC.set(s.id, (outC.get(s.id) ?? 0) + h);
    inC.set(t.id, (inC.get(t.id) ?? 0) + h);
    links.push({ ...l, sx: s.x + nodeW, tx: t.x, y0, y1, h });
  }
  return { nodes, links };
}
