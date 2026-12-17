"use client";

import { useFinance } from "@/context/finance-context";
import { useTheme } from "@/context/theme-context";
import {
  IGNORE_CAT, addMonths, byCategory, byMain, categoriesOf, categorize, cleanName, faNum, inMonth, mainNames, subsOf, sumOf, toFaDigits, toFaMoney,
} from "@/lib/finance";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import { Fragment, useState } from "react";
import { Chip, MonthNav, PALETTE, btnPri, btnSec, card, input, muted, pageTitle } from "./ui";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });
const small = "h-9 px-3 text-xs";
const catLabel = (c: string) => (c === IGNORE_CAT ? "نادیده (حذف از حساب‌ها)" : c);

export default function CategoriesView() {
  const { data, month, shift, write } = useFinance();
  const { theme } = useTheme();
  const [note, setNote] = useState("");
  const [newMain, setNewMain] = useState("");
  const [subDraft, setSubDraft] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<{ name: string; draft: string } | null>(null);
  const [kw, setKw] = useState("");
  const [kc, setKc] = useState("");
  const [editRule, setEditRule] = useState<string | null>(null);
  const [rkw, setRkw] = useState("");
  const [rcat, setRcat] = useState("");
  const [kIgnore, setKIgnore] = useState(false);
  const [rIgnore, setRIgnore] = useState(false);

  if (!month) return null;

  const dark = theme === "dark";
  const expenses = inMonth(data, month, "برداشت");
  const total = sumOf(expenses);
  const mainTotals = byMain(data, expenses);
  const leafTotals = byCategory(expenses);
  const prevMain = byMain(data, inMonth(data, addMonths(month, -1), "برداشت"));
  const mains = (Object.entries(mainTotals) as [string, number][]).sort((a, b) => b[1] - a[1]);
  const structure = mainNames(data);
  const cats = categoriesOf(data);
  // دسته‌هایی که برایشان کلیدواژه ثبت شده و می‌توان زیردسته‌ی یک دسته‌ی اصلی‌شان کرد
  const ruleCats = [...new Set(data.rules.map((r) => cleanName(r[1])))].filter((c) => c && c !== IGNORE_CAT);
  const pickable = (main: string) =>
    ruleCats.filter((c) => c !== main && subsOf(data, c).length === 0 && subsOf(data, main).indexOf(c) === -1);
  const plan = data.tx
    .filter((t) => t.title && !t.category)
    .map((t) => ({ t, cat: categorize(t.title, data.rules) }))
    .filter((x) => x.cat);

  const applyAll = () => {
    plan.forEach(({ t, cat }) => write({ action: "update", id: t.id, title: t.title, category: cat }));
    setNote(`${toFaDigits(String(plan.length))} تراکنش دسته‌بندی شد`);
  };

  const addMain = () => {
    const n = cleanName(newMain);
    if (!n) return;
    write({ action: "category_add", name: n });
    setNewMain("");
  };

  const addSub = (main: string) => {
    const n = cleanName(subDraft[main] ?? "");
    if (!n) return;
    write({ action: "category_add", name: n, parent: main });
    setSubDraft({ ...subDraft, [main]: "" });
  };

  const saveRename = () => {
    if (!renaming) return;
    const to = cleanName(renaming.draft);
    if (to && to !== renaming.name) write({ action: "category_rename", from: renaming.name, to });
    setRenaming(null);
  };

  const removeCat = (name: string) => {
    const kids = subsOf(data, name).length;
    const extra = kids ? ` ${toFaDigits(String(kids))} زیردسته هم حذف می‌شوند.` : "";
    if (confirm(`«${name}» حذف شود؟${extra} تراکنش‌هایش بی‌دسته می‌شوند و قانون‌ها و بودجه‌هایشان پاک می‌شوند.`)) {
      write({ action: "category_delete", name });
    }
  };

  const moveSub = (name: string, parent: string) => write({ action: "category_move", name, parent });

  const startRuleEdit = (r: string[]) => {
    setEditRule(r[2] ?? null);
    setRkw(r[0]);
    setRcat(r[1] === IGNORE_CAT ? "" : r[1]);
    setRIgnore(r[1] === IGNORE_CAT);
  };
  const saveRule = () => {
    const k = cleanName(rkw), c = rIgnore ? IGNORE_CAT : cleanName(rcat);
    if (editRule && k && c) write({ action: "rule_update", id: editRule, keyword: k, category: c });
    setEditRule(null);
  };
  const removeRule = (id: string, k: string) => {
    if (confirm(`قانون «${k}» حذف شود؟ تراکنش‌های مرتبط دوباره دسته‌بندی می‌شوند.`)) write({ action: "rule_delete", id });
  };
  const addRule = () => {
    const cat = kIgnore ? IGNORE_CAT : cleanName(kc);
    if (!kw.trim() || !cat) return;
    write({ action: "rule", keyword: kw.trim(), category: cat });
    setKw("");
    setKc("");
    setKIgnore(false);
  };

  const donut: ApexOptions = {
    chart: { type: "donut", background: "transparent", fontFamily: "inherit" },
    labels: mains.map(([k]) => k),
    colors: mains.map((_, i) => PALETTE[i % PALETTE.length]),
    dataLabels: { enabled: false },
    legend: { show: false },
    stroke: { colors: [dark ? "#101828" : "#ffffff"], width: 2 },
    plotOptions: { pie: { donut: { size: "70%" } } },
    tooltip: { y: { formatter: (v: number) => toFaMoney(v) } },
    theme: { mode: dark ? "dark" : "light" },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={pageTitle}>دسته‌بندی‌ها</h1>
        <MonthNav month={month} shift={shift} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className={`${card} lg:col-span-2`}>
          <h2 className="mb-2 text-base font-medium text-gray-900 dark:text-white">سهم هر دسته‌ی اصلی</h2>
          {mains.length ? (
            <Chart type="donut" height={280} options={donut} series={mains.map(([, v]) => v)} />
          ) : (
            <p className={muted}>هزینه‌ای برای این ماه ثبت نشده.</p>
          )}
          <div className="mt-2 text-center">
            <div className={muted}>جمع هزینه</div>
            <div className="text-lg font-semibold text-gray-900 dark:text-white">{toFaMoney(total)}</div>
          </div>
        </div>

        <div className={`${card} lg:col-span-3`}>
          <h2 className="mb-3 text-base font-medium text-gray-900 dark:text-white">جزئیات دسته‌ها</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400">
                  <th className="px-3 py-2 text-start font-medium">دسته</th>
                  <th className="px-3 py-2 text-start font-medium whitespace-nowrap">مبلغ</th>
                  <th className="px-3 py-2 text-start font-medium">درصد</th>
                  <th className="px-3 py-2 text-start font-medium whitespace-nowrap">نسبت به ماه قبل</th>
                </tr>
              </thead>
              <tbody>
                {mains.map(([m, v], i) => {
                  const pct = total ? Math.round((v / total) * 100) : 0;
                  const p = prevMain[m] || 0;
                  const diff = p ? Math.round(((v - p) / p) * 100) : null;
                  return (
                    <Fragment key={m}>
                      <tr key={m} className="border-t border-gray-100 dark:border-gray-800">
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
                            <span className="font-medium text-gray-800 dark:text-white/90">{m}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-gray-800 dark:text-white/90">{faNum(v)}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: PALETTE[i % PALETTE.length] }} />
                            </div>
                            <span className="text-gray-500 dark:text-gray-400">{toFaDigits(String(pct))}٪</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {diff === null ? (
                            <span className={muted}>—</span>
                          ) : diff > 0 ? (
                            <span className="text-red-500">↑ {toFaDigits(String(diff))}٪</span>
                          ) : (
                            <span className="text-green-600 dark:text-green-400">↓ {toFaDigits(String(-diff))}٪</span>
                          )}
                        </td>
                      </tr>
                      {subsOf(data, m).map((s) => (
                        <tr key={`${m}-${s}`} className="text-gray-600 dark:text-gray-300">
                          <td className="px-3 py-2 pr-8">— {s}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{faNum(leafTotals[s] || 0)}</td>
                          <td className="px-3 py-2 text-gray-500 dark:text-gray-400">{total ? toFaDigits(String(Math.round(((leafTotals[s] || 0) / total) * 100))) : "۰"}٪</td>
                          <td />
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {!mains.length && <p className={`${muted} py-6 text-center`}>هزینه‌ای برای این ماه نیست.</p>}
          </div>
        </div>
      </div>

      <div className={`${card} space-y-5`}>
        <div>
          <h2 className="text-base font-medium text-gray-900 dark:text-white">ساختار دسته‌ها</h2>
          <p className={muted}>
            هر دسته‌ی اصلی می‌تواند چند زیردسته داشته باشد. کلیدواژه‌ها و بودجه روی زیردسته تعریف می‌شوند و جمعشان در دسته‌ی اصلی دیده می‌شود. فقط دو سطح مجاز است.
          </p>
        </div>

        {structure.map((m) => (
          <div key={m} className="space-y-2 border-b border-gray-100 pb-4 last:border-0 dark:border-gray-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {renaming?.name === m ? (
                <div className="flex gap-2">
                  <input className={`${input} max-w-xs`} value={renaming.draft} onChange={(e) => setRenaming({ name: m, draft: e.target.value })} />
                  <button type="button" onClick={saveRename} className={`${btnPri} ${small}`}>ذخیره</button>
                  <button type="button" onClick={() => setRenaming(null)} className={`${btnSec} ${small}`}>انصراف</button>
                </div>
              ) : (
                <span className="font-medium text-gray-900 dark:text-white">{m}</span>
              )}
              {renaming?.name !== m && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setRenaming({ name: m, draft: m })} className={`${btnSec} ${small}`}>تغییر نام</button>
                  <button type="button" onClick={() => removeCat(m)} className={`${btnSec} ${small} text-red-500`}>حذف</button>
                </div>
              )}
            </div>

            {subsOf(data, m).map((s) => (
              <div key={s} className="flex flex-wrap items-center justify-between gap-2 pr-6 text-sm">
                {renaming?.name === s ? (
                  <div className="flex gap-2">
                    <input className={`${input} max-w-xs`} value={renaming.draft} onChange={(e) => setRenaming({ name: s, draft: e.target.value })} />
                    <button type="button" onClick={saveRename} className={`${btnPri} ${small}`}>ذخیره</button>
                    <button type="button" onClick={() => setRenaming(null)} className={`${btnSec} ${small}`}>انصراف</button>
                  </div>
                ) : (
                  <span className="text-gray-800 dark:text-white/90">— {s} <span className={muted}>({toFaDigits(String(data.tx.filter((t) => t.category === s).length))} تراکنش)</span></span>
                )}
                {renaming?.name !== s && (
                  <div className="flex flex-wrap gap-2">
                    <select
                      className={`${input} h-9 w-auto text-xs`}
                      value=""
                      onChange={(e) => e.target.value !== undefined && moveSub(s, e.target.value)}
                    >
                      <option value="" disabled>جابه‌جایی به…</option>
                      <option value="">تبدیل به دسته‌ی اصلی</option>
                      {structure.filter((x) => x !== m && subsOf(data, x).length === 0).map((x) => (
                        <option key={x} value={x}>{x}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setRenaming({ name: s, draft: s })} className={`${btnSec} ${small}`}>تغییر نام</button>
                    <button type="button" onClick={() => removeCat(s)} className={`${btnSec} ${small} text-red-500`}>حذف</button>
                  </div>
                )}
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pr-6">
              <input
                className={`${input} h-9 w-auto min-w-44 text-xs`}
                placeholder="نام زیردسته‌ی جدید"
                value={subDraft[m] ?? ""}
                onChange={(e) => setSubDraft({ ...subDraft, [m]: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addSub(m);
                }}
              />
              <button type="button" onClick={() => addSub(m)} className={`${btnSec} ${small}`}>افزودن</button>
              {pickable(m).length > 0 && (
                <select
                  className={`${input} h-9 w-auto min-w-52 text-xs`}
                  value=""
                  onChange={(e) => {
                    if (e.target.value) moveSub(e.target.value, m);
                  }}
                >
                  <option value="" disabled>یا از دسته‌های دارای کلیدواژه انتخاب کن…</option>
                  {pickable(m).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
        ))}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
          <input className={input} placeholder="دسته‌ی اصلی جدید" value={newMain} onChange={(e) => setNewMain(e.target.value)} />
          <button type="button" onClick={addMain} className={btnPri}>افزودن دسته‌ی اصلی</button>
        </div>
      </div>

      <div className={`${card} space-y-4`}>
        <div>
          <h2 className="text-base font-medium text-gray-900 dark:text-white">قوانین دسته‌بندی خودکار</h2>
          <p className={muted}>اگر کلیدواژه داخل عنوان تراکنش باشد، تراکنش در زیردسته‌ی مربوطه قرار می‌گیرد. ویرایش یا حذف قانون، تراکنش‌های قبلی را هم دوباره دسته‌بندی می‌کند.</p>
        </div>

        {plan.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 p-3 dark:bg-brand-500/15">
            <span className="text-sm text-gray-800 dark:text-white/90">
              {toFaDigits(String(plan.length))} تراکنش بدون دسته با قوانین فعلی قابل دسته‌بندی است
            </span>
            <button type="button" onClick={applyAll} className={btnPri}>اعمال قوانین</button>
          </div>
        )}
        {note && <p className={muted}>{note}</p>}

        {data.rules.map((r, i) =>
          editRule !== null && editRule === r[2] ? (
            <div key={`edit-${i}`} className="grid grid-cols-1 gap-2 border-b border-gray-100 py-2 sm:grid-cols-[1fr_1fr_auto_auto] dark:border-gray-800">
              <input className={input} value={rkw} onChange={(e) => setRkw(e.target.value)} placeholder="کلیدواژه" />
              <div className="flex flex-col gap-2">
                <input className={input} list="cats" value={rcat} disabled={rIgnore} onChange={(e) => setRcat(e.target.value)} placeholder="دسته (تایپ کن یا انتخاب کن)" />
                <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                  <input type="checkbox" checked={rIgnore} onChange={(e) => setRIgnore(e.target.checked)} />
                  نادیده گرفتن (حذف از حساب‌ها)
                </label>
              </div>
              <button type="button" onClick={saveRule} className={`${btnPri} ${small}`}>ذخیره</button>
              <button type="button" onClick={() => setEditRule(null)} className={`${btnSec} ${small}`}>انصراف</button>
            </div>
          ) : (
            <div key={`${r[0]}-${r[1]}-${i}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 py-2 text-sm last:border-0 dark:border-gray-800">
              <span className="flex items-center gap-2 text-gray-800 dark:text-white/90">{r[0]} <Chip>{catLabel(r[1])}</Chip></span>
              <div className="flex gap-2">
                <button type="button" disabled={!r[2]} onClick={() => startRuleEdit(r)} className={`${btnSec} ${small} disabled:opacity-40`}>ویرایش</button>
                <button type="button" disabled={!r[2]} onClick={() => removeRule(r[2], r[0])} className={`${btnSec} ${small} text-red-500 disabled:opacity-40`}>حذف</button>
              </div>
            </div>
          )
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input className={input} placeholder="کلیدواژه" value={kw} onChange={(e) => setKw(e.target.value)} />
          <div className="flex flex-col gap-2">
            <input className={input} list="cats" placeholder="دسته (تایپ کن یا انتخاب کن)" value={kc} disabled={kIgnore} onChange={(e) => setKc(e.target.value)} />
            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
              <input type="checkbox" checked={kIgnore} onChange={(e) => setKIgnore(e.target.checked)} />
              نادیده گرفتن (حذف از حساب‌ها)
            </label>
          </div>
          <button type="button" onClick={addRule} className={btnPri}>افزودن قانون</button>
        </div>
      </div>
    </div>
  );
}
