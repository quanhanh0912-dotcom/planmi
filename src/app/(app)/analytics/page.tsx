import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Thống kê" };

export default function Page() {
  return <ComingSoon title="Thống kê" phase={2} features={["Thời gian học theo ngày/tuần/tháng", "Biểu đồ cột, đường, tròn", "Lịch nhiệt (heatmap)", "Tỷ lệ hoàn thành nhiệm vụ", "Khung giờ tập trung hiệu quả", "So sánh với giai đoạn trước"]} />;
}
