import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Thành tựu" };

export default function Page() {
  return <ComingSoon title="Thành tựu" phase={3} features={["Bước đầu tiên", "Kiên trì – streak 7 ngày", "Kỷ luật – streak 30 ngày", "Tập trung sâu – 100 giờ", "Nhà làm vườn – 50 cây", "Tiến độ từng thành tựu"]} />;
}
