/**
 * Enmascarado de datos personales para la sincronización con Agentes MAX (soporte).
 * Se aplica EN LA TIENDA, antes de que nada salga: email, teléfono, dirección exacta, DNI/NIE/CIF, IBAN,
 * tarjetas e IP. Además se tapan los datos concretos del cliente que conocemos (su email, apellidos,
 * dirección, teléfono, DNI) aunque aparezcan escritos dentro de un mensaje.
 */
const PATTERNS: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  [/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}\b/g, "[IBAN]"],
  [/(?<![\p{L}\p{N}])[XYZ]?\d{7,8}[ -]?[A-Z](?![\p{L}\p{N}])/giu, "[DNI]"],
  [/\b[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]\b/g, "[CIF]"],
  [/(?<![\p{L}\p{N}])(?:\+|00)\d{1,3}[\s.-]?(?:\d[\s.-]?){6,12}\d(?![\p{L}\p{N}])/gu, "[teléfono]"],
  [/(?<![\p{L}\p{N}])[6789](?:[\s.-]?\d){8}(?![\p{L}\p{N}])/gu, "[teléfono]"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[IP]"],
  // Direcciones escritas a mano: «Calle Mayor 12, 3ºB», «Avda. Juan Carlos I, 28», «C/ Sol nº 4»…
  [/(?<![\p{L}])(?:calle|c\/|avda\.?|avenida|av\.|plaza|pza\.?|paseo|pº|camino|carretera|ctra\.?|urb\.?|urbanizaci[oó]n|pol[ií]gono|traves[ií]a|ronda|rua|rúa)\s+[^\n,;]{2,50}?,?\s*(?:n[ºo°.]?\s*)?\d{1,4}[^\n,.;]{0,15}/giu, "[dirección]"],
  [/\b(?:CP|C\.P\.)\s*\d{5}\b/gi, "[CP]"],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function redact(text: string | null | undefined, known: (string | null | undefined)[] = []): string {
  let out = text || "";
  // Primero lo concreto del cliente (frases largas antes que cortas)
  const items = known
    .map((k) => (k || "").trim())
    .filter((k) => k.length >= 4)
    .sort((a, b) => b.length - a.length);
  // Solo palabras completas: un código postal no se tapa dentro de un número de seguimiento
  for (const k of items) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(k)}(?![\\p{L}\\p{N}])`, "giu"), "[dato personal]");
  // Tarjetas: solo si el número pasa el control de Luhn (así no se tapan números de seguimiento)
  out = out.replace(/(?<![\p{L}\p{N}])[3-6](?:[ -]?\d){14,15}(?![\p{L}\p{N}])/gu, (m) => (luhn(m.replace(/\D/g, "")) ? "[tarjeta]" : m));
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

/** Datos conocidos de un cliente para taparlos dentro de los textos. */
export function knownPersonal(c?: {
  email?: string | null;
  lastName?: string | null;
  addresses?: { address1?: string | null; address2?: string | null; postcode?: string | null; phone?: string | null; phoneMobile?: string | null; dni?: string | null; vatNumber?: string | null; lastName?: string | null }[];
} | null, extra: (string | null | undefined)[] = []): string[] {
  if (!c) return extra.filter(Boolean) as string[];
  const out: (string | null | undefined)[] = [c.email, c.lastName, ...extra];
  for (const a of c.addresses || []) out.push(a.address1, a.address2, a.postcode, a.phone, a.phoneMobile, a.dni, a.vatNumber, a.lastName);
  return out.filter(Boolean) as string[];
}

function luhn(d: string): boolean {
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}
