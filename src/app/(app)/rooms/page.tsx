import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Phòng học chung" };

export default function Page() {
  return <ComingSoon title="Phòng học chung" phase={4} features={["Phòng công khai / riêng tư", "Mời bạn bè", "Pomodoro chung", "Trạng thái tập trung thành viên", "Mục tiêu học chung", "Không cần camera/micro"]} />;
}
