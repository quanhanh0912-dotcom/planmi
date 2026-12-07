"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Clock,
  Download,
  ExternalLink,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Hash,
  Inbox,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Loader2,
  Presentation,
  Search,
  Star,
  Trash2,
  Upload,
  CirclePlay,
} from "lucide-react";
import type { LibraryItem } from "@/lib/types";
import { newLibraryItem } from "@/lib/defaults";
import { ACCEPT, DOC_TYPE_META, MAX_FILE_BYTES, MAX_FILE_MB, docType, fileUrl, formatBytes, previewKind, uploadFile, youtubeId, type DocType } from "@/lib/files";
import { cn, fmt, nowISO } from "@/lib/utils";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, EmptyState, Field, Input, Segmented, Select, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { TagInput } from "@/components/ui/tag-input";
import { useToast } from "@/components/ui/toast";

const TYPE_ICON: Record<DocType, typeof FileIcon> = {
  pdf: FileText,
  word: FileText,
  excel: FileSpreadsheet,
  powerpoint: Presentation,
  image: FileImage,
  video: FileVideo,
  text: FileText,
  youtube: CirclePlay,
  drive: HardDrive,
  link: Globe,
  file: FileIcon,
};

function TypeBadge({ item, size = "md" }: { item: LibraryItem; size?: "md" | "lg" }) {
  const t = docType(item);
  const Icon = TYPE_ICON[t];
  const { color } = DOC_TYPE_META[t];
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center rounded-[12px]", size === "md" ? "size-11 [&_svg]:size-5" : "size-14 [&_svg]:size-7")}
      style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
    >
      <Icon />
    </span>
  );
}

type Filter = { kind: "all" } | { kind: "favorite" } | { kind: "recent" } | { kind: "folder"; name: string } | { kind: "label"; name: string };
type TypeFilter = "all" | "doc" | "image" | "link";
type Sort = "updated" | "name" | "size";

function matchType(item: LibraryItem, f: TypeFilter) {
  if (f === "all") return true;
  const t = docType(item);
  if (f === "link") return item.kind === "link";
  if (f === "image") return t === "image" || t === "video";
  return item.kind === "file" && t !== "image" && t !== "video";
}

function normalizeUrl(raw: string): string | null {
  let url = raw.trim();
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function titleFromUrl(url: string) {
  try {
    const u = new URL(url);
    if (youtubeId(url)) return "Video YouTube";
    const last = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "");
    return (u.hostname.replace(/^www\./, "") + (last && last.length < 60 ? ` · ${last}` : "")).slice(0, 120);
  } catch {
    return url.slice(0, 120);
  }
}

function Preview({ item }: { item: LibraryItem }) {
  const kind = previewKind(item);
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (item.kind !== "file" || kind === "none" || kind === "office") return;
    let revoke: string | null = null;
    let alive = true;
    fileUrl(item)
      .then(async (u) => {
        if (!alive) return;
        if (!u) return setErr("Không tìm thấy file. Có thể file đã bị xóa khỏi trình duyệt.");
        if (u.startsWith("blob:")) revoke = u;
        if (kind === "text") {
          const t = await fetch(u).then((r) => r.text());
          if (alive) setText(t.slice(0, 200_000));
        } else setUrl(u);
      })
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [item, kind]);

  if (kind === "youtube") {
    const id = youtubeId(item.url)!;
    return <iframe className="aspect-video w-full rounded-[12px] bg-black" src={`https://www.youtube-nocookie.com/embed/${id}`} title={item.title} allowFullScreen />;
  }
  if (kind === "none" || kind === "office")
    return (
      <div className="flex flex-col items-center gap-2 rounded-[12px] bg-card-muted px-4 py-10 text-center">
        <TypeBadge item={item} size="lg" />
        <p className="text-sm text-muted-fg">
          {item.kind === "link" ? "Mở link để xem nội dung." : kind === "office" ? "Chưa hỗ trợ xem trước file Office. Hãy tải xuống để mở." : "Chưa hỗ trợ xem trước định dạng này."}
        </p>
      </div>
    );
  if (err) return <p className="rounded-[12px] bg-card-muted px-4 py-8 text-center text-sm text-danger">{err}</p>;
  if (kind === "text") return text == null ? <Loading /> : <pre className="max-h-[50vh] overflow-auto rounded-[12px] bg-card-muted p-4 text-xs whitespace-pre-wrap">{text}</pre>;
  if (!url) return <Loading />;
  if (kind === "image")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={item.title} className="mx-auto max-h-[55vh] rounded-[12px] object-contain" />;
  if (kind === "video") return <video src={url} controls className="max-h-[55vh] w-full rounded-[12px] bg-black" />;
  return <iframe src={url} title={item.title} className="h-[60vh] w-full rounded-[12px] border border-border bg-white" />;
}

