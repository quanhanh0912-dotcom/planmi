"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Copy, Crown, Globe, Lock, LogOut, Trash2, Trophy, Users, UsersRound, Newspaper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Segmented } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { CommunityGate, Spinner, UserAvatar, UserLink } from "@/components/community/shared";
import { Feed } from "@/components/community/feed";
import { ChallengesTab, FollowButton } from "@/components/community/tabs";
import { deleteGroup, getGroup, groupMembers, inviteCode, joinGroup, leaveGroup, myFollowing, type ProfileCard, type StudyGroup } from "@/lib/community";

export default function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/community" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-fg hover:text-fg">
        <ArrowLeft className="size-4" /> Cộng đồng
      </Link>
      <CommunityGate>{(me) => <GroupBody id={id} me={me} />}</CommunityGate>
    </div>
  );
}

function GroupBody({ id, me }: { id: string; me: ProfileCard }) {
  const toast = useToast();
  const router = useRouter();
  const [group, setGroup] = useState<StudyGroup | null | undefined>(undefined);
  const [members, setMembers] = useState<(ProfileCard & { role: string })[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [code, setCode] = useState<string | null>(null);
  const [tab, setTab] = useState<"posts" | "challenges" | "members">("posts");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const g = await getGroup(me.userId, id);
      setGroup(g);
      if (g) {
        setMembers(await groupMembers(id));
        if (g.isMember) setCode(await inviteCode("group", id));
      }
    } catch (e) {
      setGroup(null);
      toast({ kind: "error", title: "Không tải được nhóm", description: (e as Error).message });
    }
  }, [id, me.userId, toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    myFollowing(me.userId).then(setFollowing).catch(() => {});
  }, [load, me.userId]);

  if (group === undefined) return <Spinner />;
  if (!group)
    return (
      <Card>
        <EmptyState icon={<UsersRound />} title="Không tìm thấy nhóm" description="Nhóm có thể đã bị xóa hoặc là nhóm riêng tư (cần mã mời)." />
      </Card>
    );

  const isOwner = group.ownerId === me.userId;
  const copyInvite = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code).catch(() => {});
    toast({ kind: "success", title: `Đã sao chép mã mời: ${code}`, description: "Gửi mã này cho bạn bè, họ nhập vào ô “Mã mời” ở tab Nhóm học tập." });
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-[#CFF1D2] via-[#BFF2F0] to-[#FFE58A] dark:from-[#16402B] dark:via-[#12403F] dark:to-[#4A3F12]" />
        <div className="-mt-9 px-5 pb-5">
          <span className="flex size-[72px] items-center justify-center rounded-[20px] border-4 border-card bg-primary-strong text-3xl font-extrabold text-primary-fg">{group.name.slice(0, 1).toUpperCase()}</span>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-[26px] leading-tight font-extrabold">{group.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-fg">
                {group.isPublic ? <Globe className="size-4" /> : <Lock className="size-4" />} {group.isPublic ? "Nhóm công khai" : "Nhóm riêng tư"} · {group.memberCount} thành viên
                {group.subject && <Badge>{group.subject}</Badge>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {group.isMember && code && (
                <Button variant="outline" size="sm" onClick={copyInvite}>
                  <Copy /> Mã mời
                </Button>
              )}
              {!group.isMember && (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await joinGroup(id);
                      toast({ kind: "success", title: "Đã tham gia nhóm" });
                      void load();
                    } catch (e) {
                      toast({ kind: "error", title: "Không tham gia được", description: (e as Error).message });
                    }
                  }}
                >
                  Tham gia nhóm
                </Button>
              )}
              {group.isMember && !isOwner && (
                <Button variant="ghost" size="sm" onClick={async () => (await leaveGroup(id, me.userId).catch(() => {}), load())}>
                  <LogOut /> Rời nhóm
                </Button>
              )}
              {isOwner && (
                <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> Xóa nhóm
                </Button>
              )}
            </div>
          </div>
          {group.description && <p className="mt-3 text-[15px] whitespace-pre-wrap">{group.description}</p>}
        </div>
      </Card>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "posts", label: "Bài viết", icon: <Newspaper /> },
          { value: "challenges", label: "Thử thách", icon: <Trophy /> },
          { value: "members", label: `Thành viên (${members.length})`, icon: <Users /> },
        ]}
      />

      {tab === "posts" && (
        <div className="mx-auto max-w-2xl">
          <Feed me={me} scope="group" groupId={id} composer={group.isMember} canModerate={isOwner} emptyText={group.isMember ? "Mở đầu cuộc trò chuyện của nhóm nào!" : "Tham gia nhóm để đăng bài."} />
        </div>
      )}
      {tab === "challenges" && (group.isMember ? <ChallengesTab me={me} groupId={id} /> : <Card><EmptyState icon={<Trophy />} title="Tham gia nhóm để xem thử thách chung" /></Card>)}
      {tab === "members" && (
        <Card className="divide-y divide-border">
          {members.map((m) => (
            <div key={m.userId} className="flex items-center gap-3 px-5 py-3">
              <UserAvatar card={m} className="size-10" />
              <div className="min-w-0 flex-1">
                <UserLink card={m} className="block truncate" />
                <p className="text-xs text-muted-fg">@{m.username}</p>
              </div>
              {m.role === "owner" && (
                <Badge color="#B88600">
                  <Crown className="size-3" /> Chủ nhóm
                </Badge>
              )}
              <FollowButton
                me={me}
                target={m.userId}
                following={following.has(m.userId)}
                onChange={(v) =>
                  setFollowing((s) => {
                    const n = new Set(s);
                    if (v) n.add(m.userId);
                    else n.delete(m.userId);
                    return n;
                  })
                }
              />
            </div>
          ))}
        </Card>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Xóa nhóm?"
        message="Toàn bộ bài viết, thử thách và danh sách thành viên của nhóm sẽ bị xóa vĩnh viễn."
        onConfirm={async () => {
          await deleteGroup(id).catch(() => {});
          router.push("/community");
        }}
      />
    </div>
  );
}
