"use client";

import { TREE_TIERS } from "@/lib/logic";
import { forwardRef, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { GARDEN_THEMES } from "@/lib/shop";
import { Plant } from "./plant";
import { Decor } from "./decor";

export const SCENE_W = 1000;
export const SCENE_H = 560;
/** Vùng đất có thể đặt vật (theo % chiều cao) */
export const GROUND_TOP = 46;

export interface SceneObject {
  id: string;
  kind: "tree" | "decor";
  /** species (cây) hoặc item id (trang trí) */
  ref: string;
  x: number; // %
  y: number; // %
  /** Cỡ cây theo thời lượng phiên (0 mầm … 3 cây to); bỏ trống = cây trưởng thành */
  tier?: number;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** Vị trí mặc định ổn định cho mỗi vật (không chồng lên nhau quá nhiều) */
export function defaultSpot(id: string, index: number, total: number) {
  const cols = Math.max(6, Math.ceil(Math.sqrt(total * 2.4)));
  const rows = Math.max(3, Math.ceil(total / cols));
  const c = index % cols;
  const r = Math.floor(index / cols) % rows;
  const jx = (hash(id) - 0.5) * (80 / cols);
  const jy = (hash(id + "y") - 0.5) * (40 / rows);
  const x = 6 + ((c + 0.5) / cols) * 88 + jx;
  const y = GROUND_TOP + 8 + ((r + 0.5) / rows) * (90 - GROUND_TOP - 8) + jy;
  return { x: Math.min(96, Math.max(4, x)), y: Math.min(96, Math.max(GROUND_TOP + 4, y)) };
}

export const GardenScene = forwardRef<
  SVGSVGElement,
  {
    themeId: string;
    objects: SceneObject[];
    editable?: boolean;
    onMove?: (id: string, x: number, y: number) => void;
    className?: string;
    title?: string;
  }
>(function GardenScene({ themeId, objects, editable, onMove, className, title }, ref) {
  const t = GARDEN_THEMES[themeId.replace(/^theme:/, "")] ?? GARDEN_THEMES.spring;
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const toPct = (e: RPointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: Math.min(97, Math.max(3, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(98, Math.max(GROUND_TOP + 3, ((e.clientY - r.top) / r.height) * 100)),
    };
  };

  const count = objects.length;
  const baseSize = count > 120 ? 54 : count > 60 ? 70 : count > 25 ? 90 : 110;
  const shown = objects.map((o) => (drag && o.id === drag.id ? { ...o, x: drag.x, y: drag.y } : o)).sort((a, b) => a.y - b.y);
  const sid = themeId.replace(/[^\w]/g, "");

  return (
    <svg
      ref={(el) => {
        svgRef.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={title ?? "Khu vườn"}
      style={{ touchAction: editable ? "none" : undefined }}
      onPointerMove={(e) => drag && setDrag({ id: drag.id, ...toPct(e) })}
      onPointerUp={() => {
        if (drag) onMove?.(drag.id, Math.round(drag.x * 10) / 10, Math.round(drag.y * 10) / 10);
        setDrag(null);
      }}
      onPointerLeave={() => setDrag(null)}
    >
      <defs>
        <linearGradient id={`gsky-${sid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.sky[0]} />
          <stop offset="1" stopColor={t.sky[1]} />
        </linearGradient>
        <radialGradient id={`gsun-${sid}`}>
          <stop offset="0" stopColor={t.sun} stopOpacity="0.55" />
          <stop offset="1" stopColor={t.sun} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={SCENE_W} height={SCENE_H} fill={`url(#gsky-${sid})`} />
      {t.stars &&
        Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(hash("s" + i) * SCENE_W) | 0} cy={(hash("t" + i) * 220) | 0} r={hash("r" + i) * 1.6 + 0.6} fill="#fff" opacity={0.5 + hash("o" + i) * 0.5} />)}
      <circle cx="860" cy="90" r="110" fill={`url(#gsun-${sid})`} />
      <circle cx="860" cy="90" r="42" fill={t.sun} />
      {!t.stars && (
        <g fill="#ffffff" opacity="0.85">
          <ellipse cx="180" cy="90" rx="60" ry="18" />
          <ellipse cx="220" cy="78" rx="40" ry="20" />
          <ellipse cx="560" cy="60" rx="50" ry="14" />
          <ellipse cx="590" cy="52" rx="30" ry="14" />
        </g>
      )}
      <path d={`M0 ${SCENE_H * 0.5} Q250 ${SCENE_H * 0.4} 500 ${SCENE_H * 0.47} T1000 ${SCENE_H * 0.44} V${SCENE_H} H0Z`} fill={t.ground[0]} />
      <path d={`M0 ${SCENE_H * 0.66} Q300 ${SCENE_H * 0.58} 600 ${SCENE_H * 0.65} T1000 ${SCENE_H * 0.62} V${SCENE_H} H0Z`} fill={t.ground[1]} opacity="0.7" />
      {t.snow && Array.from({ length: 60 }, (_, i) => <circle key={i} cx={(hash("x" + i) * SCENE_W) | 0} cy={(hash("y" + i) * SCENE_H) | 0} r={hash("z" + i) * 2.4 + 1} fill="#fff" opacity="0.9" />)}

      {shown.map((o) => {
        // vật ở xa (y nhỏ) thì nhỏ hơn
        const depth = 0.62 + ((o.y - GROUND_TOP) / (100 - GROUND_TOP)) * 0.5;
        const tier = o.kind === "tree" && o.tier !== undefined ? TREE_TIERS[o.tier] : undefined;
        const size = baseSize * depth * (o.kind === "decor" ? 0.85 : (tier?.scale ?? 1));
        const cx = (o.x / 100) * SCENE_W;
        const cy = (o.y / 100) * SCENE_H;
        const box = { x: cx - size / 2, y: cy - size * 0.88, size };
        return (
          <g
            key={o.id}
            style={{ cursor: editable ? (drag?.id === o.id ? "grabbing" : "grab") : undefined }}
            onPointerDown={(e) => {
              if (!editable) return;
              (e.target as Element).setPointerCapture?.(e.pointerId);
              setDrag({ id: o.id, ...toPct(e) });
            }}
          >
            {editable && <ellipse cx={cx} cy={cy - 2} rx={size * 0.32} ry={size * 0.08} fill="none" stroke="#0F3B27" strokeOpacity="0.35" strokeDasharray="4 3" />}
            {o.kind === "tree" ? <Plant species={o.ref} stage={tier?.stage ?? 3} box={box} /> : <Decor kind={o.ref} box={box} />}
          </g>
        );
      })}
    </svg>
  );
});

/** Xuất khu vườn thành ảnh PNG */
export async function exportScenePng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(SCENE_W * scale));
  clone.setAttribute("height", String(SCENE_H * scale));
  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Không vẽ được ảnh"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = SCENE_W * scale;
    canvas.height = SCENE_H * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // dấu thương hiệu
    ctx.fillStyle = "rgba(15,59,39,0.75)";
    ctx.font = `700 ${22 * scale}px "Be Vietnam Pro", sans-serif`;
    ctx.fillText("planmi · Plan your day. Grow your way.", 24 * scale, (SCENE_H - 22) * scale);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Không tạo được ảnh"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
