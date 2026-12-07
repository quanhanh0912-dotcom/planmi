import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Tài liệu" };

export default function Page() {
  return <ComingSoon title="Tài liệu" phase={2} features={["Tải lên PDF, Word, Excel, ảnh", "Lưu link website, YouTube, Drive", "Thư mục theo môn học", "Xem trước & tải xuống", "Yêu thích, xem gần đây", "Liên kết với nhiệm vụ"]} />;
}
