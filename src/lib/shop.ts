// Danh mục cửa hàng Planmi. Giá ở đây phải trùng với bảng public.shop_catalog
// trong supabase/migrations/0003_phase3.sql (máy chủ kiểm tra giá khi mua).

export type ShopCategory = "flower" | "tree" | "special" | "decor" | "theme" | "timer" | "site" | "avatar" | "frame";

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  price: number;
  description: string;
  /** Chỉ bán trong khoảng tháng (1–12), có thể vắt qua năm mới */
  season?: { from: number; to: number; label: string };
  /** Có thể mua nhiều lần (vật trang trí) */
  stackable?: boolean;
  /** Giá trị hiển thị (emoji avatar, màu…) */
  value?: string;
}

export const CATEGORY_LABEL: Record<ShopCategory, string> = {
  flower: "Hạt giống hoa",
  tree: "Hạt giống cây",
  special: "Cây đặc biệt",
  decor: "Trang trí vườn",
  theme: "Chủ đề khu vườn",
  timer: "Giao diện đồng hồ",
  site: "Giao diện website",
  avatar: "Avatar",
  frame: "Khung avatar",
};

export const SHOP_ITEMS: ShopItem[] = [
  // Hạt giống hoa
  { id: "seed:sunflower", name: "Hướng dương", category: "flower", price: 50, description: "Luôn hướng về phía mặt trời, như bạn hướng về mục tiêu." },
  { id: "seed:tulip", name: "Tulip", category: "flower", price: 60, description: "Bông tulip đỏ rực cho những ngày học đầy năng lượng." },
  { id: "seed:lavender", name: "Lavender", category: "flower", price: 60, description: "Oải hương tím dịu, giúp khu vườn thêm thư thái." },
  // Hạt giống cây
  { id: "seed:maple", name: "Cây phong", category: "tree", price: 80, description: "Tán lá phong cam đỏ ấm áp." },
  { id: "seed:bamboo", name: "Khóm tre", category: "tree", price: 70, description: "Bền bỉ và vươn cao từng đốt, như thói quen tốt." },
  // Cây đặc biệt & giới hạn
  { id: "seed:sakura", name: "Anh đào", category: "special", price: 200, description: "Cây hoa anh đào hồng phấn, biểu tượng của khởi đầu mới." },
  { id: "seed:snowpine", name: "Thông tuyết", category: "special", price: 250, description: "Phiên bản giới hạn mùa đông, phủ tuyết lấp lánh.", season: { from: 12, to: 2, label: "Mùa đông (tháng 12 – 2)" } },
  { id: "seed:moontree", name: "Cây ánh trăng", category: "special", price: 300, description: "Tán lá phát sáng dịu nhẹ, dành cho những người học bền bỉ." },
  // Trang trí
  { id: "decor:bench", name: "Ghế gỗ", category: "decor", price: 40, description: "Một chỗ ngồi nghỉ sau giờ học.", stackable: true },
  { id: "decor:lantern", name: "Đèn lồng", category: "decor", price: 30, description: "Ánh sáng ấm cho khu vườn buổi tối.", stackable: true },
  { id: "decor:pond", name: "Hồ nước nhỏ", category: "decor", price: 80, description: "Hồ nước trong veo với lá sen.", stackable: true },
  { id: "decor:fence", name: "Hàng rào", category: "decor", price: 20, description: "Hàng rào gỗ trắng xinh xắn.", stackable: true },
  { id: "decor:rock", name: "Đá cuội", category: "decor", price: 10, description: "Vài viên đá cuội trang trí.", stackable: true },
  { id: "decor:mushroom", name: "Nấm đỏ", category: "decor", price: 15, description: "Cụm nấm nhỏ đáng yêu.", stackable: true },
  { id: "decor:birdhouse", name: "Nhà chim", category: "decor", price: 35, description: "Ngôi nhà cho những chú chim nhỏ.", stackable: true },
  // Chủ đề khu vườn
  { id: "theme:summer", name: "Mùa hè", category: "theme", price: 100, description: "Bầu trời xanh rực và đồng cỏ tươi." },
  { id: "theme:autumn", name: "Mùa thu", category: "theme", price: 150, description: "Trời vàng cam và thảm lá khô." },
  { id: "theme:winter", name: "Mùa đông", category: "theme", price: 150, description: "Tuyết trắng phủ khắp khu vườn." },
  { id: "theme:night", name: "Đêm sao", category: "theme", price: 200, description: "Khu vườn dưới bầu trời đầy sao." },
  // Giao diện đồng hồ
  { id: "timer:ocean", name: "Đại dương", category: "timer", price: 80, description: "Vòng đồng hồ xanh biển mát lành.", value: "#1F9C96" },
  { id: "timer:sunset", name: "Hoàng hôn", category: "timer", price: 80, description: "Vòng đồng hồ cam hồng ấm áp.", value: "#FF7036" },
  { id: "timer:lavender", name: "Oải hương", category: "timer", price: 80, description: "Vòng đồng hồ tím dịu.", value: "#9B59D0" },
  { id: "timer:gold", name: "Vàng ánh kim", category: "timer", price: 120, description: "Vòng đồng hồ vàng nổi bật.", value: "#E0A100" },
  // Giao diện website
  { id: "site:ocean", name: "Đại dương", category: "site", price: 120, description: "Màu nhấn xanh biển cho toàn bộ website.", value: "#5FE3D8" },
  { id: "site:sunset", name: "Hoàng hôn", category: "site", price: 120, description: "Màu nhấn cam đào cho toàn bộ website.", value: "#FFB36B" },
  { id: "site:lavender", name: "Oải hương", category: "site", price: 120, description: "Màu nhấn tím pastel cho toàn bộ website.", value: "#C9A7FF" },
  // Avatar
  { id: "avatar:fox", name: "Cáo nhỏ", category: "avatar", price: 30, description: "Nhanh nhẹn và tò mò.", value: "🦊" },
  { id: "avatar:panda", name: "Gấu trúc", category: "avatar", price: 30, description: "Chậm mà chắc.", value: "🐼" },
  { id: "avatar:owl", name: "Cú mèo", category: "avatar", price: 30, description: "Dành cho cú đêm chăm học.", value: "🦉" },
  { id: "avatar:cat", name: "Mèo con", category: "avatar", price: 30, description: "Thích nằm cạnh sách vở.", value: "🐱" },
  { id: "avatar:frog", name: "Ếch xanh", category: "avatar", price: 30, description: "Nhảy vọt qua mọi deadline.", value: "🐸" },
  { id: "avatar:bunny", name: "Thỏ trắng", category: "avatar", price: 30, description: "Đều đặn mỗi ngày.", value: "🐰" },
  // Khung avatar
  { id: "frame:leaf", name: "Vòng lá", category: "frame", price: 60, description: "Khung lá xanh tươi.", value: "#2F9E5B" },
  { id: "frame:gold", name: "Viền vàng", category: "frame", price: 100, description: "Khung vàng cho người chăm chỉ.", value: "#E0A100" },
  { id: "frame:rainbow", name: "Cầu vồng", category: "frame", price: 150, description: "Khung nhiều màu rực rỡ.", value: "rainbow" },
];

