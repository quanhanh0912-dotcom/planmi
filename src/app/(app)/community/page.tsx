"use client";

import { useState } from "react";
import { Bookmark, Medal, Newspaper, Search, Trophy, UserRoundSearch, Users, UsersRound } from "lucide-react";
import { Input, PageHeader, Segmented } from "@/components/ui/primitives";
import { CommunityGate, useSyncStats } from "@/components/community/shared";
import { Feed } from "@/components/community/feed";
import { ChallengesTab, GroupsTab, LeaderboardTab, PeopleTab } from "@/components/community/tabs";
import type { ProfileCard } from "@/lib/community";
import { cn } from "@/lib/utils";

type Tab = "feed" | "people" | "groups" | "challenges" | "leaderboard";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "feed", label: "Bảng tin", icon: <Newspaper /> },
  { id: "people", label: "Bạn học", icon: <UserRoundSearch /> },
  { id: "groups", label: "Nhóm học tập", icon: <UsersRound /> },
  { id: "challenges", label: "Thử thách", icon: <Trophy /> },
  { id: "leaderboard", label: "Xếp hạng", icon: <Medal /> },
];

export default function CommunityPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Cộng đồng" description="Kết nối bạn học, chia sẻ hành trình và cùng nhau tiến bộ." />
      <CommunityGate>{(me) => <CommunityBody me={me} />}</CommunityGate>
    </div>
  );
}

function CommunityBody({ me }: { me: ProfileCard }) {
  useSyncStats(me);
  const [tab, setTab] = useState<Tab>("feed");
  const [scope, setScope] = useState<"all" | "following" | "saved">("all");
  const [q, setQ] = useState("");
  return (
    <div className="space-y-5">
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors [&_svg]:size-4",
              tab === t.id ? "bg-primary-strong text-primary-fg shadow-soft" : "text-muted-fg hover:bg-card-muted hover:text-fg",
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === "feed" && (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: "all", label: "Mới nhất", icon: <Newspaper /> },
                { value: "following", label: "Đang theo dõi", icon: <Users /> },
                { value: "saved", label: "Đã lưu", icon: <Bookmark /> },
              ]}
            />
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bài viết…" className="pl-9" />
            </div>
          </div>
          <Feed
            key={scope}
            me={me}
            scope={scope}
            q={q}
            composer={scope === "all" && !q}
            emptyTitle={scope === "following" ? "Chưa có bài từ người bạn theo dõi" : scope === "saved" ? "Bạn chưa lưu bài viết nào" : q ? "Không tìm thấy bài viết" : undefined}
            emptyText={scope === "following" ? "Vào tab Bạn học để tìm và theo dõi những người cùng mục tiêu." : scope === "saved" ? "Bấm biểu tượng dấu trang trên bài viết để lưu lại đọc sau." : q ? "Thử từ khóa khác nhé." : undefined}
          />
        </div>
      )}
      {tab === "people" && <PeopleTab me={me} />}
      {tab === "groups" && <GroupsTab me={me} />}
      {tab === "challenges" && <ChallengesTab me={me} />}
      {tab === "leaderboard" && <LeaderboardTab me={me} />}
    </div>
  );
}
