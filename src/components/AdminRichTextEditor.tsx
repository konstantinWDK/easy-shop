"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  Code2,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  RemoveFormatting,
  Underline,
} from "lucide-react";

interface AdminRichTextEditorProps {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  minHeightClass?: string;
  placeholder?: string;
}

export function AdminRichTextEditor({
  label,
  value,
  onChange,
  minHeightClass = "min-h-[140px]",
  placeholder = "Escribe aquí...",
}: AdminRichTextEditorProps) {
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== "visual" || !editorRef.current) return;
    if (editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value, mode]);

  function syncFromDom() {
    if (!editorRef.current) return;
    onChange(editorRef.current.innerHTML);
  }

  function exec(command: string, commandValue?: string) {
    if (mode !== "visual" || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, commandValue);
    syncFromDom();
  }

  function insertLink() {
    if (mode !== "visual" || !editorRef.current) return;
    const url = window.prompt("Introduce la URL del enlace:", "https://");
    if (!url || !url.trim()) return;
    exec("createLink", url.trim());
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-700">{label}</label>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
              mode === "visual"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Editor Visual</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("html")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
              mode === "html"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Código HTML</span>
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <div className="rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-purple-600">
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
            <button
              type="button"
              onClick={() => exec("bold")}
              title="Negrita"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exec("italic")}
              title="Cursiva"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exec("underline")}
              title="Subrayado"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-slate-300 mx-0.5" />
            <button
              type="button"
              onClick={() => exec("formatBlock", "h2")}
              title="Título H2"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exec("formatBlock", "h3")}
              title="Subtítulo H3"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Heading3 className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-slate-300 mx-0.5" />
            <button
              type="button"
              onClick={() => exec("insertUnorderedList")}
              title="Lista con viñetas"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exec("insertOrderedList")}
              title="Lista numerada"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={insertLink}
              title="Insertar enlace"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exec("removeFormat")}
              title="Limpiar formato"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <RemoveFormatting className="w-3.5 h-3.5" />
            </button>
          </div>
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={syncFromDom}
            onBlur={syncFromDom}
            data-placeholder={placeholder}
            className={`${minHeightClass} p-3 text-xs text-slate-800 leading-relaxed focus:outline-none prose prose-sm max-w-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_a]:text-purple-700 [&_a]:underline`}
          />
        </div>
      ) : (
        <textarea
          rows={minHeightClass.includes("220") ? 10 : 5}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-slate-950 text-emerald-300 font-mono p-3 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-600"
        />
      )}
    </div>
  );
}
