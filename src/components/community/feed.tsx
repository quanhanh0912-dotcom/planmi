"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Newspaper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/primitives";
import { listPosts, PAGE_SIZE, type Post, type ProfileCard } from "@/lib/community";
import { Composer, PostCard } from "./post";
import { Spinner } from "./shared";

export function Feed({
  me,
  scope,
  groupId,
  userId,
  q,
  composer,
  canModerate,
  emptyTitle = "Chưa có bài viết nào",
  emptyText = "Hãy là người đầu tiên chia sẻ hành trình học tập của bạn!",
}: {
  me: ProfileCard;
  scope: "all" | "following" | "saved" | "group" | "user";
  groupId?: string;
  userId?: string;
  q?: string;
  composer?: boolean;
  canModerate?: boolean;
  emptyTitle?: string;
  emptyText?: string;
}) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (before?: string) => {
      const rows = await listPosts({ me: me.userId, scope, groupId, userId, q, before });
      setMore(rows.length === PAGE_SIZE);
      return rows;
    },
    [me.userId, scope, groupId, userId, q],
  );

  useEffect(() => {
    let alive = true;
    const t = setTimeout(
      () =>
        load()
          .then((r) => {
            if (!alive) return;
            setPosts(r);
            setError(null);
          })
          .catch((e) => alive && setError((e as Error).message)),
      q ? 300 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [load, q]);

  const update = (p: Post) => setPosts((xs) => xs?.map((x) => (x.id === p.id ? p : x)) ?? null);
  const removeId = (id: string) => setPosts((xs) => xs?.filter((x) => x.id !== id) ?? null);

  return (
    <div className="space-y-4">
      {composer && <Composer me={me} groupId={groupId ?? null} onPosted={(p) => setPosts((xs) => [p, ...(xs ?? [])])} />}
      {error ? (
        <Card>
          <EmptyState icon={<Newspaper />} title="Không tải được bảng tin" description={error} />
        </Card>
      ) : posts === null ? (
        <Spinner />
      ) : posts.length === 0 ? (
        <Card>
          <EmptyState icon={<Newspaper />} title={emptyTitle} description={emptyText} />
        </Card>
      ) : (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} me={me} onChange={update} onRemove={removeId} canModerate={canModerate} />
          ))}
          {more && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                disabled={loadingMore}
                onClick={async () => {
                  setLoadingMore(true);
                  try {
                    const rows = await load(posts[posts.length - 1].createdAt);
                    setPosts([...posts, ...rows]);
                  } finally {
                    setLoadingMore(false);
                  }
                }}
              >
                {loadingMore && <Loader2 className="animate-spin" />} Xem thêm
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
