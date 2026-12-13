"use client";

import React, { useState } from "react";

export interface AdminReview {
  id: number;
  author: string;
  country: string | null;
  rating: number;
  text: string;
  images: string[];
  variantLabel: string | null;
  source: string | null;
  reviewedAt: string | null;
  active: boolean;
}

async function api(csrfToken: string, body: object) {
  const res = await fetch("/api/admin/products/reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Error");
  return data;
}

/** Opiniones con fotos del producto: editar texto, autor y estrellas, ocultar/mostrar, quitar fotos o borrar. */
export function AdminProductReviews({ csrfToken, reviews }: { csrfToken: string; reviews: AdminReview[] }) {
  const [rows, setRows] = useState<AdminReview[]>(reviews);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<AdminReview | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  const run = async (id: number, fn: () => Promise<void>) => {
    setBusy(id);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const save = (r: AdminReview) =>
    run(r.id, async () => {
      await api(csrfToken, { action: "update", id: r.id, author: r.author, rating: r.rating, text: r.text, active: r.active });
      setRows((list) => list.map((x) => (x.id === r.id ? r : x)));
      setEditing(null);
    });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold text-slate-900">⭐ Opiniones con fotos ({rows.length})</h2>
        <span className="text-xs text-slate-500">Las ocultas no se ven en la tienda. Borrar es definitivo (no se vuelve a importar).</span>
      </div>
      {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {rows.length === 0 && <p className="text-sm text-slate-500">Este producto no tiene opiniones.</p>}
      <ul className="space-y-3">
        {rows.map((r) => {
          const isEditing = editing === r.id && draft;
          const cur = isEditing ? draft! : r;
          return (
            <li key={r.id} className={`rounded-xl border p-3 ${r.active ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50 opacity-80"}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {isEditing ? (
                  <>
                    <input className="rounded border border-slate-300 px-2 py-1 text-sm" value={cur.author} maxLength={60} onChange={(e) => setDraft({ ...cur, author: e.target.value })} />
                    <select className="rounded border border-slate-300 px-2 py-1 text-sm" value={cur.rating} onChange={(e) => setDraft({ ...cur, rating: Number(e.target.value) })}>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{"★".repeat(n)}</option>
                      ))}
                    </select>
                  </>
                ) : (
                  <>
                    <strong>{r.author}</strong>
                    <span className="text-amber-500" aria-label={`${r.rating} estrellas`}>{"★".repeat(r.rating)}<span className="text-slate-300">{"★".repeat(5 - r.rating)}</span></span>
                  </>
                )}
                {r.country && <span className="text-xs text-slate-500">{r.country}</span>}
                {r.variantLabel && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{r.variantLabel}</span>}
                {r.reviewedAt && <span className="text-xs text-slate-500">{new Date(r.reviewedAt).toLocaleDateString("es-ES")}</span>}
                {r.source && <span className="text-xs text-slate-400">· {r.source}</span>}
                {!r.active && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-bold text-slate-600">OCULTA</span>}
              </div>
              {isEditing ? (
                <textarea className="mt-2 w-full rounded border border-slate-300 p-2 text-sm" rows={3} maxLength={3000} value={cur.text} onChange={(e) => setDraft({ ...cur, text: e.target.value })} />
              ) : (
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.text || <em className="text-slate-400">(sin texto)</em>}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {r.images.map((u) => (
                  <div key={u} className="relative">
                    <a href={u} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
                    </a>
                    <button
                      type="button"
                      title="Quitar esta foto"
                      disabled={busy === r.id}
                      onClick={() =>
                        confirm("¿Quitar esta foto de la opinión?") &&
                        run(r.id, async () => {
                          const res = await api(csrfToken, { action: "remove_image", id: r.id, url: u });
                          setRows((list) => list.map((x) => (x.id === r.id ? { ...x, images: res.images, active: res.images.length ? x.active : false } : x)));
                        })
                      }
                      className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-red-600 text-xs font-bold text-white shadow"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                {isEditing ? (
                  <>
                    <button type="button" disabled={busy === r.id} className="rounded-lg bg-purple-600 px-3 py-1.5 text-white" onClick={() => save(cur)}>Guardar</button>
                    <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5" onClick={() => setEditing(null)}>Cancelar</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5" onClick={() => { setEditing(r.id); setDraft(r); }}>✏️ Editar</button>
                    <button type="button" disabled={busy === r.id} className="rounded-lg border border-slate-300 px-3 py-1.5" onClick={() => save({ ...r, active: !r.active })}>
                      {r.active ? "🙈 Ocultar" : "👁 Mostrar"}
                    </button>
                    <button
                      type="button"
                      disabled={busy === r.id}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-red-700"
                      onClick={() =>
                        confirm("¿Borrar esta opinión y sus fotos? No se puede deshacer.") &&
                        run(r.id, async () => {
                          await api(csrfToken, { action: "delete", id: r.id });
                          setRows((list) => list.filter((x) => x.id !== r.id));
                        })
                      }
                    >
                      🗑 Borrar
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
