// Vật trang trí khu vườn (SVG, cùng phong cách pastel với cây)

import { cn } from "@/lib/utils";

export function Decor({ kind, className, box }: { kind: string; className?: string; box?: { x: number; y: number; size: number } }) {
  const k = kind.replace(/^decor:/, "");
  return (
    <svg viewBox="0 0 100 100" className={cn("overflow-visible", className)} aria-hidden {...(box ? { x: box.x, y: box.y, width: box.size, height: box.size } : {})}>
      <ellipse cx="50" cy="88" rx="28" ry="5" fill="#000" opacity="0.08" />
      {k === "bench" && (
        <g>
          <rect x="22" y="58" width="56" height="7" rx="2" fill="#B07A4F" />
          <rect x="22" y="44" width="56" height="6" rx="2" fill="#C48B5C" />
          <rect x="22" y="36" width="56" height="6" rx="2" fill="#C48B5C" />
          <path d="M28 65 V86 M72 65 V86 M28 36 V58 M72 36 V58" stroke="#8A5B38" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {k === "lantern" && (
        <g>
          <path d="M50 86 V40" stroke="#4B4B4B" strokeWidth="3" />
          <path d="M42 86 H58" stroke="#4B4B4B" strokeWidth="4" strokeLinecap="round" />
          <path d="M50 22 L36 30 H64Z" fill="#3E3E3E" />
          <rect x="39" y="30" width="22" height="22" rx="3" fill="#FFE08A" stroke="#3E3E3E" strokeWidth="2.5" />
          <circle cx="50" cy="41" r="16" fill="#FFD84D" opacity="0.25" />
          <rect x="44" y="52" width="12" height="4" fill="#3E3E3E" />
        </g>
      )}
      {k === "pond" && (
        <g>
          <ellipse cx="50" cy="76" rx="40" ry="13" fill="#8A9A90" opacity="0.5" />
          <ellipse cx="50" cy="74" rx="36" ry="11" fill="#7CC6E8" />
          <ellipse cx="44" cy="71" rx="18" ry="4" fill="#ffffff" opacity="0.35" />
          <ellipse cx="62" cy="76" rx="7" ry="3" fill="#5FAE5C" />
          <circle cx="64" cy="74" r="2" fill="#F7A6C0" />
          <ellipse cx="36" cy="78" rx="5" ry="2.2" fill="#5FAE5C" />
        </g>
      )}
      {k === "fence" && (
        <g fill="#F7F3EA" stroke="#C9BBA0" strokeWidth="1.5">
          <rect x="14" y="56" width="72" height="5" rx="1.5" />
          <rect x="14" y="72" width="72" height="5" rx="1.5" />
          {[18, 34, 50, 66, 82].map((x) => (
            <path key={x} d={`M${x - 5} 86 V50 L${x} 43 L${x + 5} 50 V86Z`} />
          ))}
        </g>
      )}
      {k === "rock" && (
        <g>
          <ellipse cx="42" cy="78" rx="18" ry="11" fill="#A8B0A9" />
          <ellipse cx="38" cy="74" rx="8" ry="3.5" fill="#ffffff" opacity="0.3" />
          <ellipse cx="64" cy="82" rx="11" ry="7" fill="#8E978F" />
          <ellipse cx="28" cy="84" rx="6" ry="4" fill="#BAC1BB" />
        </g>
      )}
      {k === "mushroom" && (
        <g>
          <rect x="34" y="66" width="10" height="20" rx="4" fill="#F6EEDC" />
          <path d="M22 68 C22 48 56 48 56 68Z" fill="#E5484D" />
          <circle cx="32" cy="60" r="3" fill="#fff" />
          <circle cx="44" cy="56" r="2.5" fill="#fff" />
          <circle cx="48" cy="64" r="2" fill="#fff" />
          <rect x="60" y="74" width="7" height="12" rx="3" fill="#F6EEDC" />
          <path d="M52 76 C52 64 75 64 75 76Z" fill="#F0797D" />
          <circle cx="62" cy="71" r="1.8" fill="#fff" />
        </g>
      )}
      {k === "birdhouse" && (
        <g>
          <path d="M50 86 V58" stroke="#8A5B38" strokeWidth="4" />
          <rect x="34" y="34" width="32" height="26" rx="2" fill="#FFB36B" />
          <path d="M28 36 L50 18 L72 36Z" fill="#C0533A" />
          <circle cx="50" cy="46" r="5" fill="#5C3A22" />
          <path d="M46 55 H54" stroke="#8A5B38" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
