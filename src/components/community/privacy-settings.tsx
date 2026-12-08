"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getCards, myBlocks, unblock, updateMyCard, type ProfileCard } from "@/lib/community";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { publishMe, Switch, useMe, UserAvatar } from "./shared";

/** Quyền riêng tư cộng đồng: công khai hồ sơ, bảng xếp hạng, danh sách đã chặn */
export function CommunityPrivacy() {
  const { state, me } = useMe();
  if (state !== "ready" || !me) return null;
  return <Body me={me} />;
}

function Body({ me }: { me: ProfileCard }) {
  const toast = useToast();
  const [blocked, setBlocked] = useState<ProfileCard[] | null>(null);
  useEffect(() => {
    myBlocks(me.userId)
      .then((ids) => getCards([...ids]))
      .then((m) => setBlocked([...m.values()]))
      .catch(() => setBlocked([]));
  }, [me.userId]);

  const set = async (patch: Partial<ProfileCard>) => {
    try {
      await updateMyCard(me.userId, patch);
      publishMe({ ...me, ...patch });
    } catch (e) {
      toast({ kind: "error", title: "Không cập nhật được", description: (e as Error).message });
    }
  };

  return (
    <div className="grid gap-4 rounded-xl border border-border p-4">
      <p className="text-sm font-bold">Cộng đồng</p>
      <Switch checked={me.isPublic} onChange={(v) => set({ isPublic: v })} label="Công khai hồ sơ" description="Cho phép người khác xem giới thiệu, thống kê học tập, thành tựu, khu vườn và tìm thấy bạn." />
      <Switch checked={me.showOnLeaderboard} onChange={(v) => set({ showOnLeaderboard: v })} label="Hiện trên bảng xếp hạng" description="Hiện tổng thời gian tập trung theo tuần/tháng trên bảng xếp hạng cộng đồng." />
      <div>
        <p className="mb-2 text-sm font-semibold">Người đã chặn</p>
        {blocked === null ? null : blocked.length === 0 ? (
          <p className="text-sm text-muted-fg">Bạn chưa chặn ai.</p>
        ) : (
          <div className="grid gap-2">
            {blocked.map((c) => (
              <div key={c.userId} className="flex items-center gap-3">
                <UserAvatar card={c} className="size-8 text-[11px]" />
                <Link href={`/u/${c.username}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline">{c.displayName}</Link>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await unblock(me.userId, c.userId).catch(() => {});
                    setBlocked(blocked.filter((x) => x.userId !== c.userId));
                    toast({ kind: "info", title: `Đã bỏ chặn ${c.displayName}` });
                  }}
                >
                  Bỏ chặn
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
