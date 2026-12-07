"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt, formatMinutes } from "@/lib/utils";

export function FocusChart({ data, goal }: { data: { day: string; minutes: number }[]; goal: number }) {
  const rows = data.map((d) => ({ ...d, label: fmt(d.day, "EEEEEE"), minutes: Math.round(d.minutes) }));
  const max = Math.max(goal, ...rows.map((r) => r.minutes));
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-fg)", fontSize: 13 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted-fg)", fontSize: 12 }} domain={[0, Math.ceil(max / 30) * 30 || 30]} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: "var(--card-muted)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { day: string; minutes: number };
              return (
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-pop">
                  <p className="font-medium">{fmt(p.day, "EEEE, dd/MM")}</p>
                  <p className="text-muted-fg">{formatMinutes(p.minutes)} tập trung</p>
                </div>
              );
            }}
          />
          {goal > 0 && <ReferenceLine y={goal} stroke="var(--warning)" strokeDasharray="4 4" label={{ value: "Mục tiêu", position: "insideTopRight", fill: "var(--muted-fg)", fontSize: 11 }} />}
          <Bar dataKey="minutes" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
