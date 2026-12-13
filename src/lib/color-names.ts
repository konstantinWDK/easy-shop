const COLOR_HEX_MAP: Record<string, string> = {
  blanco: "#ffffff",
  blanca: "#ffffff",
  white: "#ffffff",
  negro: "#111827",
  negra: "#111827",
  black: "#111827",
  gris: "#6b7280",
  "gris claro": "#d1d5db",
  "gris oscuro": "#374151",
  rojo: "#dc2626",
  roja: "#dc2626",
  red: "#dc2626",
  azul: "#2563eb",
  blue: "#2563eb",
  "azul claro": "#60a5fa",
  "azul oscuro": "#1e3a8a",
  "azul marino": "#1e3a8a",
  "azul turquesa": "#06b6d4",
  celeste: "#7dd3fc",
  turquesa: "#14b8a6",
  verde: "#16a34a",
  green: "#16a34a",
  "verde claro": "#86efac",
  "verde oscuro": "#166534",
  amarillo: "#eab308",
  amarilla: "#eab308",
  yellow: "#eab308",
  naranja: "#f97316",
  orange: "#f97316",
  rosa: "#f472b6",
  "rosa empolvado": "#e6b8c2",
  "rosa claro": "#fbcfe8",
  fucsia: "#d946ef",
  pink: "#f472b6",
  morado: "#9333ea",
  morada: "#9333ea",
  lila: "#c084fc",
  violeta: "#7c3aed",
  purple: "#9333ea",
  marron: "#7c4a2d",
  "marron claro": "#a67b5b",
  "marron oscuro": "#4a2c18",
  brown: "#7c4a2d",
  beige: "#e5d3b3",
  crema: "#f5ebd6",
  dorado: "#d4af37",
  oro: "#d4af37",
  plateado: "#c0c0c0",
  plata: "#c0c0c0",
  multicolor: "linear-gradient(135deg,#ef4444,#eab308,#22c55e,#3b82f6,#a855f7)",
};

export function resolveColorHex(name?: string | null, existingColor?: string | null): string | null {
  if (existingColor && /^#[0-9a-fA-F]{3,8}$/.test(existingColor.trim())) {
    return existingColor.trim();
  }
  if (!name) return null;
  const norm = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
  return COLOR_HEX_MAP[norm] ?? null;
}
