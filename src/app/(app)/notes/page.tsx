"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckSquare,
  Folder,
  FolderPlus,
  Hash,
  Inbox,
  MoreHorizontal,
  NotebookPen,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { Note } from "@/lib/types";
import { newNote, newTask } from "@/lib/defaults";
import { capitalize, cn, fmt, LEVEL_LABEL, nowISO } from "@/lib/utils";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, EmptyState, Field, Input, Select } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { MenuItem, Popover } from "@/components/ui/popover";
import { TagInput } from "@/components/ui/tag-input";
import { useToast } from "@/components/ui/toast";

const NoteEditor = dynamic(() => import("@/components/notes/note-editor").then((m) => m.NoteEditor), {
  ssr: false,
  loading: () => <div className="min-h-[50vh] px-5 py-4 text-sm text-muted-fg">Đang tải trình soạn thảo…</div>,
});

type Filter = { kind: "all" } | { kind: "pinned" } | { kind: "folder"; name: string } | { kind: "label"; name: string };

function relTime(iso: string, today: string) {
  const d = iso.slice(0, 10);
  if (d === today) return fmt(iso, "HH:mm");
  return fmt(iso, "dd/MM/yyyy");
}

function NotesInner() {
  const { data, upsert, remove, today } = useStore();
  const { openTask } = useQuickCreate();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [q, setQ] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [folderDialog, setFolderDialog] = useState(false);
  const [newFolder, setNewFolder] = useState("");
  const [extraFolders, setExtraFolders] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [draft, setDraft] = useState<{ id: string; patch: Partial<Note> } | null>(null);

  // Mở ghi chú từ thanh tìm kiếm (?id=)
  const paramId = params.get("id");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (paramId) setSelectedId(paramId);
  }, [paramId]);

  const folders = useMemo(() => [...new Set([...data.notes.map((n) => n.folder).filter(Boolean), ...extraFolders])].sort((a, b) => a.localeCompare(b, "vi")), [data.notes, extraFolders]);
  const labels = useMemo(() => [...new Set(data.notes.flatMap((n) => n.labels))].sort((a, b) => a.localeCompare(b, "vi")), [data.notes]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.notes
      .filter((n) => {
        if (filter.kind === "pinned" && !n.pinned) return false;
        if (filter.kind === "folder" && n.folder !== filter.name) return false;
        if (filter.kind === "label" && !n.labels.includes(filter.name)) return false;
        if (s && !(n.title.toLowerCase().includes(s) || n.plainText.toLowerCase().includes(s) || n.labels.some((l) => l.toLowerCase().includes(s)))) return false;
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [data.notes, filter, q]);

  const stored = data.notes.find((n) => n.id === selectedId) ?? null;

  // ---------- Tự động lưu ----------
  const pending = useRef<{ id: string; patch: Partial<Note> } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesRef = useRef(data.notes);
  useEffect(() => {
    notesRef.current = data.notes;
  }, [data.notes]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    setDraft(null);
    if (!p) return;
    const base = notesRef.current.find((n) => n.id === p.id);
    if (base) upsert("notes", { ...base, ...p.patch });
    setSaveState("saved");
  }, [upsert]);

  const patchNote = useCallback(
    (id: string, patch: Partial<Note>, immediate = false) => {
      if (pending.current && pending.current.id !== id) flush();
      pending.current = { id, patch: { ...(pending.current?.patch ?? {}), ...patch } };
      setSaveState("saving");
      setDraft(pending.current);
      if (timer.current) clearTimeout(timer.current);
      if (immediate) flush();
      else timer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  useEffect(() => {
    const onUnload = () => flush();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      flush();
    };
  }, [flush]);

  // Ghi chú đang hiển thị = bản đã lưu + phần đang chờ lưu
  const note: Note | null = stored ? { ...stored, ...(draft?.id === stored.id ? draft.patch : {}) } : null;

  const select = (id: string | null) => {
    flush();
    setSelectedId(id);
    if (params.get("id")) router.replace("/notes");
  };

  const create = () => {
    const n = newNote({ folder: filter.kind === "folder" ? filter.name : "", labels: filter.kind === "label" ? [filter.name] : [], pinned: filter.kind === "pinned" });
    upsert("notes", n);
    select(n.id);
  };

  const toTask = () => {
    if (!note) return;
    flush();
    const title = note.title.trim() || note.plainText.split("\n").find((l) => l.trim())?.trim().slice(0, 200) || "Nhiệm vụ từ ghi chú";
    const task = newTask({ title, notes: note.plainText.slice(0, 5000), labels: note.labels, goalId: note.goalId, dueDate: today });
    upsert("tasks", task);
    toast({ kind: "success", title: "Đã tạo nhiệm vụ từ ghi chú" });
    openTask({ task });
  };

  const goals = useMemo(() => [...data.goals].sort((a, b) => b.periodStart.localeCompare(a.periodStart)), [data.goals]);
  const docs = useMemo(() => [...data.library].sort((a, b) => a.title.localeCompare(b.title, "vi")), [data.library]);

  const sideItem = (active: boolean, onClick: () => void, icon: React.ReactNode, label: string, count?: number) => (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-sm font-medium transition [&_svg]:size-4",
        active ? "bg-secondary text-secondary-fg" : "text-fg hover:bg-card-muted",
      )}
    >
      <span className={active ? "" : "text-muted-fg"}>{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {count != null && <span className="tabular text-xs text-muted-fg">{count}</span>}
    </button>
  );

  const isActive = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter);

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight sm:text-[32px]">Ghi chú</h1>
          <p className="mt-1.5 text-[15px] text-muted-fg">Ghi lại ý tưởng, bài học và kế hoạch. Mọi thay đổi được tự động lưu.</p>
        </div>
        <Button onClick={create}>
          <Plus /> Ghi chú mới
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[200px_270px_minmax(0,1fr)]">
        {/* Thư mục & nhãn */}
        <Card className={cn("h-fit p-2.5", note && "hidden lg:block")}>
          {sideItem(isActive({ kind: "all" }), () => setFilter({ kind: "all" }), <Inbox />, "Tất cả ghi chú", data.notes.length)}
          {sideItem(isActive({ kind: "pinned" }), () => setFilter({ kind: "pinned" }), <Pin />, "Đã ghim", data.notes.filter((n) => n.pinned).length)}
          <div className="mt-3 mb-1 flex items-center justify-between px-3">
            <span className="text-xs font-bold tracking-wide text-muted-fg uppercase">Thư mục</span>
            <button className="text-muted-fg hover:text-fg" aria-label="Thư mục mới" title="Thư mục mới" onClick={() => setFolderDialog(true)}>
              <FolderPlus className="size-4" />
            </button>
          </div>
          {folders.length === 0 && <p className="px-3 py-1 text-xs text-muted-fg">Chưa có thư mục</p>}
          {folders.map((f) => sideItem(isActive({ kind: "folder", name: f }), () => setFilter({ kind: "folder", name: f }), <Folder />, f, data.notes.filter((n) => n.folder === f).length))}
          {labels.length > 0 && (
            <>
              <p className="mt-3 mb-1 px-3 text-xs font-bold tracking-wide text-muted-fg uppercase">Nhãn</p>
              {labels.map((l) => sideItem(isActive({ kind: "label", name: l }), () => setFilter({ kind: "label", name: l }), <Hash />, l))}
            </>
          )}
        </Card>

        {/* Danh sách */}
        <Card className={cn("flex h-fit max-h-[calc(100vh-200px)] flex-col overflow-hidden", note && "hidden lg:flex")}>
          <div className="border-b border-border p-2.5">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 size-4 text-muted-fg" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong ghi chú…" className="h-9 pl-9" />
            </label>
          </div>
          <div className="scroll-soft flex-1 overflow-y-auto p-1.5">
            {list.length === 0 ? (
              <EmptyState icon={<NotebookPen />} title={data.notes.length ? "Không có ghi chú phù hợp" : "Chưa có ghi chú"} description={data.notes.length ? "Thử từ khóa hoặc thư mục khác." : "Tạo ghi chú đầu tiên của bạn."} className="py-8" />
            ) : (
              list.map((n) => {
                const shown = n.id === note?.id ? note : n;
                return (
                  <button
                    key={n.id}
                    onClick={() => select(n.id)}
                    className={cn("block w-full rounded-[12px] px-3 py-2.5 text-left transition", n.id === selectedId ? "bg-secondary/70" : "hover:bg-card-muted")}
                  >
                    <span className="flex items-center gap-1.5">
                      {n.pinned && <Pin className="size-3.5 shrink-0 fill-current text-[#E0A100]" />}
                      <span className="truncate font-semibold">{shown.title || "Ghi chú chưa đặt tên"}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-sm text-muted-fg">{shown.plainText.slice(0, 160) || "Chưa có nội dung"}</span>
                    <span className="mt-1 flex items-center gap-2 text-xs text-muted-fg">
                      {relTime(n.updatedAt, today)}
                      {n.folder && (
                        <span className="flex items-center gap-1">
                          <Folder className="size-3" />
                          {n.folder}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Trình soạn thảo */}
        <Card className={cn("min-w-0 overflow-hidden", !note && "hidden lg:block")}>
          {note ? (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Quay lại" onClick={() => select(null)}>
                  <ArrowLeft />
                </Button>
                <span className="flex-1 truncate text-xs text-muted-fg">
                  {saveState === "saving" ? "Đang lưu…" : `Đã lưu · ${capitalize(fmt(note.updatedAt, "EEEE dd/MM, HH:mm"))}`}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label={note.pinned ? "Bỏ ghim" : "Ghim"} title={note.pinned ? "Bỏ ghim" : "Ghim"} onClick={() => patchNote(note.id, { pinned: !note.pinned }, true)}>
                  {note.pinned ? <PinOff /> : <Pin />}
                </Button>
                <Button variant="outline" size="sm" onClick={toTask}>
                  <CheckSquare /> Chuyển thành nhiệm vụ
                </Button>
                <Popover
                  trigger={({ toggle }) => (
                    <Button variant="ghost" size="icon-sm" aria-label="Thêm" onClick={toggle}>
                      <MoreHorizontal />
                    </Button>
                  )}
                >
                  {(close) => (
                    <MenuItem
                      icon={<Trash2 />}
                      className="text-danger"
                      onClick={() => {
                        close();
                        setConfirmDel(true);
                      }}
                    >
                      Xóa ghi chú
                    </MenuItem>
                  )}
                </Popover>
              </div>
              <div className="px-5 pt-4">
                <input
                  value={note.title}
                  onChange={(e) => patchNote(note.id, { title: e.target.value })}
                  placeholder="Tiêu đề ghi chú"
                  maxLength={200}
                  className="w-full bg-transparent text-2xl font-extrabold tracking-tight placeholder:text-muted-fg/60 focus:outline-none"
                />
                <div className="mt-3 grid gap-2.5 text-sm sm:grid-cols-2">
                  <Field label="Thư mục">
                    <Select value={note.folder} onChange={(e) => (e.target.value === "__new" ? setFolderDialog(true) : patchNote(note.id, { folder: e.target.value }, true))} className="h-9">
                      <option value="">Không có thư mục</option>
                      {folders.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                      <option value="__new">+ Thư mục mới…</option>
                    </Select>
                  </Field>
                  <Field label="Liên kết mục tiêu">
                    <Select value={note.goalId ?? ""} onChange={(e) => patchNote(note.id, { goalId: e.target.value || null }, true)} className="h-9">
                      <option value="">Không liên kết</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          [{LEVEL_LABEL[g.level]}] {g.title}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Liên kết tài liệu">
                    <Select value={note.documentId ?? ""} onChange={(e) => patchNote(note.id, { documentId: e.target.value || null }, true)} className="h-9">
                      <option value="">Không liên kết</option>
                      {docs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Nhãn">
                    <TagInput value={note.labels} onChange={(v) => patchNote(note.id, { labels: v }, true)} suggestions={labels} placeholder="Thêm nhãn…" />
                  </Field>
                </div>
                {note.documentId && (
                  <button className="mt-2 text-sm font-medium text-primary-strong hover:underline dark:text-accent" onClick={() => router.push(`/library?id=${note.documentId}`)}>
                    Mở tài liệu liên kết →
                  </button>
                )}
              </div>
              <div className="mt-4 border-t border-border">
                <NoteEditor
                  noteId={note.id}
                  content={note.content}
                  onChange={(html, text) => patchNote(note.id, { content: html, plainText: text.slice(0, 20000), updatedAt: nowISO() })}
                  onError={(m) => toast({ kind: "error", title: m })}
                />
              </div>
            </>
          ) : (
            <EmptyState
              icon={<NotebookPen />}
              title="Chọn hoặc tạo một ghi chú"
              description="Hỗ trợ tiêu đề, danh sách, checklist, bảng, hình ảnh và đường link."
              className="py-24"
              action={
                <Button onClick={create}>
                  <Plus /> Ghi chú mới
                </Button>
              }
            />
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa ghi chú?"
        message="Ghi chú sẽ bị xóa vĩnh viễn."
        onConfirm={() => {
          if (!note) return;
          pending.current = null;
          setDraft(null);
          remove("notes", note.id);
          setSelectedId(null);
          toast({ kind: "success", title: "Đã xóa ghi chú" });
        }}
      />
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
                if (note) patchNote(note.id, { folder: f }, true);
                else setFilter({ kind: "folder", name: f });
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
          <Input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="Ví dụ: IELTS" maxLength={60} />
        </Field>
      </Dialog>
    </div>
  );
}

export default function NotesPage() {
  return (
    <Suspense>
      <NotesInner />
    </Suspense>
  );
}