export const getItem = (id: string) => SHOP_ITEMS.find((i) => i.id === id);

export function inSeason(item: ShopItem, d = new Date()) {
  if (!item.season) return true;
  const m = d.getMonth() + 1;
  const { from, to } = item.season;
  return from <= to ? m >= from && m <= to : m >= from || m <= to;
}

/** Hạt giống có sẵn cho mọi người */
export const FREE_SEEDS = ["oak", "pine", "cactus", "blossom"];

export const GARDEN_THEMES: Record<string, { name: string; sky: [string, string]; ground: [string, string]; sun: string; stars?: boolean; snow?: boolean }> = {
  spring: { name: "Mùa xuân", sky: ["#DFF7F5", "#EAF9EC"], ground: ["#BFE6B0", "#9ED98A"], sun: "#FFC700" },
  summer: { name: "Mùa hè", sky: ["#9FDCFF", "#D9F3FF"], ground: ["#8FD872", "#62BF4F"], sun: "#FFB800" },
  autumn: { name: "Mùa thu", sky: ["#FFE1B8", "#FFF2DC"], ground: ["#E9C27A", "#D29E52"], sun: "#FF8A3D" },
  winter: { name: "Mùa đông", sky: ["#DCE8F5", "#F2F7FC"], ground: ["#FFFFFF", "#E3ECF5"], sun: "#FFE7A3", snow: true },
  night: { name: "Đêm sao", sky: ["#132A4A", "#284B6E"], ground: ["#2E5E45", "#1E4532"], sun: "#F4F1D0", stars: true },
};

/** Mỗi loại pref và giá trị mặc định */
export const PREF_DEFAULTS = {
  gardenTheme: "spring",
  timerSkin: "classic",
  siteTheme: "classic",
  avatar: "",
  avatarFrame: "",
} as const;
export type PrefKey = keyof typeof PREF_DEFAULTS;
