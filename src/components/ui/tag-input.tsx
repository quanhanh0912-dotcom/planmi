"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Badge, Input } from "./primitives";

/** Ô nhập nhãn: Enter hoặc dấu phẩy để thêm, gợi ý từ nhãn đã có */
export function TagInput({ value, onChange, suggestions = [], placeholder = "Thêm nhãn rồi nhấn Enter" }: { value: string[]; onChange: (v: string[]) => void; suggestions?: string[]; placeholder?: string }) {
  const [input, setInput] = useState("");
  const add = (raw: string) => {
    const l = raw.trim().replace(/^#/, "");
    if (l && !value.includes(l)) onChange([...value, l]);
    setInput("");
  };
  const listId = `tags-${suggestions.length}`;
  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((l) => (
            <Badge key={l} className="py-1 text-xs">
              #{l}
              <button type="button" aria-label={`Bỏ nhãn ${l}`} onClick={() => onChange(value.filter((x) => x !== l))}>
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <Input
        value={input}
        list={listId}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(",")) add(v.slice(0, -1));
          else setInput(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(input);
          }
        }}
        onBlur={() => input.trim() && add(input)}
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !value.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
