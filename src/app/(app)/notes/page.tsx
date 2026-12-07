import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata = { title: "Ghi chú" };

export default function Page() {
  return <ComingSoon title="Ghi chú" phase={2} features={["Trình soạn thảo định dạng", "Hình ảnh, bảng, checklist", "Thư mục & nhãn", "Ghim, tìm kiếm, tự động lưu", "Chuyển ghi chú thành nhiệm vụ", "Liên kết mục tiêu, tài liệu"]} />;
}
