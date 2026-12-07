"use client";

import Link from "next/link";
import { Sprout } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Plant } from "@/components/garden/plant";

const PHASE_NAME: Record<number, string> = { 2: "Productivity", 3: "Gamification", 4: "Community" };

export function ComingSoon({ title, phase, features }: { title: string; phase: number; features: string[] }) {
  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>
      <Card className="flex flex-col items-center px-6 py-12 text-center">
        <Plant species="oak" stage={1} className="size-28" />
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-fg">
          <Sprout className="size-3.5" /> Phase {phase} · {PHASE_NAME[phase]}
        </p>
        <p className="mt-4 text-lg font-semibold">Tính năng này đang được ươm mầm</p>
        <p className="mt-1 max-w-md text-sm text-muted-fg">Sẽ ra mắt trong giai đoạn phát triển tiếp theo của Planmi, gồm:</p>
        <ul className="mt-4 grid max-w-lg gap-1.5 text-left text-sm text-muted-fg sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {f}
            </li>
          ))}
        </ul>
        <Link href="/focus" className="mt-6">
          <Button>Trong lúc chờ, tập trung một phiên nhé</Button>
        </Link>
      </Card>
    </div>
  );
}
