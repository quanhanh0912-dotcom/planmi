// Minh họa cây 2D theo phong cách pastel, vẽ bằng SVG để nhẹ và sắc nét ở mọi kích thước.

import { cn } from "@/lib/utils";

export interface Species {
  id: string;
  name: string;
  leaf: string;
  leafDark: string;
  accent?: string;
}

/** Bốn loại đầu miễn phí, các loại còn lại mở khóa trong Cửa hàng */
export const SPECIES: Species[] = [
  { id: "oak", name: "Cây sồi", leaf: "#8DB596", leafDark: "#6E9A79" },
  { id: "pine", name: "Cây thông", leaf: "#6F9C83", leafDark: "#557F69" },
  { id: "cactus", name: "Xương rồng", leaf: "#9CBF8E", leafDark: "#7DA370", accent: "#F2A7B5" },
  { id: "blossom", name: "Cây hoa hồng phấn", leaf: "#F1B8C6", leafDark: "#DE97A9" },
  { id: "sunflower", name: "Hướng dương", leaf: "#8CC084", leafDark: "#6BA566", accent: "#FFC93C" },
  { id: "tulip", name: "Tulip", leaf: "#8CC084", leafDark: "#6BA566", accent: "#F0545E" },
  { id: "lavender", name: "Lavender", leaf: "#93B79A", leafDark: "#749C7C", accent: "#A98BE0" },
  { id: "maple", name: "Cây phong", leaf: "#F29A4A", leafDark: "#DB6F3A" },
  { id: "bamboo", name: "Khóm tre", leaf: "#8FCB7A", leafDark: "#5FA85A" },
  { id: "sakura", name: "Anh đào", leaf: "#F7C3D4", leafDark: "#EE9DB8" },
  { id: "snowpine", name: "Thông tuyết", leaf: "#5E8F80", leafDark: "#47796A" },
  { id: "moontree", name: "Cây ánh trăng", leaf: "#9FD6F0", leafDark: "#6FB6DE", accent: "#FFF6C7" },
];

export function getSpecies(id: string | null | undefined): Species {
  return SPECIES.find((s) => s.id === id) ?? SPECIES[0];
}

/** stage: 0 hạt giống · 1 nảy mầm · 2 cây non · 3 trưởng thành */
export function stageFromProgress(p: number): 0 | 1 | 2 | 3 {
  if (p < 0.2) return 0;
  if (p < 0.5) return 1;
  if (p < 0.85) return 2;
  return 3;
}

export const STAGE_LABEL = ["Hạt giống", "Nảy mầm", "Cây non", "Trưởng thành"];

