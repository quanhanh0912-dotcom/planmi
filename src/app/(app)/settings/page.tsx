"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, KeyRound, LogOut, Monitor, Moon, Palette, Sun, Timer, Trash2, User, X } from "lucide-react";
import { useStore } from "@/store/store";
import { getSupabase } from "@/lib/supabase";
import { Card, CardHeader, Checkbox, Field, Input, PageHeader, Segmented, Select, Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FocusSettingsDialog } from "@/components/focus/focus-timer";
import { useToast } from "@/components/ui/toast";
import { AvatarUploader } from "@/components/account/avatar-uploader";
import { CommunityPrivacy } from "@/components/community/privacy-settings";
import { GUEST_KEY, COLLECTIONS, READONLY } from "@/store/persistence";
import type { Profile } from "@/lib/types";

const TIMEZONES = ["Asia/Ho_Chi_Minh", "Asia/Bangkok", "Asia/Singapore", "Asia/Tokyo", "Asia/Seoul", "Australia/Sydney", "Europe/London", "Europe/Paris", "America/New_York", "America/Los_Angeles", "UTC"];

export default function SettingsPage() {
  const { data, updateProfile, mode, user, signOut, remove } = useStore();
  const p = data.profile;
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState(p.displayName);
  const [subject, setSubject] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [focusDlg, setFocusDlg] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const zones = TIMEZONES.includes(p.timezone) ? TIMEZONES : [p.timezone, ...TIMEZONES];

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: "Planmi", ...data }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `planmi-du-lieu-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const wipe = () => {
    for (const c of COLLECTIONS) if (!READONLY.includes(c)) for (const it of data[c]) remove(c, it.id);
    if (mode === "guest") localStorage.removeItem(GUEST_KEY);
    toast({ kind: "info", title: "Đã xóa toàn bộ dữ liệu học tập" });
  };

  const changePassword = async () => {
    if (pw.a.length < 8) return toast({ kind: "error", title: "Mật khẩu cần tối thiểu 8 ký tự" });
    if (pw.a !== pw.b) return toast({ kind: "error", title: "Mật khẩu nhập lại không khớp" });
    const { error } = (await getSupabase()?.auth.updateUser({ password: pw.a })) ?? {};
    if (error) toast({ kind: "error", title: "Không đổi được mật khẩu", description: error.message });
    else {
      toast({ kind: "success", title: "Đã đổi mật khẩu" });
      setPw({ a: "", b: "" });
    }
  };

  const deleteAccount = async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.rpc("delete_my_account");
    if (error) return toast({ kind: "error", title: "Không xóa được tài khoản", description: error.message });
    await signOut();
    router.replace("/register");
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Cài đặt" description="Tùy chỉnh Planmi theo cách bạn học và làm việc." />
      <div className="space-y-6">
        <Card id="account" className="scroll-mt-24">
          <CardHeader title="Tài khoản" icon={<User />} />
          <div className="grid gap-4 px-5 pb-5">
            {mode === "account" && <AvatarUploader />}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field label="Tên hiển thị" className="flex-1">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên của bạn" />
              </Field>
              <Button variant="secondary" disabled={name === p.displayName} onClick={() => (updateProfile({ displayName: name.trim() }), toast({ kind: "success", title: "Đã lưu tên" }))}>
                Lưu tên
              </Button>
            </div>
            {mode === "account" ? (
              <>
                <p className="text-sm text-muted-fg">
                  Đăng nhập với <b className="text-fg">{user?.email}</b>. Dữ liệu được đồng bộ trên mọi thiết bị.
                </p>
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <Field label="Mật khẩu mới">
                    <Input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
                  </Field>
                  <Field label="Nhập lại">
                    <Input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
                  </Field>
                  <Button variant="outline" onClick={changePassword} disabled={!pw.a}>
                    <KeyRound /> Đổi mật khẩu
                  </Button>
                </div>
                <Button variant="outline" className="w-fit" onClick={async () => (await signOut(), router.replace("/login"))}>
                  <LogOut /> Đăng xuất
                </Button>
              </>
            ) : (
              <div className="flex flex-col gap-3 rounded-xl bg-secondary/50 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                <p>Bạn đang ở chế độ dùng thử. Đăng ký để lưu tiến trình và đồng bộ giữa các thiết bị.</p>
                <Button size="sm" onClick={() => router.push("/register")}>Tạo tài khoản</Button>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Giao diện & ngôn ngữ" icon={<Palette />} />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <Field label="Chế độ hiển thị" className="sm:col-span-2">
              <Segmented<Profile["theme"]>
                value={p.theme}
                onChange={(t) => updateProfile({ theme: t })}
                options={[
                  { value: "light", label: "Sáng", icon: <Sun /> },
                  { value: "dark", label: "Tối", icon: <Moon /> },
                  { value: "system", label: "Theo hệ thống", icon: <Monitor /> },
                ]}
              />
            </Field>
            <Field label="Ngôn ngữ">
              <Select value="vi" onChange={() => {}}>
                <option value="vi">Tiếng Việt</option>
                <option value="en" disabled>
                  English (sắp có)
                </option>
              </Select>
            </Field>
            <Field label="Tuần bắt đầu vào">
              <Select value={p.weekStartsOn} onChange={(e) => updateProfile({ weekStartsOn: Number(e.target.value) as 0 | 1 })}>
                <option value={1}>Thứ Hai</option>
                <option value={0}>Chủ Nhật</option>
              </Select>
            </Field>
            <Field label="Múi giờ (dùng để tính streak)" className="sm:col-span-2">
              <Select value={p.timezone} onChange={(e) => updateProfile({ timezone: e.target.value })}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Học tập & tập trung" icon={<Timer />} />
          <div className="grid gap-4 px-5 pb-5">
            <Field label={`Mục tiêu học mỗi ngày: ${p.dailyGoalMinutes} phút`}>
              <input
                type="range"
                min={15}
                max={600}
                step={15}
                value={p.dailyGoalMinutes}
                onChange={(e) => updateProfile({ dailyGoalMinutes: parseInt(e.target.value, 10) })}
                className="w-full accent-[var(--primary)]"
              />
            </Field>
            <Field label="Môn học / dự án">
              <div className="flex flex-wrap items-center gap-1.5">
                {p.subjects.map((s) => (
                  <Badge key={s} className="gap-1 py-1">
                    {s}
                    <button onClick={() => updateProfile({ subjects: p.subjects.filter((x) => x !== s) })} aria-label={`Xóa ${s}`}>
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const s = subject.trim();
                    if (s && !p.subjects.includes(s)) updateProfile({ subjects: [...p.subjects, s] });
                    setSubject("");
                  }}
                >
                  <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Thêm môn…" className="h-8 w-36" />
                </form>
              </div>
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => setFocusDlg(true)}>
                <Timer /> Tùy chỉnh Pomodoro & đếm ngược
              </Button>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={p.soundEnabled} onChange={(v) => updateProfile({ soundEnabled: v })} /> Âm thanh thông báo
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (typeof Notification === "undefined") return toast({ kind: "error", title: "Trình duyệt không hỗ trợ thông báo" });
                  const r = await Notification.requestPermission();
                  toast({ kind: r === "granted" ? "success" : "info", title: r === "granted" ? "Đã bật thông báo nhắc nhở" : "Thông báo chưa được cho phép" });
                }}
              >
                Bật thông báo trình duyệt cho nhắc nhở
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Dữ liệu & quyền riêng tư" icon={<Download />} />
          <div className="grid gap-3 px-5 pb-5">
            <p className="text-sm text-muted-fg">Dữ liệu của bạn mặc định riêng tư. Kế hoạch, nhiệm vụ, ghi chú và tài liệu không bao giờ được chia sẻ; thống kê học tập chỉ hiện khi bạn công khai hồ sơ.</p>
            {mode === "account" && <CommunityPrivacy />}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportData}>
                <Download /> Xuất dữ liệu (JSON)
              </Button>
              <Button variant="outline" className="text-danger" onClick={() => setConfirmWipe(true)}>
                <Trash2 /> Xóa toàn bộ dữ liệu học tập
              </Button>
              {mode === "account" && (
                <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> Xóa tài khoản
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>

      <FocusSettingsDialog open={focusDlg} onClose={() => setFocusDlg(false)} />
      <ConfirmDialog
        open={confirmWipe}
        onClose={() => setConfirmWipe(false)}
        onConfirm={wipe}
        title="Xóa toàn bộ dữ liệu?"
        message="Mọi mục tiêu, nhiệm vụ, sự kiện, ghi chú và lịch sử tập trung sẽ bị xóa vĩnh viễn. Hãy xuất dữ liệu trước nếu cần."
        confirmLabel="Xóa tất cả"
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteAccount}
        title="Xóa tài khoản vĩnh viễn?"
        message="Tài khoản và toàn bộ dữ liệu sẽ bị xóa và không thể khôi phục."
        confirmLabel="Xóa tài khoản"
      />
    </div>
  );
}
