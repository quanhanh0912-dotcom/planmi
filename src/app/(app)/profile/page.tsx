import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Hồ sơ cá nhân" };

export default function Page() {
  return <ComingSoon title="Hồ sơ cá nhân" phase={4} features={["Ảnh đại diện & ảnh bìa", "Giới thiệu, mục tiêu, môn học", "Thành tựu & khu vườn", "Bài viết đã chia sẻ", "Người theo dõi", "Công khai / riêng tư"]} />;
}
