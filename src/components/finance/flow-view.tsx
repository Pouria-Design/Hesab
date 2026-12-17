"use client";

import { useFinance } from "@/context/finance-context";
import { faNum } from "@/lib/finance";
import { buildFlow, layout, type PlacedLink, type PlacedNode } from "@/lib/flow";
import { useEffect, useState } from "react";
import { MonthNav, card, muted, pageTitle } from "./ui";

const W = 1000;
const H = 560;
const NODE_W = 14;
const BOX_H = 40;
const CHAR_W = 7.4;
const MAX_NAME = 24;

interface Label {
  id: string;
  name: string;
  value: string;
  boxX: number;
  boxY: number;
  boxW: number;
  textX: number;
  anchor: "start" | "end";
}

function ribbon(l: PlacedLink): string {
  const mx = (l.sx + l.tx) / 2;
  return `M${l.sx},${l.y0} C${mx},${l.y0} ${mx},${l.y1} ${l.tx},${l.y1} L${l.tx},${l.y1 + l.h} C${mx},${l.y1 + l.h} ${mx},${l.y0 + l.h} ${l.sx},${l.y0 + l.h} Z`;
}

// برچسب هر گره: عنوان بالا و مبلغ زیرش، داخل یک جعبه‌ی سفید؛ برچسب‌های نزدیک هم پایین‌تر می‌روند
function makeLabels(nodes: PlacedNode[]): { items: Label[]; bottom: number } {
  const items: Label[] = [];
  let bottom = 0;
  for (let c = 0; c < 4; c++) {
    const ns = nodes.filter((n) => n.col === c).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    let prev = -Infinity;
    for (const n of ns) {
      const name = n.label.length > MAX_NAME ? `${n.label.slice(0, MAX_NAME - 1)}…` : n.label;
      const value = faNum(n.value);
      const boxW = Math.max(name.length, value.length) * CHAR_W + 18;
      const boxY = Math.max(n.y + n.h / 2 - BOX_H / 2, prev + 6);
      prev = boxY + BOX_H;
      bottom = Math.max(bottom, boxY + BOX_H);
      const left = c === 0;
      const boxX = left ? n.x - 12 - boxW : n.x + NODE_W + 10;
      items.push({
        id: n.id,
        name,
        value,
        boxX,
        boxY,
        boxW,
        textX: left ? boxX + boxW - 9 : boxX + 9,
        anchor: left ? "end" : "start",
      });
    }
  }
  return { items, bottom };
}

export default function FlowView() {
  const { data, month, shift } = useFinance();
  const [shown, setShown] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  // با تغییر ماه یا داده، انیمیشن دوباره از اول اجرا می‌شود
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
                  <svg
                    viewBox={`0 0 ${W} ${VH}`}
                    className="mx-auto w-full min-w-[820px] md:min-w-0"
                    role="img"
                    aria-label="نمودار جریان مالی"
                  >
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
                    {items.map((it) => (
                      <g key={`lbl-${it.id}`} style={{ opacity: shown ? 1 : 0, transition: "opacity .6s ease .8s" }}>
                        <rect x={it.boxX} y={it.boxY} width={it.boxW} height={BOX_H} rx={8} className="fill-white/95 stroke-gray-200 dark:fill-gray-900/95 dark:stroke-gray-700" strokeWidth={1} />
                        <text x={it.textX} y={it.boxY + 16} textAnchor={it.anchor} fontSize={13} fontWeight={600} className="fill-gray-900 dark:fill-gray-100">
                          {it.name}
                        </text>
                        <text x={it.textX} y={it.boxY + 32} textAnchor={it.anchor} fontSize={12} className="fill-gray-500 dark:fill-gray-400">
                          {it.value}
                        </text>
                      </g>
                    ))}
                  </svg>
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
