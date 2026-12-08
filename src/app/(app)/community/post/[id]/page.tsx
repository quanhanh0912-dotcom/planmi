"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { ArrowLeft, Newspaper } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/primitives";
import { CommunityGate, Spinner } from "@/components/community/shared";
import { PostCard } from "@/components/community/post";
import { getPost, type Post, type ProfileCard } from "@/lib/community";

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/community" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-fg hover:text-fg">
        <ArrowLeft className="size-4" /> Cộng đồng
      </Link>
      <CommunityGate>{(me) => <PostBody id={id} me={me} />}</CommunityGate>
    </div>
  );
}

function PostBody({ id, me }: { id: string; me: ProfileCard }) {
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  useEffect(() => {
    getPost(me.userId, id).then(setPost).catch(() => setPost(null));
  }, [id, me.userId]);
  if (post === undefined) return <Spinner />;
  if (!post)
    return (
      <Card>
        <EmptyState icon={<Newspaper />} title="Không tìm thấy bài viết" description="Bài viết có thể đã bị xóa hoặc bạn không có quyền xem." />
      </Card>
    );
  return <PostCard post={post} me={me} onChange={setPost} onRemove={() => setPost(null)} />;
}
