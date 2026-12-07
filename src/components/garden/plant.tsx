// Minh họa cây 2D theo phong cách pastel, vẽ bằng SVG để nhẹ và sắc nét ở mọi kích thước.

import { cn } from "@/lib/utils";

export interface Species {
  id: string;
  name: string;
  leaf: string;
  leafDark: string;
  accent?: string;
}

/** Hạt giống miễn phí trong Phase 1 (cửa hàng sẽ mở thêm ở Phase 3) */
export const SPECIES: Species[] = [
  { id: "oak", name: "Cây sồi", leaf: "#8DB596", leafDark: "#6E9A79" },
  { id: "pine", name: "Cây thông", leaf: "#6F9C83", leafDark: "#557F69" },
  { id: "cactus", name: "Xương rồng", leaf: "#9CBF8E", leafDark: "#7DA370", accent: "#F2A7B5" },
  { id: "blossom", name: "Cây hoa hồng phấn", leaf: "#F1B8C6", leafDark: "#DE97A9" },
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
}: {
  species: string;
  stage: 0 | 1 | 2 | 3;
  withered?: boolean;
  className?: string;
  ground?: boolean;
}) {
  const sp = getSpecies(species);
  const leaf = withered ? "#B8A68A" : sp.leaf;
  const leafDark = withered ? "#9C8A6E" : sp.leafDark;
  const trunk = withered ? "#8F7B62" : "#A27B5C";

  return (
    <svg viewBox="0 0 100 100" className={cn("overflow-visible", className)} aria-hidden>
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
    </svg>
  );
}
