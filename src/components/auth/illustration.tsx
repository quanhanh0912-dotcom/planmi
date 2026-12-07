import { Plant } from "@/components/garden/plant";

export function AuthIllustration() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-12 text-center">
      <div className="relative w-full max-w-md rounded-[28px] bg-card/70 p-8 shadow-pop backdrop-blur">
        <div className="flex items-end justify-center gap-2">
          <Plant species="pine" stage={3} className="size-24" />
          <Plant species="oak" stage={3} className="size-32" />
          <Plant species="blossom" stage={3} className="size-24" />
          <Plant species="cactus" stage={3} className="size-20" />
        </div>
        <p className="mt-6 text-xl font-semibold">Mỗi phiên học là một mầm xanh</p>
        <p className="mt-2 text-sm text-muted-fg">
          Lập kế hoạch, hoàn thành nhiệm vụ, tập trung học tập và nhìn khu vườn của bạn lớn lên từng ngày.
        </p>
      </div>
    </div>
  );
}
