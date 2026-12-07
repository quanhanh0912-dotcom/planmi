// Lưu trữ file cho Thư viện tài liệu.
// - Khách: IndexedDB trên trình duyệt (đường dẫn "idb:<id>")
// - Tài khoản: Supabase Storage, bucket riêng tư "library", thư mục theo user id

import type { LibraryItem } from "./types";
import { getSupabase } from "./supabase";

export const BUCKET = "library";
export const MAX_FILE_MB = 25;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg,.gif,.webp,.svg,application/pdf,image/*";

// ---------- IndexedDB ----------

const DB_NAME = "planmi-files";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export const idbPut = (id: string, blob: Blob) => idb<void>("readwrite", (s) => s.put(blob, id));
export const idbGet = (id: string) => idb<Blob | undefined>("readonly", (s) => s.get(id));
export const idbDelete = (id: string) => idb<void>("readwrite", (s) => s.delete(id));

// ---------- API chung ----------

function safeName(name: string) {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\w.-]+/g, "_").slice(-120) || "file";
}

/** Tải file lên và trả về storagePath */
export async function uploadFile(file: File, itemId: string, userId: string | null): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`File lớn hơn ${MAX_FILE_MB} MB`);
  const sb = getSupabase();
  if (userId && sb) {
    const path = `${userId}/${itemId}/${safeName(file.name)}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, file, { upsert: true, contentType: file.type || undefined });
    if (error) throw new Error(error.message);
    return path;
  }
  await idbPut(itemId, file);
  return `idb:${itemId}`;
}

/** Lấy URL để xem / tải về. Nhớ revokeObjectURL với URL dạng blob: khi không dùng nữa. */
export async function fileUrl(item: LibraryItem, opts: { download?: boolean } = {}): Promise<string | null> {
  if (!item.storagePath) return null;
  if (item.storagePath.startsWith("idb:")) {
    const blob = await idbGet(item.storagePath.slice(4));
    return blob ? URL.createObjectURL(blob) : null;
  }
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.storage
    .from(BUCKET)
    .createSignedUrl(item.storagePath, 60 * 60, opts.download ? { download: item.fileName || true } : undefined);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function deleteFile(item: LibraryItem) {
  if (!item.storagePath) return;
  if (item.storagePath.startsWith("idb:")) {
    await idbDelete(item.storagePath.slice(4)).catch(() => {});
    return;
  }
  await getSupabase()?.storage.from(BUCKET).remove([item.storagePath]);
}

/** Chuyển file dùng thử (IndexedDB) lên Supabase khi người dùng tạo tài khoản */
export async function migrateGuestFiles(items: LibraryItem[], userId: string): Promise<LibraryItem[]> {
  const out: LibraryItem[] = [];
  for (const it of items) {
    if (!it.storagePath?.startsWith("idb:")) continue;
    try {
      const blob = await idbGet(it.storagePath.slice(4));
      if (!blob) continue;
      const file = new File([blob], it.fileName || "file", { type: it.mimeType });
      const path = await uploadFile(file, it.id, userId);
      await idbDelete(it.storagePath.slice(4));
      out.push({ ...it, storagePath: path });
    } catch (e) {
      console.error("Không chuyển được file", it.fileName, e);
    }
  }
  return out;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export type PreviewKind = "pdf" | "image" | "text" | "video" | "youtube" | "office" | "none";

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function previewKind(item: LibraryItem): PreviewKind {
  if (item.kind === "link") return youtubeId(item.url) ? "youtube" : "none";
  const t = item.mimeType;
  const n = item.fileName.toLowerCase();
  if (t === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("text/") || /\.(txt|md|csv)$/.test(n)) return "text";
  if (/\.(docx?|xlsx?|pptx?)$/.test(n)) return "office";
  return "none";
}

export type DocType = "pdf" | "word" | "excel" | "powerpoint" | "image" | "video" | "text" | "youtube" | "drive" | "link" | "file";

export function docType(item: LibraryItem): DocType {
  if (item.kind === "link") {
    if (youtubeId(item.url)) return "youtube";
    if (/drive\.google\.com|docs\.google\.com/.test(item.url)) return "drive";
    return "link";
  }
  const n = item.fileName.toLowerCase();
  const t = item.mimeType;
  if (t === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (/\.docx?$/.test(n)) return "word";
  if (/\.(xlsx?|csv)$/.test(n)) return "excel";
  if (/\.pptx?$/.test(n)) return "powerpoint";
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("text/") || /\.(txt|md)$/.test(n)) return "text";
  return "file";
}

export const DOC_TYPE_META: Record<DocType, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "#E5484D" },
  word: { label: "Word", color: "#2B6CD8" },
  excel: { label: "Excel", color: "#1F8A4C" },
  powerpoint: { label: "PowerPoint", color: "#E2622B" },
  image: { label: "Hình ảnh", color: "#9B59D0" },
  video: { label: "Video", color: "#D6409F" },
  text: { label: "Văn bản", color: "#5B6B63" },
  youtube: { label: "YouTube", color: "#E5302B" },
  drive: { label: "Google Drive", color: "#1A73E8" },
  link: { label: "Website", color: "#1F9C96" },
  file: { label: "File", color: "#5B6B63" },
};
