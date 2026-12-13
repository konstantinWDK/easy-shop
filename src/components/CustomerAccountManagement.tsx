"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  AlertTriangle,
  KeyRound,
  Check,
  X,
} from "lucide-react";
import { SHIPPING_COUNTRIES } from "@/lib/countries";

export interface CustomerProfileData {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  company: string | null;
  newsletter: boolean;
}

export interface CustomerAddressItem {
  id: number;
  alias: string;
  firstName: string;
  lastName: string;
  address1: string;
  address2: string | null;
  postcode: string | null;
  city: string;
  stateName: string | null;
  countryName: string;
  phoneMobile: string | null;
  phone: string | null;
  dni: string | null;
}

export function CustomerProfileSection({
  customer,
  ordersCount,
  addressesCount,
  csrfToken,
}: {
  customer: CustomerProfileData;
  ordersCount: number;
  addressesCount: number;
  csrfToken: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [firstName, setFirstName] = useState(customer.firstName);
  const [lastName, setLastName] = useState(customer.lastName);
  const [email, setEmail] = useState(customer.email);
  const [company, setCompany] = useState(customer.company || "");
  const [newsletter, setNewsletter] = useState(customer.newsletter);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSavedMsg("");
    setSaving(true);
    try {
      const res = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          company: company.trim() || null,
          newsletter,
          ...(showPasswordFields && newPassword
            ? { currentPassword, newPassword }
            : {}),
          csrfToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudieron guardar los cambios.");
      } else {
        setEditing(false);
        setShowPasswordFields(false);
        setCurrentPassword("");
        setNewPassword("");
        setSavedMsg("Datos actualizados correctamente.");
        router.refresh();
      }
    } catch {
      setError("Error de conexión al guardar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Titular de la Cuenta
            </span>
            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setSavedMsg("");
                  setError("");
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded-lg transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar datos
              </button>
            )}
          </div>
          <p className="text-base font-extrabold text-slate-900">
            {customer.firstName} {customer.lastName}
          </p>
          <p className="text-xs text-slate-600">{customer.email}</p>
          {customer.company && (
            <p className="text-xs text-slate-500">Empresa: {customer.company}</p>
          )}
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Pedidos Realizados
          </span>
          <p className="text-2xl font-black text-brand-600 mt-1">{ordersCount}</p>
          <p className="text-xs text-slate-500">Histórico completo migrado y actual</p>
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Direcciones Guardadas
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{addressesCount}</p>
          <p className="text-xs text-slate-500">Envío y facturación</p>
        </div>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-700">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSave}
          className="border-t border-slate-100 pt-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <UserCheck className="w-4 h-4 text-purple-600" />
              Editar datos personales
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setError("");
              }}
              className="text-xs text-slate-500 hover:text-slate-700 font-semibold inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Nombre *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Apellidos *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Empresa (opcional)
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                placeholder="Nombre fiscal o empresa"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={newsletter}
              onChange={(e) => setNewsletter(e.target.checked)}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Quiero recibir novedades, lanzamientos y promociones por email</span>
          </label>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowPasswordFields((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-800"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {showPasswordFields ? "No cambiar contraseña" : "Cambiar contraseña"}
            </button>

            {showPasswordFields && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Contraseña actual
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    placeholder="••••••••"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Nueva contraseña
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    placeholder="Mín. 8 caracteres"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="bg-brand-600 hover:bg-brand-500 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow transition disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2.5 rounded-xl text-xs transition"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const emptyAddressForm = (customer: CustomerProfileData) => ({
  id: 0,
  alias: "Casa",
  firstName: customer.firstName,
  lastName: customer.lastName,
  address1: "",
  address2: "",
  postcode: "",
  city: "",
  stateName: "",
  countryName: "España",
  phoneMobile: "",
  dni: "",
});

export function CustomerAddressesSection({
  addresses,
  customer,
  csrfToken,
}: {
  addresses: CustomerAddressItem[];
  customer: CustomerProfileData;
  csrfToken: string;
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => emptyAddressForm(customer));
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const selectedCountry = SHIPPING_COUNTRIES.find(
    (c) => c.name === form.countryName
  );

  const openNew = () => {
    setError("");
    setStatusMsg("");
    setForm(emptyAddressForm(customer));
    setFormOpen(true);
  };

  const openEdit = (addr: CustomerAddressItem) => {
    setError("");
    setStatusMsg("");
    setForm({
      id: addr.id,
      alias: addr.alias,
      firstName: addr.firstName,
      lastName: addr.lastName,
      address1: addr.address1,
      address2: addr.address2 || "",
      postcode: addr.postcode || "",
      city: addr.city,
      stateName: addr.stateName || "",
      countryName: addr.countryName || "España",
      phoneMobile: addr.phoneMobile || addr.phone || "",
      dni: addr.dni || "",
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setStatusMsg("");
    setSaving(true);
    try {
      const isEdit = form.id > 0;
      const res = await fetch("/api/customer/addresses", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: form.id } : {}),
          alias: form.alias,
          firstName: form.firstName,
          lastName: form.lastName,
          address1: form.address1,
          address2: form.address2.trim() || null,
          postcode: form.postcode.trim() || null,
          city: form.city,
          stateName: form.stateName.trim() || null,
          countryName: form.countryName,
          phoneMobile: form.phoneMobile.trim() || null,
          dni: form.dni.trim() || null,
          csrfToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo guardar la dirección.");
      } else {
        setFormOpen(false);
        setStatusMsg(isEdit ? "Dirección actualizada." : "Dirección añadida.");
        router.refresh();
      }
    } catch {
      setError("Error de conexión al guardar la dirección.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, alias: string) => {
    if (!window.confirm(`¿Eliminar la dirección "${alias}"?`)) return;
    setError("");
    setStatusMsg("");
    setDeletingId(id);
    try {
      const res = await fetch("/api/customer/addresses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo eliminar la dirección.");
      } else {
        setStatusMsg("Dirección eliminada.");
        router.refresh();
      }
    } catch {
      setError("Error de conexión al eliminar la dirección.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-slate-900">
          <MapPin className="w-5 h-5 text-purple-600" />
          <span>Mis Direcciones de Envío ({addresses.length})</span>
        </h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-500 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          Añadir dirección
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-700">
          {statusMsg}
        </div>
      )}
      {error && !formOpen && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              {form.id > 0 ? "Editar dirección" : "Nueva dirección de envío"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              Cancelar
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Alias (ej. Casa, Trabajo) *
              </label>
              <input
                type="text"
                required
                value={form.alias}
                onChange={(e) => setForm({ ...form, alias: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Nombre *</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Apellidos *</label>
              <input
                type="text"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700">Dirección *</label>
              <input
                type="text"
                required
                value={form.address1}
                onChange={(e) => setForm({ ...form, address1: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                placeholder="Calle, número, portal..."
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Piso / Puerta (opcional)
              </label>
              <input
                type="text"
                value={form.address2}
                onChange={(e) => setForm({ ...form, address2: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Código Postal
              </label>
              <input
                type="text"
                value={form.postcode}
                onChange={(e) => setForm({ ...form, postcode: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Ciudad *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">País *</label>
              <select
                value={form.countryName}
                onChange={(e) =>
                  setForm({ ...form, countryName: e.target.value, stateName: "" })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {SHIPPING_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                {selectedCountry?.statesLabel || "Provincia / Estado"}
              </label>
              {selectedCountry?.states && selectedCountry.states.length > 0 ? (
                <select
                  value={form.stateName}
                  onChange={(e) => setForm({ ...form, stateName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Selecciona provincia...</option>
                  {selectedCountry.states.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.stateName}
                  onChange={(e) => setForm({ ...form, stateName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Teléfono móvil
              </label>
              <input
                type="tel"
                value={form.phoneMobile}
                onChange={(e) => setForm({ ...form, phoneMobile: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                DNI / NIE (opcional)
              </label>
              <input
                type="text"
                value={form.dni}
                onChange={(e) => setForm({ ...form, dni: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="bg-brand-600 hover:bg-brand-500 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow transition disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar dirección"}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold px-4 py-2.5 rounded-xl text-xs transition"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
          Todavía no tienes direcciones guardadas. Añade una para agilizar tus próximos pedidos.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="rounded-2xl border border-slate-200 p-4 text-xs space-y-1.5 bg-slate-50/60 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-slate-900">{addr.alias}</p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(addr)}
                      className="text-brand-600 hover:text-brand-700 font-bold px-2 py-1 rounded-lg hover:bg-brand-50 transition inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === addr.id}
                      onClick={() => handleDelete(addr.id, addr.alias)}
                      className="text-red-600 hover:text-red-700 font-bold px-2 py-1 rounded-lg hover:bg-red-50 transition inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      Eliminar
                    </button>
                  </div>
                </div>
                <p className="text-slate-700 font-semibold">
                  {addr.firstName} {addr.lastName}
                </p>
                <p className="text-slate-600">{addr.address1}</p>
                {addr.address2 && <p className="text-slate-600">{addr.address2}</p>}
                <p className="text-slate-600">
                  {addr.postcode ? `${addr.postcode} ` : ""}
                  {addr.city}
                  {addr.stateName ? `, ${addr.stateName}` : ""} ({addr.countryName})
                </p>
                {(addr.phoneMobile || addr.phone) && (
                  <p className="text-slate-500 pt-0.5">
                    Tel: {addr.phoneMobile || addr.phone}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function CustomerDeleteAccountSection({ csrfToken }: { csrfToken: string }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDeleting(true);
    try {
      const res = await fetch("/api/customer/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo eliminar la cuenta.");
      } else {
        router.refresh();
      }
    } catch {
      setError("Error de conexión al eliminar la cuenta.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-red-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>Privacidad y eliminación de cuenta</span>
          </h2>
          <p className="text-xs text-slate-600">
            Puedes solicitar el borrado definitivo de tu cuenta y tus datos personales en cualquier momento.
          </p>
        </div>

        {!confirmOpen && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setPassword("");
              setConfirmOpen(true);
            }}
            className="inline-flex items-center gap-1.5 border border-red-300 text-red-700 hover:bg-red-50 font-bold text-xs px-4 py-2.5 rounded-xl transition"
          >
            <Trash2 className="w-4 h-4" />
            Eliminar mi cuenta
          </button>
        )}
      </div>

      {confirmOpen && (
        <form
          onSubmit={handleDeleteAccount}
          className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-3"
        >
          <p className="text-xs text-red-800 font-semibold leading-relaxed">
            Esta acción es irreversible: se eliminará tu acceso, tus direcciones y tus datos personales.
            Si tienes pedidos anteriores, se conservará únicamente el registro contable anonimizado por obligación legal.
          </p>

          {error && (
            <div className="rounded-xl bg-white border border-red-300 px-3 py-2 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div className="max-w-xs space-y-1">
            <label className="block text-xs font-bold text-red-900">
              Confirma con tu contraseña actual *
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm"
              placeholder="••••••••"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-sm transition disabled:opacity-60"
            >
              {deleting ? "Eliminando cuenta..." : "Confirmar eliminación definitiva"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs px-4 py-2.5 rounded-xl transition"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

