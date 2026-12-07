import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Thói quen" };

export default function Page() {
  return <ComingSoon title="Thói quen" phase={2} features={["Tạo thói quen & tần suất", "Check-in mỗi ngày", "Streak riêng từng thói quen", "Mục tiêu định lượng (10 trang sách…)", "Tỷ lệ duy trì & lịch sử", "Nhắc nhở thực hiện"]} />;
}
