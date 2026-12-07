"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatHoursShort, formatMinutes } from "@/lib/utils";

/** Bảng màu phân loại (đã kiểm tra mù màu & độ tương phản) */
export const CATEGORY_COLORS = ["#1F8A4C", "#2B6CD8", "#E2622B", "#9B59D0", "#B88600", "#D6409F"];
export const OTHER_COLOR = "#8A9A90";

const axisTick = { fill: "var(--muted-fg)", fontSize: 12 };

function Tip({ title, lines }: { title: string; lines: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-semibold">{title}</p>
      {lines.map((l) => (
        <p key={l.label} className="flex items-center gap-1.5 text-muted-fg">
          {l.color && <span className="size-2 rounded-full" style={{ background: l.color }} />}
          {l.label}: <span className="font-semibold text-fg">{l.value}</span>
        </p>
      ))}
    </div>
  );
}

export function TimeBars({ rows, height = 240 }: { rows: { label: string; title: string; minutes: number; highlight?: boolean }[]; height?: number }) {
  const max = Math.max(30, ...rows.map((r) => r.minutes));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} domain={[0, Math.ceil(max / 30) * 30]} allowDecimals={false} unit="p" width={52} />
          <Tooltip
            cursor={{ fill: "var(--card-muted)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { title: string; minutes: number };
              return <Tip title={p.title} lines={[{ label: "Tập trung", value: formatMinutes(p.minutes) }]} />;
            }}
          />
          <Bar dataKey="minutes" radius={[4, 4, 0, 0]} maxBarSize={32}>
            {rows.map((r) => (
              <Cell key={r.label + r.title} fill={r.highlight ? "#E2622B" : "var(--primary)"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendLines({ rows }: { rows: { label: string; current: number | null; previous: number | null; title: string; prevTitle: string }[] }) {
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} allowDecimals={false} unit="p" width={60} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof rows)[number];
              return (
                <Tip
                  title={p.title}
                  lines={[
                    ...(p.current != null ? [{ label: "Kỳ này (lũy kế)", value: formatMinutes(p.current), color: "#1F8A4C" }] : []),
                    ...(p.previous != null ? [{ label: `Kỳ trước · ${p.prevTitle}`, value: formatMinutes(p.previous), color: "#8A9A90" }] : []),
                  ]}
                />
              );
            }}
          />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, paddingTop: 4 }} formatter={(v) => <span className="text-muted-fg">{v}</span>} />
          <Line name="Kỳ trước" type="monotone" dataKey="previous" stroke="#8A9A90" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
          <Line name="Kỳ này" type="monotone" dataKey="current" stroke="#1F8A4C" strokeWidth={2.5} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ rows }: { rows: { name: string; minutes: number; color: string }[] }) {
  const total = rows.reduce((a, r) => a + r.minutes, 0);
  return (
    <div className="relative h-52 w-52 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="minutes" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={rows.length > 1 ? 2 : 0} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof rows)[number];
              return <Tip title={p.name} lines={[{ label: "Thời gian", value: `${formatMinutes(p.minutes)} (${Math.round((p.minutes / total) * 100)}%)`, color: p.color }]} />;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-2xl font-extrabold">{formatHoursShort(total)}</span>
        <span className="text-xs text-muted-fg">tổng</span>
      </div>
    </div>
  );
}
