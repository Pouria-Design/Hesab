import assert from "node:assert/strict";
import {
  EMPTY, IGNORE_CAT, addMonths, applyOp, balanceOf, budgetAlerts, byMain, categorize, categoriesOf, findDuplicates,
  forecastSpend, mainNames, parseAmount, spentWithParents, subsOf, yearSummary, type Data, type Tx,
} from "./finance";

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

// دسته‌ها و زیردسته‌ها
let c: Data = applyOp(EMPTY, { action: "category_add", name: "خوراک" });
c = applyOp(c, { action: "category_add", name: "نان", parent: "خوراک" });
c = applyOp(c, { action: "category_add", name: "لبنیات", parent: "خوراک" });
assert.deepEqual(mainNames(c), ["خوراک"]);
assert.deepEqual(subsOf(c, "خوراک").sort(), ["لبنیات", "نان"]);
c = applyOp(c, { action: "category_add", name: "کیک", parent: "نان" });
assert.equal(c.parents["کیک"], undefined, "بیش از دو سطح مجاز نیست");
c = applyOp(c, { action: "category_add", name: "تفریح" });
c = applyOp(c, { action: "category_move", name: "لبنیات", parent: "تفریح" });
assert.equal(c.parents["لبنیات"], "تفریح");
c = applyOp(c, { action: "category_rename", from: "خوراک", to: "غذا" });
assert.equal(c.parents["نان"], "غذا", "تغییر نام دسته‌ی اصلی، زیردسته‌ها را هم عوض کند");
c = applyOp(c, { action: "category_delete", name: "غذا" });
assert.equal(c.parents["نان"], undefined, "حذف دسته‌ی اصلی، زیردسته‌ها را هم حذف کند");
assert.ok(!categoriesOf(c).includes("نان"));

// تجمیع خرج در دسته‌ی اصلی
const sp: Data = {
  ...EMPTY,
  parents: { نان: "خوراک" },
  categories: ["خوراک", "نان"],
  budgets: [["خوراک", "1000"]],
  tx: [mk({ category: "نان", total: 600 }), mk({ category: "خوراک", total: 300 })],
};
assert.deepEqual(byMain(sp, sp.tx), { خوراک: 900 });
const sw = spentWithParents(sp, sp.tx);
assert.equal(sw["خوراک"], 900);
assert.equal(sw["نان"], 600);
assert.equal(budgetAlerts(sp, "1405.08").length, 1, "900 از ۱۰۰۰ بیشتر از ۸۰٪ است");

// دسته‌ی ظاهراً یکسان فقط یک بار
assert.equal(categoriesOf({ ...EMPTY, categories: ["خوراک"], budgets: [["خوراک\u200C", "100"]] }).length, 1);

// قانون تکراری نباید دوباره اضافه شود
let r: Data = applyOp(EMPTY, { action: "rule", keyword: "سینما", category: "تفریح" });
r = applyOp(r, { action: "rule", keyword: "سینما", category: "تفریح" });
assert.equal(r.rules.length, 1);

const dupe = findDuplicates([mk({ id: "x", time: "10:00", total: 500 }), mk({ id: "y", time: "10:03", total: 500 }), mk({ id: "z", time: "10:03", total: 900 })]);
assert.ok(dupe.has("x") && dupe.has("y") && !dupe.has("z"));

const d2: Data = { ...EMPTY, tx: [mk({ total: 3000 })] };
assert.equal(forecastSpend(d2, "1405.08", "1405.08.10"), 9000);
assert.equal(forecastSpend(d2, "1405.08", "1405.09.01"), null);
assert.equal(yearSummary(sp, "1405.08").length, 12);

// ویرایش و حذف قانون: تراکنش‌های قبلی دوباره دسته‌بندی شوند؛ دسته‌ی دستی دست نخورد
const base: Data = {
  ...EMPTY,
  rules: [["سوپر", "خوراک", "1"]],
  tx: [
    mk({ id: "t1", title: "خرید از سوپر", category: "خوراک" }),
    mk({ id: "t2", title: "سوپر پاساژ", category: "دستی" }),
    mk({ id: "t3", title: "خرید نان", category: "" }),
  ],
};
const upd = applyOp(base, { action: "rule_update", id: "1", keyword: "نان", category: "خوراک" });
assert.equal(upd.tx.find((t) => t.id === "t1")!.category, "", "تراکنش قدیمی بدون قانون جدید باید بی‌دسته شود");
assert.equal(upd.tx.find((t) => t.id === "t2")!.category, "دستی", "دسته‌ی دستی نباید تغییر کند");
assert.equal(upd.tx.find((t) => t.id === "t3")!.category, "خوراک", "تراکنش بی‌دسته با قانون جدید باید دسته بگیرد");
const del = applyOp(base, { action: "rule_delete", id: "1" });
assert.equal(del.rules.length, 0);
assert.equal(del.tx.find((t) => t.id === "t1")!.category, "");
assert.equal(del.tx.find((t) => t.id === "t2")!.category, "دستی");

// کلیدواژه‌ی نادیده: تراکنش‌ها از همه‌جا حذف شوند
const ign: Data = { ...EMPTY, tx: [mk({ id: "p", title: "انتقال موقت" }), mk({ id: "q", title: "خرید نان", category: "خوراک" })] };
const ig = applyOp(ign, { action: "rule", keyword: "موقت", category: IGNORE_CAT });
assert.equal(ig.tx.length, 1, "تراکنش نادیده باید حذف شود");
assert.ok(!categoriesOf(ig).includes(IGNORE_CAT));

console.log("finance tests passed");
