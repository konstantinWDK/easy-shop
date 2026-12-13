"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, ListChecks } from "lucide-react";

export interface FeatureCatalogItem {
  id: number;
  name: string;
  values: Array<{ id: number; value: string }>;
}

export interface AssignedFeatureItem {
  featureId: number;
  featureName: string;
  featureValueId: number;
  valueName: string;
}

export function AdminProductFeatures({
  csrfToken,
  productId,
  catalog,
  initialAssigned,
}: {
  csrfToken: string;
  productId: number;
  catalog: FeatureCatalogItem[];
  initialAssigned: AssignedFeatureItem[];
}) {
  const router = useRouter();
  const [features, setFeatures] = useState<FeatureCatalogItem[]>(catalog);
  const [assigned, setAssigned] = useState<AssignedFeatureItem[]>(initialAssigned);
  const [selectedFeatureId, setSelectedFeatureId] = useState<number>(
    catalog[0]?.id || 0
  );
  const [selectedValueId, setSelectedValueId] = useState<string>("");
  const [customValue, setCustomValue] = useState("");
  const [newFeatureName, setNewFeatureName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const currentFeature = features.find((f) => f.id === selectedFeatureId) || null;

  async function postApi(body: Record<string, unknown>) {
    const res = await fetch("/api/admin/products/features", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csrfToken, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || "Error");
    return data;
  }

  async function handleCreateFeature() {
    if (!newFeatureName.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await postApi({
        action: "create_feature",
        name: newFeatureName.trim(),
      });
      const created: FeatureCatalogItem = {
        id: res.feature.id,
        name: res.feature.name,
        values: [],
      };
      setFeatures((prev) =>
        prev.some((f) => f.id === created.id) ? prev : [...prev, created]
      );
      setSelectedFeatureId(created.id);
      setSelectedValueId("");
      setNewFeatureName("");
      setMsg("Característica creada.");
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAssign() {
    if (!selectedFeatureId) return;
    if (!selectedValueId && !customValue.trim()) {
      setMsg("Elige un valor existente o escribe uno nuevo.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const res = await postApi({
        action: "assign_feature",
        productId,
        featureId: selectedFeatureId,
        ...(selectedValueId
          ? { featureValueId: Number(selectedValueId) }
          : { customValue: customValue.trim() }),
      });
      const item: AssignedFeatureItem = res.assigned;
      setAssigned((prev) =>
        prev.some(
          (x) =>
            x.featureId === item.featureId &&
            x.featureValueId === item.featureValueId
        )
          ? prev
          : [...prev, item]
      );
      if (customValue.trim()) {
        setFeatures((prev) =>
          prev.map((f) =>
            f.id === item.featureId &&
            !f.values.some((v) => v.id === item.featureValueId)
              ? {
                  ...f,
                  values: [
                    ...f.values,
                    { id: item.featureValueId, value: item.valueName },
                  ],
                }
              : f
          )
        );
      }
      setSelectedValueId("");
      setCustomValue("");
      setMsg("Característica añadida al producto.");
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(item: AssignedFeatureItem) {
    setBusy(true);
    setMsg("");
    try {
      await postApi({
        action: "remove_feature",
        productId,
        featureId: item.featureId,
        featureValueId: item.featureValueId,
      });
      setAssigned((prev) =>
        prev.filter(
          (x) =>
            !(
              x.featureId === item.featureId &&
              x.featureValueId === item.featureValueId
            )
        )
      );
      setMsg("Característica quitada.");
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-900">
          <ListChecks className="w-4 h-4 text-purple-600" />
          <span>Características técnicas ({assigned.length})</span>
        </h3>
      </div>

      {assigned.length === 0 ? (
        <p className="text-xs text-slate-400">
          Este producto aún no tiene características técnicas asignadas.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {assigned.map((item) => (
            <span
              key={`${item.featureId}-${item.featureValueId}`}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs"
            >
              <span className="font-bold text-slate-700">{item.featureName}:</span>
              <span className="text-slate-900 font-semibold">{item.valueName}</span>
              <button
                type="button"
                onClick={() => handleRemove(item)}
                disabled={busy}
                title="Quitar característica"
                className="text-slate-400 hover:text-red-600 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Añadir característica al producto */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
        <p className="font-extrabold text-slate-800">Añadir característica</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Característica
            </label>
            <select
              value={selectedFeatureId}
              onChange={(e) => {
                setSelectedFeatureId(Number(e.target.value));
                setSelectedValueId("");
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value={0}>Selecciona...</option>
              {features.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Valor existente
            </label>
            <select
              value={selectedValueId}
              onChange={(e) => {
                setSelectedValueId(e.target.value);
                if (e.target.value) setCustomValue("");
              }}
              disabled={!currentFeature}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">— o escribe uno nuevo —</option>
              {(currentFeature?.values || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.value}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              O nuevo valor
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customValue}
                onChange={(e) => {
                  setCustomValue(e.target.value);
                  if (e.target.value) setSelectedValueId("");
                }}
                placeholder="Ej: PVC, 15 cm, +6 años..."
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleAssign}
                disabled={busy || !selectedFeatureId}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-purple-700 text-white font-bold px-3 py-2 disabled:opacity-50 transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir</span>
              </button>
            </div>
          </div>
        </div>

        {/* Crear un nuevo tipo de característica para el futuro */}
        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-600">
            ¿No existe el tipo de característica?
          </span>
          <input
            type="text"
            value={newFeatureName}
            onChange={(e) => setNewFeatureName(e.target.value)}
            placeholder="Nueva característica (ej. Material, Escala)"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs min-w-[220px]"
          />
          <button
            type="button"
            onClick={handleCreateFeature}
            disabled={busy || !newFeatureName.trim()}
            className="rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold px-3 py-1.5 text-xs disabled:opacity-50 transition"
          >
            Crear característica
          </button>
        </div>

        {msg && <p className="text-xs font-semibold text-purple-700">{msg}</p>}
      </div>
    </section>
  );
}
