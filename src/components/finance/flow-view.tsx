"use client";

import { useFinance } from "@/context/finance-context";
import { faNum } from "@/lib/finance";
import { buildFlow, layout, type PlacedLink, type PlacedNode } from "@/lib/flow";
import { useEffect, useState } from "react";
import { MonthNav, card, muted, pageTitle } from "./ui";

const W = 1000;
const H = 560;
const NODE_W = 14;
const LABEL_FS = 11.5; // اندازه‌ی متن در واحد نمودار؛ با عرض نمودار تنظیم می‌شود
const LABEL_H = 46; // فاصله‌ی عمودی برچسب‌ها در واحد نمودار

interface Label {
  id: string;
  name: string;
  value: string;
  top: number;
  left?: number;
  right?: number;
}

function ribbon(l: PlacedLink): string {
  const mx = (l.sx + l.tx) / 2;
  return `M${l.sx},${l.y0} C${mx},${l.y0} ${mx},${l.y1} ${l.tx},${l.y1} L${l.tx},${l.y1 + l.h} C${mx},${l.y1 + l.h} ${mx},${l.y0 + l.h} ${l.sx},${l.y0 + l.h} Z`;
}

// ستون اول: برچسب سمت چپ نود؛ بقیه: سمت راست نود. برچسب‌های نزدیک هم پایین‌تر چیده می‌شوند
function makeLabels(nodes: PlacedNode[]): { items: Label[]; bottom: number } {
  const items: Label[] = [];
  let bottom = 0;
  for (let c = 0; c < 4; c++) {
    const ns = nodes.filter((n) => n.col === c).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    let prev = -Infinity;
    for (const n of ns) {
      const center = n.y + n.h / 2;
      const top = Math.max(center - LABEL_H / 2, prev + 6);
      prev = top + LABEL_H;
      bottom = Math.max(bottom, top + LABEL_H);
      const base = { id: n.id, name: n.label, value: faNum(n.value), top };
      items.push(c === 0 ? { ...base, right: W - (n.x - 10) } : { ...base, left: n.x + NODE_W + 10 });
    }
  }
  return { items, bottom };
}

export default function FlowView() {
  const { data, month, shift } = useFinance();
  const [shown, setShown] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    setShown(false);
    const t = setTimeout(() => setShown(true), 60);
    return () => clearTimeout(t);
  }, [month, data.tx.length]);

  if (!month) return null;
  const L = layout(buildFlow(data, month), W, H);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={pageTitle}>جریان مالی</h1>
          <p className={muted}>
            از درآمد و موجودی شروع می‌شود و تا دسته‌ها و زیردسته‌ها ادامه می‌یابد. ضخامت هر جریان یعنی مبلغ آن (به تومان).
          </p>
        </div>
        <MonthNav month={month} shift={shift} />
      </div>

      <div className={card}>
        {!L ? (
          <p className={`${muted} py-10 text-center`}>برای این ماه تراکنشی برای نمایش نیست.</p>
        ) : (
          (() => {
            const { items, bottom } = makeLabels(L.nodes);
            const VH = Math.max(H, bottom + 16);
            return (
              <>
                <div className="overflow-x-auto">
                  <div className="relative mx-auto w-full min-w-[760px] md:min-w-0" style={{ containerType: "inline-size", aspectRatio: `${W} / ${VH}` }}>
                    <svg viewBox={`0 0 ${W} ${VH}`} className="absolute inset-0 h-full w-full" role="img" aria-label="نمودار جریان مالی">
                      <defs>
                        <clipPath id="flow-reveal">
                          <rect x={0} y={0} height={VH} width={shown ? W : 0} style={{ transition: "width 1.4s cubic-bezier(.2,.7,.2,1)" }} />
                        </clipPath>
                      </defs>
                      <g clipPath="url(#flow-reveal)">
                        {L.links.map((l, i) => {
                          const dim = hover !== null && hover !== l.source && hover !== l.target;
                          return (
                            <path
                              key={`${l.source}-${l.target}-${i}`}
                              d={ribbon(l)}
                              fill={l.color}
                              fillOpacity={dim ? 0.1 : 0.45}
                              onMouseEnter={() => setHover(l.target)}
                              onMouseLeave={() => setHover(null)}
                              style={{ transition: "fill-opacity .3s ease" }}
                            />
                          );
                        })}
                      </g>
                      {L.nodes.map((n) => (
                        <rect
                          key={`bar-${n.id}`}
                          x={n.x}
                          y={n.y}
                          width={NODE_W}
                          height={Math.max(n.h, 2)}
                          rx={3}
                          fill={n.color}
                          style={{ opacity: shown ? 1 : 0, transition: "opacity .5s ease .5s" }}
                        />
                      ))}
                    </svg>

                    {items.map((it) => (
                      <div
                        key={`lbl-${it.id}`}
                        className="pointer-events-none absolute whitespace-nowrap rounded-md bg-white/50 px-1.5 py-0.5 leading-tight dark:bg-gray-900/50"
                        style={{
                          top: `${(it.top / VH) * 100}%`,
                          ...(it.left !== undefined ? { left: `${(it.left / W) * 100}%` } : { right: `${((it.right ?? 0) / W) * 100}%` }),
                          fontSize: `${(LABEL_FS / W) * 100}cqw`,
                          textAlign: it.left !== undefined ? "start" : "end",
                          opacity: shown ? 1 : 0,
                          transition: "opacity .6s ease .8s",
                        }}
                      >
                        <div className="font-semibold text-gray-900 dark:text-gray-100">{it.name}</div>
                        <div className="text-gray-600 dark:text-gray-400">{it.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <p className={`${muted} mt-3 text-center md:hidden`}>در موبایل برای دیدن کامل، نمودار را به چپ و راست بکش.</p>
              </>
            );
          })()
        )}
      </div>
    </div>
  );
}