const Loading = () => (
  <div className="flex items-center justify-center gap-2 rounded-[12px] bg-card-muted py-10 text-sm text-muted-fg">
    <Loader2 className="size-4 animate-spin" /> Đang tải xem trước…
  </div>
);

function DetailDialog({ item, onClose, folders, labels }: { item: LibraryItem; onClose: () => void; folders: string[]; labels: string[] }) {
  const { data, upsert, remove } = useStore();
  const { openTask } = useQuickCreate();
  const toast = useToast();
  const router = useRouter();
  const [draft, setDraft] = useState(item);
  const [confirmDel, setConfirmDel] = useState(false);
  const set = <K extends keyof LibraryItem>(k: K, v: LibraryItem[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const dirty = JSON.stringify({ ...draft, updatedAt: 0, lastOpenedAt: 0, favorite: 0 }) !== JSON.stringify({ ...item, updatedAt: 0, lastOpenedAt: 0, favorite: 0 });
  const tasks = useMemo(() => data.tasks.filter((t) => t.status !== "done" || t.id === draft.taskId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data.tasks, draft.taskId]);
  const linkedNotes = data.notes.filter((n) => n.documentId === item.id);
  const linkedTask = data.tasks.find((t) => t.id === draft.taskId);

  const open = async (download = false) => {
    try {
      if (item.kind === "link") window.open(item.url, "_blank", "noopener,noreferrer");
      else {
        const u = await fileUrl(item, { download });
        if (!u) throw new Error("Không tìm thấy file");
        const a = document.createElement("a");
        a.href = u;
        a.target = "_blank";
        a.rel = "noopener";
        if (download || u.startsWith("blob:")) a.download = item.fileName;
        if (!download && !u.startsWith("blob:")) a.removeAttribute("download");
        a.click();
        if (u.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(u), 60_000);
      }
    } catch (e) {
      toast({ kind: "error", title: "Không mở được tài liệu", description: (e as Error).message });
    }
  };

  const save = () => {
    if (!draft.title.trim()) return toast({ kind: "error", title: "Vui lòng nhập tên tài liệu" });
    let url = draft.url;
    if (draft.kind === "link") {
      const n = normalizeUrl(draft.url);
      if (!n) return toast({ kind: "error", title: "Đường link không hợp lệ" });
      url = n;
    }
    upsert("library", { ...draft, url, title: draft.title.trim(), folder: draft.folder.trim() });
    toast({ kind: "success", title: "Đã lưu tài liệu" });
    onClose();
  };

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        size="lg"
        title={
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{item.title}</span>
          </span>
        }
        footer={
          <>
            <Button variant="ghost" className="mr-auto text-danger" onClick={() => setConfirmDel(true)}>
              <Trash2 /> Xóa
            </Button>
            {item.kind === "file" ? (
              <>
                <Button variant="outline" onClick={() => open(false)}>
                  <ExternalLink /> Mở
                </Button>
                <Button variant="outline" onClick={() => open(true)}>
                  <Download /> Tải xuống
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => open(false)}>
                <ExternalLink /> Mở link
              </Button>
            )}
            <Button onClick={save} disabled={!dirty}>
              Lưu
            </Button>
          </>
        }
      >
        <Preview item={item} />
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-fg">
          <span>{DOC_TYPE_META[docType(item)].label}</span>
          {item.kind === "file" && <span>{item.fileName}</span>}
          {item.size > 0 && <span>{formatBytes(item.size)}</span>}
          <span>Thêm ngày {fmt(item.createdAt, "dd/MM/yyyy")}</span>
          {item.lastOpenedAt && <span>Mở gần nhất {fmt(item.lastOpenedAt, "dd/MM HH:mm")}</span>}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Tên tài liệu">
            <Input value={draft.title} onChange={(e) => set("title", e.target.value)} maxLength={300} />
          </Field>
          {draft.kind === "link" ? (
            <Field label="Đường link">
              <Input value={draft.url} onChange={(e) => set("url", e.target.value)} />
            </Field>
          ) : (
            <div />
          )}
          <Field label="Thư mục (môn học / dự án)">
            <Input value={draft.folder} onChange={(e) => set("folder", e.target.value)} list="lib-folders" placeholder="Không có thư mục" maxLength={60} />
            <datalist id="lib-folders">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Field>
          <Field label="Liên kết nhiệm vụ">
            <Select value={draft.taskId ?? ""} onChange={(e) => set("taskId", e.target.value || null)}>
              <option value="">Không liên kết</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
            {linkedTask && (
              <button className="mt-1 text-xs font-medium text-primary-strong hover:underline dark:text-accent" onClick={() => openTask({ task: linkedTask })}>
                Mở nhiệm vụ →
              </button>
            )}
          </Field>
          <Field label="Nhãn" className="sm:col-span-2">
            <TagInput value={draft.labels} onChange={(v) => set("labels", v)} suggestions={labels} />
          </Field>
          <Field label="Ghi chú cho tài liệu" className="sm:col-span-2">
            <Textarea value={draft.notes} onChange={(e) => set("notes", e.target.value)} rows={3} placeholder="Tóm tắt, trang cần đọc, ý chính…" />
          </Field>
        </div>
        {linkedNotes.length > 0 && (
          <div className="mt-3">
            <p className="mb-1 text-sm font-bold">Ghi chú liên kết</p>
            {linkedNotes.map((n) => (
              <button key={n.id} className="block text-sm text-primary-strong hover:underline dark:text-accent" onClick={() => router.push(`/notes?id=${n.id}`)}>
                {n.title || "Ghi chú chưa đặt tên"}
              </button>
            ))}
          </div>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa tài liệu?"
        message={item.kind === "file" ? "File sẽ bị xóa vĩnh viễn khỏi kho lưu trữ." : "Link sẽ bị xóa khỏi thư viện."}
        onConfirm={() => {
          remove("library", item.id);
          toast({ kind: "success", title: "Đã xóa tài liệu" });
          onClose();
        }}
      />
    </>
  );
}

function LibraryInner() {
  const { data, upsert, user, mode } = useStore();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sort, setSort] = useState<Sort>("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [q, setQ] = useState("");
  const [uploading, setUploading] = useState<{ id: string; name: string }[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState({ url: "", title: "", folder: "" });
  const [folderDialog, setFolderDialog] = useState(false);
  const [newFolder, setNewFolder] = useState("");
  const [extraFolders, setExtraFolders] = useState<string[]>([]);

  const paramId = params.get("id");
  useEffect(() => {
    if (paramId && data.library.some((d) => d.id === paramId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDetailId(paramId);
      router.replace("/library");
    }
  }, [paramId, data.library, router]);

  const folders = useMemo(() => [...new Set([...data.library.map((d) => d.folder).filter(Boolean), ...extraFolders])].sort((a, b) => a.localeCompare(b, "vi")), [data.library, extraFolders]);
  const labels = useMemo(() => [...new Set(data.library.flatMap((d) => d.labels))].sort((a, b) => a.localeCompare(b, "vi")), [data.library]);
  const currentFolder = filter.kind === "folder" ? filter.name : "";

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    let xs = data.library.filter((d) => {
      if (filter.kind === "favorite" && !d.favorite) return false;
      if (filter.kind === "recent" && !d.lastOpenedAt) return false;
      if (filter.kind === "folder" && d.folder !== filter.name) return false;
      if (filter.kind === "label" && !d.labels.includes(filter.name)) return false;
      if (!matchType(d, typeFilter)) return false;
      if (s && ![d.title, d.fileName, d.url, d.notes, d.folder, ...d.labels].some((x) => x.toLowerCase().includes(s))) return false;
      return true;
    });
    if (filter.kind === "recent") xs = xs.sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "")).slice(0, 30);
    else if (sort === "name") xs = xs.sort((a, b) => a.title.localeCompare(b.title, "vi"));
    else if (sort === "size") xs = xs.sort((a, b) => b.size - a.size);
    else xs = xs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return xs;
  }, [data.library, filter, typeFilter, sort, q]);

  const recent = useMemo(() => data.library.filter((d) => d.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "")).slice(0, 4), [data.library]);
  const totalSize = data.library.reduce((a, d) => a + d.size, 0);

  const openDetail = (d: LibraryItem) => {
    upsert("library", { ...d, lastOpenedAt: nowISO() });
    setDetailId(d.id);
  };

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    for (const f of list) {
      if (f.size > MAX_FILE_BYTES) {
        toast({ kind: "error", title: `“${f.name}” lớn hơn ${MAX_FILE_MB} MB` });
        continue;
      }
      const item = newLibraryItem({ kind: "file", title: f.name.replace(/\.[^.]+$/, "").slice(0, 300) || f.name, fileName: f.name, mimeType: f.type, size: f.size, folder: currentFolder });
      setUploading((u) => [...u, { id: item.id, name: f.name }]);
      try {
        const storagePath = await uploadFile(f, item.id, mode === "account" ? (user?.id ?? null) : null);
        upsert("library", { ...item, storagePath });
      } catch (e) {
        const msg = (e as Error).message;
        toast({
          kind: "error",
          title: `Không tải lên được “${f.name}”`,
          description: /bucket|not found/i.test(msg) ? "Kho lưu trữ chưa được tạo. Hãy chạy file supabase/migrations/0002_phase2.sql." : msg,
        });
      } finally {
        setUploading((u) => u.filter((x) => x.id !== item.id));
      }
    }
    if (list.length) toast({ kind: "success", title: "Đã tải lên tài liệu" });
  };

  const addLink = () => {
    const url = normalizeUrl(link.url);
    if (!url) return toast({ kind: "error", title: "Đường link không hợp lệ" });
    upsert("library", newLibraryItem({ kind: "link", url, title: (link.title.trim() || titleFromUrl(url)).slice(0, 300), folder: link.folder.trim() }));
    setLink({ url: "", title: "", folder: "" });
    setLinkOpen(false);
    toast({ kind: "success", title: "Đã lưu link" });
  };

  const isActive = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter);
  const sideItem = (f: Filter, icon: React.ReactNode, label: string, count?: number) => (
    <button
      key={label}
      onClick={() => setFilter(f)}
      className={cn("flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-sm font-medium transition [&_svg]:size-4", isActive(f) ? "bg-secondary text-secondary-fg" : "hover:bg-card-muted")}
    >
      <span className={isActive(f) ? "" : "text-muted-fg"}>{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {count != null && <span className="tabular text-xs text-muted-fg">{count}</span>}
    </button>
  );
  const detail = detailId ? data.library.find((d) => d.id === detailId) : null;

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className="relative"
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight sm:text-[32px]">Tài liệu</h1>
          <p className="mt-1.5 text-[15px] text-muted-fg">Lưu file học tập và link quan trọng ở một nơi. Kéo thả file vào đây để tải lên.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setLinkOpen(true)}>
            <Link2 /> Thêm link
          </Button>
          <Button onClick={() => fileRef.current?.click()}>
            <Upload /> Tải file lên
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ACCEPT}
            hidden
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Card className="h-fit p-2.5">
          {sideItem({ kind: "all" }, <Inbox />, "Tất cả tài liệu", data.library.length)}
          {sideItem({ kind: "favorite" }, <Star />, "Yêu thích", data.library.filter((d) => d.favorite).length)}
          {sideItem({ kind: "recent" }, <Clock />, "Xem gần đây")}
          <div className="mt-3 mb-1 flex items-center justify-between px-3">
            <span className="text-xs font-bold tracking-wide text-muted-fg uppercase">Thư mục</span>
            <button className="text-muted-fg hover:text-fg" aria-label="Thư mục mới" title="Thư mục mới" onClick={() => setFolderDialog(true)}>
              <FolderPlus className="size-4" />
            </button>
          </div>
          {folders.length === 0 && <p className="px-3 py-1 text-xs text-muted-fg">Chưa có thư mục</p>}
          {folders.map((f) => sideItem({ kind: "folder", name: f }, <Folder />, f, data.library.filter((d) => d.folder === f).length))}
          {labels.length > 0 && (
            <>
              <p className="mt-3 mb-1 px-3 text-xs font-bold tracking-wide text-muted-fg uppercase">Nhãn</p>
              {labels.map((l) => sideItem({ kind: "label", name: l }, <Hash />, l))}
            </>
          )}
          <p className="mt-3 border-t border-border px-3 pt-2.5 text-xs text-muted-fg">
            Đã dùng {formatBytes(totalSize)} · tối đa {MAX_FILE_MB} MB/file
            {mode === "guest" && <span className="mt-1 block">File dùng thử được lưu trên trình duyệt này và sẽ tự chuyển lên tài khoản khi bạn đăng ký.</span>}
          </p>
        </Card>

        <div className="min-w-0 space-y-4">
          {filter.kind === "all" && !q && recent.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-bold">Xem gần đây</p>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {recent.map((d) => (
                  <button key={d.id} onClick={() => openDetail(d)} className="flex items-center gap-3 rounded-[14px] border border-border bg-card p-3 text-left transition hover:shadow-pop">
                    <TypeBadge item={d} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{d.title}</span>
                      <span className="text-xs text-muted-fg">{fmt(d.lastOpenedAt!, "dd/MM HH:mm")}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Card className="flex flex-col gap-2.5 p-2.5 md:flex-row md:items-center">
            <label className="relative flex flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 size-4 text-muted-fg" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, nhãn, ghi chú…" className="h-9 pl-9" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented<TypeFilter>
                size="sm"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: "all", label: "Tất cả" },
                  { value: "doc", label: "Tài liệu" },
                  { value: "image", label: "Ảnh & video" },
                  { value: "link", label: "Link" },
                ]}
              />
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-8 w-auto text-xs" aria-label="Sắp xếp">
                <option value="updated">Mới cập nhật</option>
                <option value="name">Tên A–Z</option>
                <option value="size">Dung lượng</option>
              </Select>
              <Segmented<"grid" | "list">
                size="sm"
                value={view}
                onChange={setView}
                options={[
                  { value: "grid", label: "", icon: <LayoutGrid aria-label="Dạng lưới" /> },
                  { value: "list", label: "", icon: <ListIcon aria-label="Dạng danh sách" /> },
                ]}
              />
            </div>
          </Card>

          {uploading.length > 0 && (
            <Card className="space-y-1.5 p-3">
              {uploading.map((u) => (
                <p key={u.id} className="flex items-center gap-2 text-sm">
                  <Loader2 className="size-4 animate-spin text-primary" /> Đang tải lên {u.name}…
                </p>
              ))}
            </Card>
          )}

          {items.length === 0 ? (
            <Card>
              <EmptyState
                icon={<BookOpen />}
                title={data.library.length ? "Không có tài liệu phù hợp" : "Thư viện đang trống"}
                description={data.library.length ? "Thử bộ lọc hoặc từ khóa khác." : "Tải lên PDF, Word, Excel, PowerPoint, hình ảnh hoặc lưu link website, YouTube, Google Drive."}
                className="py-14"
                action={
                  !data.library.length && (
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setLinkOpen(true)}>
                        <Link2 /> Thêm link
                      </Button>
                      <Button onClick={() => fileRef.current?.click()}>
                        <Upload /> Tải file lên
                      </Button>
                    </div>
                  )
                }
              />
            </Card>
          ) : view === "grid" ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((d) => (
                <Card key={d.id} className="group relative cursor-pointer p-4 transition hover:shadow-pop" onClick={() => openDetail(d)}>
                  <button
                    className={cn("absolute top-3 right-3 rounded-full p-1.5 transition hover:bg-card-muted", d.favorite ? "text-[#E0A100]" : "text-muted-fg opacity-0 group-hover:opacity-100 focus:opacity-100")}
                    aria-label={d.favorite ? "Bỏ yêu thích" : "Yêu thích"}
                    onClick={(e) => {
                      e.stopPropagation();
                      upsert("library", { ...d, favorite: !d.favorite });
                    }}
                  >
                    <Star className={cn("size-4", d.favorite && "fill-current")} />
                  </button>
                  <TypeBadge item={d} />
                  <p className="mt-3 line-clamp-2 pr-6 font-bold">{d.title}</p>
                  <p className="mt-1 truncate text-xs text-muted-fg">
                    {DOC_TYPE_META[docType(d)].label}
                    {d.size > 0 && ` · ${formatBytes(d.size)}`} · {fmt(d.createdAt, "dd/MM/yyyy")}
                  </p>
                  {(d.folder || d.labels.length > 0) && (
                    <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted-fg">
                      {d.folder && (
                        <span className="flex items-center gap-1 rounded-full bg-card-muted px-2 py-0.5">
                          <Folder className="size-3" />
                          {d.folder}
                        </span>
                      )}
                      {d.labels.slice(0, 3).map((l) => (
                        <span key={l} className="rounded-full bg-secondary/70 px-2 py-0.5 text-secondary-fg">
                          #{l}
                        </span>
                      ))}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          ) : (
            <Card className="divide-y divide-border">
              {items.map((d) => (
                <div key={d.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openDetail(d)} onClick={() => openDetail(d)} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-card-muted/60">
                  <TypeBadge item={d} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{d.title}</p>
                    <p className="truncate text-xs text-muted-fg">
                      {DOC_TYPE_META[docType(d)].label}
                      {d.folder && ` · ${d.folder}`}
                      {d.labels.length > 0 && ` · ${d.labels.map((l) => "#" + l).join(" ")}`}
                    </p>
                  </div>
                  <span className="hidden text-xs text-muted-fg sm:block">{d.size > 0 ? formatBytes(d.size) : ""}</span>
                  <span className="hidden w-24 text-right text-xs text-muted-fg sm:block">{fmt(d.updatedAt, "dd/MM/yyyy")}</span>
                  <button
                    className={cn("rounded-full p-1.5 hover:bg-card", d.favorite ? "text-[#E0A100]" : "text-muted-fg")}
                    aria-label={d.favorite ? "Bỏ yêu thích" : "Yêu thích"}
                    onClick={(e) => {
                      e.stopPropagation();
                      upsert("library", { ...d, favorite: !d.favorite });
                    }}
                  >
                    <Star className={cn("size-4", d.favorite && "fill-current")} />
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-primary/15 backdrop-blur-[1px]">
          <div className="rounded-[20px] border-2 border-dashed border-primary bg-card px-10 py-8 text-center shadow-pop">
            <Upload className="mx-auto size-8 text-primary" />
            <p className="mt-2 font-bold">Thả file để tải lên{currentFolder && ` vào “${currentFolder}”`}</p>
          </div>
        </div>
      )}

      {detail && <DetailDialog key={detail.id + detail.updatedAt} item={detail} onClose={() => setDetailId(null)} folders={folders} labels={labels} />}

      <Dialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Lưu đường link"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLinkOpen(false)}>
              Hủy
            </Button>
            <Button onClick={addLink} disabled={!link.url.trim()}>
              Lưu link
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Đường link (website, YouTube, Google Drive…)">
            <Input value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="https://" onKeyDown={(e) => e.key === "Enter" && addLink()} />
          </Field>
          <Field label="Tên hiển thị (không bắt buộc)">
            <Input value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} placeholder={link.url ? titleFromUrl(normalizeUrl(link.url) ?? link.url) : "Tự đặt theo link"} maxLength={300} />
          </Field>
          <Field label="Thư mục">
            <Input value={link.folder || currentFolder} onChange={(e) => setLink({ ...link, folder: e.target.value })} list="lib-folders-add" placeholder="Không có thư mục" maxLength={60} />
            <datalist id="lib-folders-add">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={folderDialog}
        onClose={() => setFolderDialog(false)}
        title="Thư mục mới"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFolderDialog(false)}>
              Hủy
            </Button>
            <Button
              disabled={!newFolder.trim()}
              onClick={() => {
                const f = newFolder.trim().slice(0, 60);
                setExtraFolders((x) => [...x, f]);
                setFilter({ kind: "folder", name: f });
                setNewFolder("");
                setFolderDialog(false);
              }}
            >
              Tạo thư mục
            </Button>
          </>
        }
      >
        <Field label="Tên thư mục (môn học, dự án…)">
          <Input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="Ví dụ: Toán cao cấp" maxLength={60} />
        </Field>
        <p className="mt-2 text-xs text-muted-fg">Tài liệu tải lên khi đang mở thư mục sẽ được xếp vào thư mục đó.</p>
      </Dialog>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense>
      <LibraryInner />
    </Suspense>
  );
}
