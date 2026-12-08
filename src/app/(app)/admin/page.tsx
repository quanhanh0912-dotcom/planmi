"use client";

import Link from "next/link";
import { useState } from "react";
import { Coins, Flag, LayoutDashboard, LogIn, MessageSquareText, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { Card, EmptyState, PageHeader, Segmented } from "@/components/ui/primitives";
import { Spinner } from "@/components/community/shared";
import { CoinsPanel, OverviewPanel, PostsPanel, ReportsPanel, UsersPanel, useAsync } from "@/components/admin/panels";
import { admin, useIsAdmin } from "@/lib/admin";
import { useStore } from "@/store/store";

type Tab = "overview" | "users" | "posts" | "reports" | "coins";

export default function AdminPage() {
  const { ready, mode, user } = useStore();
  const uid = mode === "account" ? user?.id : null;
  const isAdmin = useIsAdmin(uid);

  if (!ready) return <Spinner />;
  if (!uid)
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={<LogIn />}
          title="Đăng nhập để vào trang quản trị"
          action={
            <Link href="/login" className="inline-flex h-10 items-center rounded-[var(--radius-btn)] bg-primary-strong px-4 text-sm font-semibold text-primary-fg">
              Đăng nhập
            </Link>
          }
        />
      </Card>
    );
  if (isAdmin === null) return <Spinner />;
  if (!isAdmin)
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState icon={<ShieldAlert />} title="Bạn không có quyền truy cập" description="Trang này chỉ dành cho quản trị viên của Planmi." />
      </Card>
    );
  return <AdminBody meId={uid} />;
}

function AdminBody({ meId }: { meId: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const counts = useAsync(() => admin.overview(), `counts:${tab}`);
  const open = counts.data?.open_reports ?? 0;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Quản trị"
        description="Quản lý người dùng, nội dung cộng đồng, báo cáo vi phạm và xu."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-sm font-semibold text-secondary-fg">
            <ShieldCheck className="size-4" /> Admin
          </span>
        }
      />
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "overview", label: "Tổng quan", icon: <LayoutDashboard /> },
            { value: "users", label: "Người dùng", icon: <Users /> },
            { value: "posts", label: "Bài viết", icon: <MessageSquareText /> },
            { value: "reports", label: open ? `Báo cáo (${open})` : "Báo cáo", icon: <Flag /> },
            { value: "coins", label: "Xu", icon: <Coins /> },
          ]}
        />
      </div>
      <div className="mt-5">
        {tab === "overview" && <OverviewPanel onGo={setTab} />}
        {tab === "users" && <UsersPanel meId={meId} />}
        {tab === "posts" && <PostsPanel />}
        {tab === "reports" && <ReportsPanel onChanged={counts.reload} />}
        {tab === "coins" && <CoinsPanel />}
      </div>
    </div>
  );
}
