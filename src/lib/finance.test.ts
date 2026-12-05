import assert from "node:assert/strict";
import { EMPTY, addMonths, applyOp, balanceOf, budgetAlerts, categorize, categoriesOf, findDuplicates, forecastSpend, parseAmount, yearSummary, type Data, type Tx } from "./finance";

const mk = (o: Partial<Tx>): Tx => ({
  id: "", date: "1405.08.10", time: "10:00", type: "برداشت", subtype: "", total: 100, amount: 100,
  rand: 0, balance: 0, account: "", title: "", source: "sms", category: "", ...o,
});

assert.equal(addMonths("1405.01", -1), "1404.12");
assert.equal(addMonths("1405.12", 1), "1406.01");
assert.equal(parseAmount("۱٬۲۳۴٬۰۰۰ تومان"), 1234000);
assert.equal(categorize("خرید از سوپر مارکت", [["سوپر", "خوراک"]]), "خوراک");
assert.equal(categorize("نامشخص", [["سوپر", "خوراک"]]), "");

assert.equal(balanceOf(EMPTY), null);
assert.equal(balanceOf({ ...EMPTY, balance: { value: 7969608, at: "1405.08.30 13:17" } }), 7969608);

let d: Data = applyOp(EMPTY, { action: "add", t: { id: "a", date: "1405.08.30", time: "11:00", type: "برداشت", amount: 300, account: "", title: "", category: "" } });
assert.equal(d.tx.length, 1);
d = applyOp(d, { action: "update", id: "a", title: "نان", category: "خوراک" });
assert.equal(d.tx.find((t) => t.id === "a")?.title, "نان");
d = applyOp(d, { action: "delete", id: "a" });
assert.equal(d.tx.length, 0);
d = applyOp(d, { action: "budget", category: "خوراک", amount: 500 });
d = applyOp(d, { action: "budget", category: "خوراک", amount: 600 });
assert.deepEqual(d.budgets, [["خوراک", "600"]]);

// دسته‌ها: افزودن، تکرار، ویرایش، حذف
let c: Data = applyOp(EMPTY, { action: "category_add", name: "تفریح" });
assert.deepEqual(categoriesOf(c), ["تفریح"]);
c = applyOp(c, { action: "category_add", name: "تفریح\u200C" });
assert.equal(categoriesOf(c).length, 1, "نسخه‌ی ظاهراً یکسان نباید دوباره اضافه شود");

// قانون تکراری نباید دوباره اضافه شود
c = applyOp(c, { action: "rule", keyword: "سینما", category: "تفریح" });
c = applyOp(c, { action: "rule", keyword: "سینما", category: "تفریح" });
assert.equal(c.rules.length, 1);

c = applyOp(c, { action: "category_rename", from: "تفریح", to: "سرگرمی" });
assert.deepEqual(c.rules, [["سینما", "سرگرمی"]]);
assert.deepEqual(c.categories, ["سرگرمی"]);
c = applyOp(c, { action: "category_delete", name: "سرگرمی" });
assert.equal(c.rules.length, 0);
assert.equal(categoriesOf(c).length, 0);

// دسته‌ی یکسان از منابع مختلف یک بار نشان داده شود
assert.equal(categoriesOf({ ...EMPTY, categories: ["خوراک"], budgets: [["خوراک\u200C", "100"]] }).length, 1);

const dupe = findDuplicates([mk({ id: "x", time: "10:00", total: 500 }), mk({ id: "y", time: "10:03", total: 500 }), mk({ id: "z", time: "10:03", total: 900 })]);
assert.ok(dupe.has("x") && dupe.has("y") && !dupe.has("z"));

const d2: Data = { ...EMPTY, tx: [mk({ total: 3000 })] };
assert.equal(forecastSpend(d2, "1405.08", "1405.08.10"), 9000);
assert.equal(forecastSpend(d2, "1405.08", "1405.09.01"), null);

const d3: Data = { ...EMPTY, budgets: [["خوراک", "1000"]], tx: [mk({ category: "خوراک", total: 850 })] };
assert.equal(budgetAlerts(d3, "1405.08").length, 1);
assert.equal(yearSummary(d3, "1405.08").length, 12);

console.log("finance tests passed");
