/**
 * Detector de spam para mensajes del formulario de contacto (y de apoyo para el correo).
 * Puntúa señales típicas; un mensaje vinculado a un cliente o pedido nunca se marca solo.
 */

const SPANISH = /\b(hola|buenas|buenos|pedido|quisiera|quiero|querr[ií]a|gracias|env[ií]o|precio|figura|juguete|tienda|compra|comprar|cu[aá]ndo|d[oó]nde|por favor|saludos|recib|devoluci|talla|stock|disponible|regalo|ni[nñ]o|hijo)\b/i;

const SPAM_WORDS =
  /\b(sex|sexual|porn|horny|hot girls?|girlfriend|fuck|dating|escort|casino|slots?|spin to win|jackpot|prize|lottery|reel cash|bitcoin|crypto|forex|investment|loan|viagra|cialis|seo|backlinks?|ranking|google (maps|business)|lead ?generation|traffic|ahrefs|youtube growth|followers|guest post|wholesale department|ai (tools?|agent|influencers?|clips|companion)|lifetime access|telegram|whatsapp marketing|newsletter|unsubscribe|promotional offer|erotic|erotica|xrumer|darknet|winnings|free advertising|advertise your website|stem cell|7 figure|make money|money making)\b/i;

/** Frases de captación en inglés dirigidas al "dueño de la web". */
const WEBSITE_PITCH = /\b(your (web)?site|your website|webmaster|website owner|site owner|ran across your|submitted this message|contact form|domain (name )?(notice|expir))/i;

export interface SpamVerdict {
  spam: boolean;
  score: number;
  reasons: string[];
}

/** Detecta cadenas aleatorias sin espacios con mezcla artificial de mayúsculas/minúsculas (ej. "GoKwTjHWUkPKgPoBD"). */
function looksLikeGibberish(s: string | null | undefined): boolean {
  const t = (s || "").trim();
  if (t.length < 10 || /\s/.test(t)) return false;
  if (!/^[A-Za-z0-9]+$/.test(t)) return false;
  const transitions = (t.match(/[a-z][A-Z]|[A-Z][a-z]/g) || []).length;
  return transitions >= 5;
}

export function scoreContactMessage(p: {
  email: string;
  body: string;
  name?: string | null;
  subject?: string | null;
  hasCustomerOrOrder?: boolean;
}): SpamVerdict {
  const text = `${p.subject || ""}\n${p.body || ""}`;
  const reasons: string[] = [];
  let score = 0;
  const add = (n: number, r: string) => {
    score += n;
    reasons.push(r);
  };

  if (looksLikeGibberish(p.name)) add(4, "nombre aleatorio de bot");
  if (looksLikeGibberish(p.subject)) add(4, "asunto aleatorio de bot");
  if (looksLikeGibberish(p.body)) add(4, "mensaje aleatorio de bot");
  if (/https?:\/\/|www\.|bit\.ly|t\.me\//i.test(text)) add(2, "enlaces");
  if (SPAM_WORDS.test(text)) add(3, "palabras de spam");
  if (WEBSITE_PITCH.test(text)) add(2, "captación comercial");
  // Cirílico, chino, etc.: los clientes de la tienda escriben en español.
  if (/[\u0400-\u04FF\u0590-\u06FF\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) add(4, "alfabeto no latino");
  const local = (p.email.split("@")[0] || "").toLowerCase();
  const domain = (p.email.split("@")[1] || "").toLowerCase();
  // Gmail ignora los puntos: los bots usan "h.u.m.m.e.r" para saltarse filtros.
  if (/^(gmail|googlemail)\.com$/.test(domain) && (local.match(/\./g) || []).length >= 3) add(3, "email con puntos de bot");
  if (/^(vtext\.com|txt\.att\.net|tmomail\.net|messaging\.sprintpcs\.com)$/.test(domain)) add(3, "pasarela SMS");
  if (/^(deal|hello|info|sales|marketing|partnerships?)@/.test(p.email.toLowerCase()) && !SPANISH.test(text)) add(1, "remitente comercial");
  const latinOnly = /^[\x00-\x7F\s]*$/.test(p.body || "");
  if (latinOnly && (p.body || "").length > 40 && !SPANISH.test(text)) add(2, "no está en español");
  if (/(.)\1{6,}|[A-Z]{4}juguetesmax/i.test(text)) add(2, "texto basura");

  if (SPANISH.test(text)) {
    score -= 3;
    reasons.push("en español (−)");
  }
  if (p.hasCustomerOrOrder) {
    score -= 5;
    reasons.push("cliente/pedido (−)");
  }
  return { spam: score >= 4, score, reasons };
}
