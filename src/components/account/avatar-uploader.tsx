"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { useStore } from "@/store/store";
import { getSupabase } from "@/lib/supabase";
import { getItem } from "@/lib/shop";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/layout/app-shell";

const BUCKET = "avatars";
const MAX_INPUT = 10 * 1024 * 1024;

/** Cắt giữa thành hình vuông 512px, nén WebP để ảnh nhẹ và hiển thị nét */
async function toSquare(file: File, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
  if (blob && blob.type === "image/webp") return blob;
  return (await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9)))!;
}

export function AvatarUploader() {
  const { user, displayName, pref } = useStore();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const clearOld = async (keep?: string) => {
    const sb = getSupabase()!;
    const { data } = await sb.storage.from(BUCKET).list(user.id);
    const old = (data ?? []).map((f) => `${user.id}/${f.name}`).filter((p) => p !== keep);
    if (old.length) await sb.storage.from(BUCKET).remove(old);
  };

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast({ kind: "error", title: "Vui lòng chọn một tệp ảnh" });
    if (file.size > MAX_INPUT) return toast({ kind: "error", title: "Ảnh quá lớn", description: "Chọn ảnh dưới 10 MB nhé." });
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    try {
      const blob = await toSquare(file);
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: true });
      if (error) {
        const missing = /bucket not found/i.test(error.message);
        toast({
          kind: "error",
          title: "Không tải được ảnh lên",
          description: missing ? "Cần chạy supabase/migrations/0004_avatars.sql trong Supabase SQL Editor." : error.message,
        });
        return;
      }
      const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      const { error: e2 } = await sb.auth.updateUser({ data: { planmi_avatar: url } });
      if (e2) return toast({ kind: "error", title: "Không lưu được ảnh đại diện", description: e2.message });
      await clearOld(path);
      toast({ kind: "success", title: "Đã cập nhật ảnh đại diện" });
    } catch {
      toast({ kind: "error", title: "Không đọc được ảnh", description: "Thử một ảnh JPG hoặc PNG khác nhé." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const removePhoto = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.updateUser({ data: { planmi_avatar: null } });
    if (!error) await clearOld();
    setBusy(false);
    toast(error ? { kind: "error", title: "Không gỡ được ảnh", description: error.message } : { kind: "info", title: "Đã gỡ ảnh đại diện" });
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label="Đổi ảnh đại diện"
        className="group relative w-fit shrink-0 rounded-full"
      >
        <Avatar
          name={displayName}
          url={user.avatarUrl}
          emoji={user.photoUploaded ? undefined : getItem(pref("avatar"))?.value}
          frame={getItem(pref("avatarFrame"))?.value}
          className="size-20 text-3xl"
        />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
          {busy ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
        </span>
        <span className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full bg-primary-strong text-primary-fg ring-2 ring-card">
          <Camera className="size-3.5" />
        </span>
      </button>
      <div className="min-w-0">
        <p className="font-bold">Ảnh đại diện</p>
        <p className="text-sm text-muted-fg">JPG, PNG hoặc WebP. Ảnh sẽ được cắt vuông và hiển thị ở góc trên bên phải.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Camera />} Tải ảnh lên
          </Button>
          {user.photoUploaded && (
            <Button size="sm" variant="outline" onClick={removePhoto} disabled={busy}>
              <Trash2 /> Gỡ ảnh
            </Button>
          )}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
    </div>
  );
}