export function Plant({
  species,
  stage,
  withered = false,
  className,
  ground = true,
  box,
}: {
  species: string;
  stage: 0 | 1 | 2 | 3;
  withered?: boolean;
  className?: string;
  ground?: boolean;
  /** Vị trí khi lồng trong một SVG khác */
  box?: { x: number; y: number; size: number };
}) {
  const sp = getSpecies(species);
  const leaf = withered ? "#B8A68A" : sp.leaf;
  const leafDark = withered ? "#9C8A6E" : sp.leafDark;
  const trunk = withered ? "#8F7B62" : "#A27B5C";

  return (
    <svg viewBox="0 0 100 100" className={cn("overflow-visible", className)} aria-hidden {...(box ? { x: box.x, y: box.y, width: box.size, height: box.size } : {})}>
      {ground && (
        <>
          <ellipse cx="50" cy="88" rx="30" ry="7" fill="#C9B391" opacity="0.55" />
          <ellipse cx="50" cy="86" rx="24" ry="5" fill="#B89C74" opacity="0.6" />
        </>
      )}
      {stage === 0 && (
        <g>
          <ellipse cx="50" cy="82" rx="6" ry="4.5" fill="#9B7653" />
          <path d="M47 81 q3 -3 6 0" stroke="#7C5B3E" strokeWidth="1" fill="none" />
        </g>
      )}
      {stage === 1 && (
        <g>
          <path d="M50 86 V70" stroke={leafDark} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M50 72 C42 70 38 63 39 58 C46 59 50 64 50 72Z" fill={leaf} />
          <path d="M50 70 C57 68 62 62 61 56 C54 57 50 62 50 70Z" fill={leafDark} />
        </g>
      )}
      {stage === 2 && (
        <g>
          <path d="M50 86 V52" stroke={trunk} strokeWidth="3" strokeLinecap="round" />
          <path d="M50 70 C41 69 35 62 36 56 C44 57 50 62 50 70Z" fill={leaf} />
          <path d="M50 64 C59 63 65 56 64 50 C56 51 50 56 50 64Z" fill={leafDark} />
          <path d="M50 54 C44 52 42 46 44 41 C49 43 51 48 50 54Z" fill={leaf} />
          <path d="M50 54 C56 52 58 46 56 41 C51 43 49 48 50 54Z" fill={leafDark} />
        </g>
      )}
      {stage === 3 && sp.id === "pine" && (
        <g>
          <rect x="47" y="72" width="6" height="15" rx="2" fill={trunk} />
          <path d="M50 18 L70 48 H30Z" fill={leaf} />
          <path d="M50 32 L74 62 H26Z" fill={leafDark} />
          <path d="M50 46 L78 76 H22Z" fill={leaf} />
        </g>
      )}
      {stage === 3 && sp.id === "cactus" && (
        <g>
          <rect x="42" y="36" width="16" height="51" rx="8" fill={leaf} />
          <path d="M42 62 H34 a5 5 0 0 1 -5 -5 V48 a4 4 0 0 1 8 0 V54 H42" fill={leafDark} />
          <path d="M58 56 H65 a5 5 0 0 0 5 -5 V42 a4 4 0 0 0 -8 0 V48 H58" fill={leafDark} />
          <path d="M50 42 V82" stroke={leafDark} strokeWidth="1.2" opacity="0.6" />
          {!withered && (
            <g>
              <circle cx="50" cy="34" r="5" fill={sp.accent} />
              <circle cx="50" cy="34" r="2" fill="#F7D488" />
            </g>
          )}
        </g>
      )}
      {stage === 3 && sp.id === "blossom" && (
        <g>
          <path d="M50 87 V55 M50 66 L40 56 M50 62 L60 52" stroke={trunk} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="40" r="20" fill={leaf} />
          <circle cx="35" cy="50" r="13" fill={leafDark} />
          <circle cx="65" cy="48" r="14" fill={leafDark} />
          <circle cx="50" cy="32" r="12" fill={leaf} />
          {!withered &&
            [
              [42, 36],
              [58, 40],
              [50, 50],
              [36, 48],
              [64, 50],
              [52, 28],
            ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill="#FFF3F6" />)}
        </g>
      )}
      {stage === 3 && sp.id === "oak" && (
        <g>
          <path d="M50 87 V56 M50 68 L42 60 M50 64 L58 57" stroke={trunk} strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="40" r="21" fill={leaf} />
          <circle cx="34" cy="50" r="13" fill={leafDark} />
          <circle cx="66" cy="50" r="13" fill={leafDark} />
          <circle cx="44" cy="30" r="10" fill={leaf} opacity="0.9" />
          <circle cx="58" cy="34" r="3" fill="#ffffff" opacity="0.25" />
        </g>
      )}
      {stage === 3 && (sp.id === "sunflower" || sp.id === "tulip" || sp.id === "lavender") && (
        <g>
          <path d="M50 87 V44" stroke={leafDark} strokeWidth="3" strokeLinecap="round" />
          <path d="M50 74 C40 73 34 66 35 60 C43 61 49 66 50 74Z" fill={leaf} />
          <path d="M50 66 C60 65 66 58 65 52 C57 53 51 58 50 66Z" fill={leafDark} />
          {sp.id === "sunflower" && (
            <g>
              {Array.from({ length: 12 }, (_, i) => (
                <ellipse key={i} cx="50" cy="22" rx="4.5" ry="10" fill={withered ? "#C9B27A" : sp.accent} transform={`rotate(${i * 30} 50 34)`} />
              ))}
              <circle cx="50" cy="34" r="8.5" fill="#7A4B25" />
              <circle cx="50" cy="34" r="5" fill="#5C3518" opacity="0.6" />
            </g>
          )}
          {sp.id === "tulip" && (
            <g fill={withered ? "#C29A8A" : sp.accent}>
              <path d="M38 30 C38 44 44 48 50 48 C56 48 62 44 62 30 L56 36 L50 26 L44 36Z" />
              <path d="M44 36 L50 26 L56 36 C54 42 46 42 44 36Z" fill="#ffffff" opacity="0.18" />
            </g>
          )}
          {sp.id === "lavender" && (
            <g>
              <path d="M50 50 L40 30 M50 50 L60 30" stroke={leafDark} strokeWidth="2" strokeLinecap="round" />
              {[
                [50, 18], [50, 25], [50, 32], [50, 39], [40, 22], [40, 29], [60, 22], [60, 29],
              ].map(([x, y], i) => (
                <ellipse key={i} cx={x} cy={y} rx="3.6" ry="4.2" fill={withered ? "#B5A6C4" : i % 2 ? sp.accent : "#8E6CD1"} />
              ))}
            </g>
          )}
        </g>
      )}
      {stage === 3 && sp.id === "maple" && (
        <g>
          <path d="M50 87 V56 M50 68 L41 59 M50 64 L59 56" stroke={trunk} strokeWidth="4" strokeLinecap="round" />
          <path d="M50 12 L57 26 L72 22 L66 36 L80 42 L66 48 L70 60 L50 54 L30 60 L34 48 L20 42 L34 36 L28 22 L43 26Z" fill={leaf} />
          <path d="M50 24 L55 34 L64 32 L60 41 L68 45 L58 48 L50 46 L42 48 L32 45 L40 41 L36 32 L45 34Z" fill={leafDark} />
        </g>
      )}
      {stage === 3 && sp.id === "bamboo" && (
        <g strokeLinecap="round">
          {[
            [40, 20, 4.5],
            [52, 12, 5],
            [62, 26, 4],
          ].map(([x, top, w], i) => (
            <g key={i}>
              <path d={`M${x} 87 V${top}`} stroke={i === 1 ? leafDark : leaf} strokeWidth={w} />
              {[0.3, 0.55, 0.8].map((f) => (
                <path key={f} d={`M${x - 2.5} ${top + (87 - top) * f} H${x + 2.5}`} stroke="#4C8A44" strokeWidth="1.2" />
              ))}
            </g>
          ))}
          <path d="M52 30 C62 26 70 28 74 24 C68 34 60 34 52 30Z" fill={leaf} />
          <path d="M40 40 C30 36 24 38 20 34 C26 44 34 44 40 40Z" fill={leafDark} />
          <path d="M62 46 C70 44 76 46 80 42 C74 52 68 50 62 46Z" fill={leafDark} />
          <path d="M52 18 C44 12 38 14 34 10 C38 20 46 22 52 18Z" fill={leaf} />
        </g>
      )}
      {stage === 3 && sp.id === "sakura" && (
        <g>
          <path d="M50 87 V58 M50 70 L38 58 M50 66 L63 55" stroke="#8A5A44" strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="38" r="20" fill={leaf} />
          <circle cx="32" cy="48" r="14" fill={leafDark} />
          <circle cx="68" cy="46" r="14" fill={leafDark} />
          <circle cx="42" cy="28" r="11" fill={leafDark} opacity="0.8" />
          {!withered &&
            [
              [40, 38], [56, 34], [50, 48], [30, 46], [68, 44], [60, 24], [44, 24], [24, 56],
            ].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                {[0, 72, 144, 216, 288].map((r) => (
                  <ellipse key={r} cx="0" cy="-2" rx="1.4" ry="2.2" fill="#FFF5F8" transform={`rotate(${r})`} />
                ))}
              </g>
            ))}
          {!withered && <path d="M30 82 q2 -2 4 0 M62 84 q2 -2 4 0" stroke="#F7C3D4" strokeWidth="2" fill="none" />}
        </g>
      )}
      {stage === 3 && sp.id === "snowpine" && (
        <g>
          <rect x="47" y="72" width="6" height="15" rx="2" fill={trunk} />
          <path d="M50 16 L70 46 H30Z" fill={leaf} />
          <path d="M50 30 L74 60 H26Z" fill={leafDark} />
          <path d="M50 44 L78 74 H22Z" fill={leaf} />
          <path d="M50 16 L58 28 Q54 31 50 27 Q46 31 42 28Z M50 30 L62 45 Q56 49 50 44 Q44 49 38 45Z M50 44 L66 61 Q58 65 50 59 Q42 65 34 61Z" fill="#FFFFFF" opacity={withered ? 0.4 : 0.95} />
          {!withered && <path d="M50 8 l1.8 4 4.2 .4 -3.2 2.8 1 4.2 -3.8 -2.2 -3.8 2.2 1 -4.2 -3.2 -2.8 4.2 -.4Z" fill="#FFD84D" />}
        </g>
      )}
      {stage === 3 && sp.id === "moontree" && (
        <g>
          <path d="M50 87 V58 M50 70 L40 60 M50 66 L60 57" stroke="#6E7FA8" strokeWidth="4" strokeLinecap="round" />
          {!withered && <circle cx="50" cy="40" r="30" fill={sp.accent} opacity="0.35" />}
          <circle cx="50" cy="40" r="20" fill={leaf} />
          <circle cx="34" cy="50" r="13" fill={leafDark} />
          <circle cx="66" cy="50" r="13" fill={leafDark} />
          <path d="M56 26 a9 9 0 1 0 6 14 a7 7 0 1 1 -6 -14Z" fill={sp.accent} />
          {!withered &&
            [
              [36, 38], [44, 52], [62, 54], [30, 54], [70, 44],
            ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#FFFFFF" />)}
        </g>
      )}
    </svg>
  );
}
