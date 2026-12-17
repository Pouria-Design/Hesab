import assert from "node:assert/strict";
import { EMPTY, type Data, type Tx } from "./finance";
import { buildFlow, layout } from "./flow";

const mk = (o: Partial<Tx>): Tx => ({
  id: "", date: "1405.08.10", time: "10:00", type: "برداشت", subtype: "", total: 100, amount: 100,
  rand: 0, balance: 0, account: "", title: "", source: "sms", category: "", ...o,
});

const d: Data = {
  ...EMPTY,
  parents: { نان: "خوراک" },
  categories: ["خوراک", "نان", "قبض"],
  tx: [
    mk({ id: "i", type: "واریز", total: 1000 }),
    mk({ id: "a", category: "نان", total: 600 }),
    mk({ id: "b", category: "خوراک", total: 300 }),
    mk({ id: "c", category: "قبض", total: 300 }),
  ],
};

const f = buildFlow(d, "1405.08");
const pool = f.nodes.find((n) => n.id === "pool")!;
assert.equal(pool.value, 1200, "کل = max(خرج، درآمد) = 1200");
assert.equal(f.nodes.find((n) => n.id === "balance")!.value, 200, "از موجودی = خرج - درآمد");
assert.equal(f.nodes.find((n) => n.id === "m:خوراک")!.value, 900, "دسته‌ی اصلی شامل زیردسته‌هایش است");
assert.equal(f.nodes.find((n) => n.id === "s:خوراک:نان")!.value, 600);
assert.equal(f.nodes.find((n) => n.id === "s:خوراک:خوراک (مستقیم)")!.value, 300, "خرج مستقیم جدا دیده شود");

// جریان‌های ورودی و خروجی کل باید با مقدار کل برابر باشند
const into = f.links.filter((l) => l.target === "pool").reduce((a, l) => a + l.value, 0);
const outOfPool = f.links.filter((l) => l.source === "pool").reduce((a, l) => a + l.value, 0);
assert.equal(into, pool.value);
assert.equal(outOfPool, pool.value);

// هر دسته‌ی اصلی: جریان ورودی = خروجی
for (const m of ["m:خوراک", "m:قبض"]) {
  const inM = f.links.filter((l) => l.target === m).reduce((a, l) => a + l.value, 0);
  const outM = f.links.filter((l) => l.source === m).reduce((a, l) => a + l.value, 0);
  assert.equal(inM, outM, m);
}

const L = layout(f, 960, 520);
assert.ok(L);
assert.ok(L!.nodes.every((n) => n.h > 0 && n.y >= 0));
assert.equal(layout({ nodes: [], links: [] }, 960, 520), null);

const empty = buildFlow({ ...EMPTY }, "1405.08");
assert.equal(empty.nodes.length, 0);

console.log("flow tests passed");
