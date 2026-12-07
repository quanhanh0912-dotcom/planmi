import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Khu vườn" };

export default function Page() {
  return <ComingSoon title="Khu vườn" phase={3} features={["Toàn bộ cây đã trồng", "Xem theo ngày/tuần/tháng/năm", "Bộ sưu tập cây", "Sắp xếp vị trí cây", "Vật phẩm trang trí, chủ đề", "Chia sẻ khu vườn"]} />;
}
