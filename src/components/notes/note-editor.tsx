"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import {
  Bold,
  Code2,
  Columns3,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Thu nhỏ ảnh trước khi nhúng vào ghi chú (tối đa 1280px) */
async function imageToDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.85);
}

function Tb({ on, onClick, label, children, disabled }: { on?: boolean; onClick: () => void; label: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[8px] text-muted-fg transition hover:bg-card-muted hover:text-fg disabled:opacity-35 [&_svg]:size-4",
        on && "bg-secondary text-secondary-fg hover:bg-secondary",
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px shrink-0 bg-border" />;

function Toolbar({ editor, onError }: { editor: Editor; onError: (m: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      table: e.isActive("table"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const raw = window.prompt("Nhập đường link (để trống để bỏ link)", prev ?? "https://");
    if (raw === null) return;
    const url = raw.trim();
    if (!url || url === "https://") return c().extendMarkRange("link").unsetLink().run();
    const href = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`;
    c().extendMarkRange("link").setLink({ href }).run();
  };

  return (
    <div className="scroll-soft flex items-center gap-0.5 overflow-x-auto border-b border-border px-2 py-1.5">
      <Tb label="Hoàn tác" onClick={() => c().undo().run()} disabled={!s.canUndo}>
        <Undo2 />
      </Tb>
      <Tb label="Làm lại" onClick={() => c().redo().run()} disabled={!s.canRedo}>
        <Redo2 />
      </Tb>
      <Sep />
      <Tb label="Tiêu đề 1" on={s.h1} onClick={() => c().toggleHeading({ level: 1 }).run()}>
        <Heading1 />
      </Tb>
      <Tb label="Tiêu đề 2" on={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}>
        <Heading2 />
      </Tb>
      <Tb label="Tiêu đề 3" on={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}>
        <Heading3 />
      </Tb>
      <Sep />
      <Tb label="In đậm (Ctrl+B)" on={s.bold} onClick={() => c().toggleBold().run()}>
        <Bold />
      </Tb>
      <Tb label="In nghiêng (Ctrl+I)" on={s.italic} onClick={() => c().toggleItalic().run()}>
        <Italic />
      </Tb>
      <Tb label="Gạch chân (Ctrl+U)" on={s.underline} onClick={() => c().toggleUnderline().run()}>
        <UnderlineIcon />
      </Tb>
      <Tb label="Gạch ngang" on={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough />
      </Tb>
      <Sep />
      <Tb label="Danh sách" on={s.bullet} onClick={() => c().toggleBulletList().run()}>
        <List />
      </Tb>
      <Tb label="Danh sách số" on={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered />
      </Tb>
      <Tb label="Checklist" on={s.task} onClick={() => c().toggleTaskList().run()}>
        <ListChecks />
      </Tb>
      <Tb label="Trích dẫn" on={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </Tb>
      <Tb label="Khối code" on={s.code} onClick={() => c().toggleCodeBlock().run()}>
        <Code2 />
      </Tb>
      <Tb label="Đường kẻ ngang" onClick={() => c().setHorizontalRule().run()}>
        <Minus />
      </Tb>
      <Sep />
      <Tb label="Chèn / sửa link" on={s.link} onClick={setLink}>
        <Link2 />
      </Tb>
      <Tb label="Chèn hình ảnh" onClick={() => fileRef.current?.click()}>
        <ImagePlus />
      </Tb>
      <Tb label="Chèn bảng" on={s.table} onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        <TableIcon />
      </Tb>
      {s.table && (
        <>
          <Tb label="Thêm hàng" onClick={() => c().addRowAfter().run()}>
            <Rows3 />
          </Tb>
          <Tb label="Thêm cột" onClick={() => c().addColumnAfter().run()}>
            <Columns3 />
          </Tb>
          <Tb label="Xóa hàng" onClick={() => c().deleteRow().run()}>
            <Rows3 className="text-danger" />
          </Tb>
          <Tb label="Xóa cột" onClick={() => c().deleteColumn().run()}>
            <Columns3 className="text-danger" />
          </Tb>
          <Tb label="Xóa bảng" onClick={() => c().deleteTable().run()}>
            <Trash2 className="text-danger" />
          </Tb>
        </>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > 15 * 1024 * 1024) return onError("Ảnh quá lớn (tối đa 15 MB)");
          try {
            const src = await imageToDataUrl(f);
            c().setImage({ src, alt: f.name }).run();
          } catch {
            onError("Không đọc được ảnh này");
          }
        }}
      />
    </div>
  );
}

export function NoteEditor({
  noteId,
  content,
  onChange,
  onError,
}: {
  noteId: string;
  content: string;
  onChange: (html: string, text: string) => void;
  onError: (m: string) => void;
}) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } } }),
      Image.configure({ allowBase64: true }),
      TableKit.configure({ table: { resizable: false } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Bắt đầu viết… (gõ “# ” để tạo tiêu đề, “[] ” để tạo checklist)" }),
    ],
    content,
    editorProps: { attributes: { class: "pm-prose min-h-[50vh] px-5 py-4 focus:outline-none", spellcheck: "false" } },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getHTML(), e.getText({ blockSeparator: "\n" })),
  });

  // Chỉ nạp lại nội dung khi chuyển sang ghi chú khác (tránh nhảy con trỏ khi đang gõ)
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!editor || loadedFor.current === noteId) return;
    loadedFor.current = noteId;
    editor.commands.setContent(content || "", { emitUpdate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, noteId]);

  if (!editor) return <div className="min-h-[50vh] px-5 py-4 text-sm text-muted-fg">Đang tải trình soạn thảo…</div>;
  return (
    <div>
      <Toolbar editor={editor} onError={onError} />
      <EditorContent editor={editor} />
    </div>
  );
}
