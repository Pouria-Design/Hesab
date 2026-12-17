"use client";

import { useFinance } from "@/context/finance-context";
import { faNum } from "@/lib/finance";
import { buildFlow, layout, type PlacedLink } from "@/lib/flow";
import { useEffect, useState } from "react";
import { MonthNav, card, muted, pageTitle } from "./ui";

const W = 960;
const H = 520;

function ribbon(l: PlacedLink): string {
  const mx = (l.sx + l.tx) / 2;
  return `M${l.sx},${l.y0} C${mx},${l.y0} ${mx},${l.y1} ${l.tx},${l.y1} L${l.tx},${l.y1 + l.h} C${mx},${l.y1 + l.h} ${mx},${l.y0 + l.h} ${l.sx},${l.y0 + l.h} Z`;
}

export default function FlowView() {
  const { data, month, shift } = useFinance();
  const [shown, setShown] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  // با تغییر ماه یا داده، انیمیشن دوباره از ابتدا اجرا می‌شود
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
            از درآمد و موجودی شروع می‌شود و تا دسته‌ها و زیردسته‌ها ادامه می‌یابد. ضخامت هر جریان یعنی مبلغ آن. روی جریان‌ها بکش یا نگه دار تا مسیرش دیده شود.
          </p>
        </div>
        <MonthNav month={month} shift={shift} />
      </div>

      <div className={card}>
        {!L ? (
          <p className={`${muted} py-10 text-center`}>برای این ماه تراکنشی برای نمایش نیست.</p>
        ) : (
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full min-w-[760px]" role="img" aria-label="نمودار جریان مالی">
              <defs>
                <clipPath id="flow-reveal">
                  <rect x={0} y={0} height={H} width={shown ? W : 0} style={{ transition: "width 1.4s cubic-bezier(.2,.7,.2,1)" }} />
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
                      fillOpacity={dim ? 0.08 : 0.45}
                      onMouseEnter={() => setHover(l.target)}
                      onMouseLeave={() => setHover(null)}
                      style={{ transition: "fill-opacity .3s ease" }}
                    />
                  );
                })}
              </g>
              {L.nodes.map((n) => (
                <g key={n.id} style={{ opacity: shown ? 1 : 0, transition: "opacity .6s ease .7s" }}>
                  <rect x={n.x} y={n.y} width={14} height={Math.max(n.h, 2)} rx={3} fill={n.color} />
                  <text x={n.x + 20} y={n.y + Math.max(n.h, 2) / 2} dominantBaseline="middle" fontSize={12} className="fill-gray-800 dark:fill-gray-200">
                    {n.label} · {faNum(n.value)}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
