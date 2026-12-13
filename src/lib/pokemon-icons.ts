import fs from "node:fs/promises";
import path from "node:path";
import pokemonIconsJson from "./pokemon-icons.json";

const STATIC_ICONS = pokemonIconsJson as Record<string, string>;

const ALIASES: Record<string, string> = {
  bulbasur: "bulbasaur",
  magicarp: "magikarp",
  "farfetch'd": "farfetchd",
  mewtwo: "mewtwo",
  "mr. mime": "mr-mime",
  "mr mime": "mr-mime",
  "mime jr.": "mime-jr",
  "ho-oh": "ho-oh",
  "porygon-z": "porygon-z",
};

export function isIconUrl(val?: string | null): boolean {
  if (!val) return false;
  return val.startsWith("/") || val.startsWith("https://") || val.startsWith("http://");
}

export function resolveStaticPokemonIcon(name: string): string | null {
  const key = name.trim().toLowerCase();
  return STATIC_ICONS[key] ?? null;
}

export function resolveAttributeIcon(name: string, color?: string | null): string | null {
  if (isIconUrl(color)) return color!;
  return resolveStaticPokemonIcon(name);
}

/**
 * Si un valor de atributo pertenece a Pokémon (o es un Pokémon nuevo añadido por agentes/admin)
 * y no tiene todavía icono local ni personalizado, consulta PokéAPI, guarda el sprite en
 * `uploads/pokemon-icons/` y guarda la ruta `/api/uploads/pokemon-icons/...` en `AttributeValue.color`.
 */
export async function ensurePokemonIcon(
  prismaClient: { attributeValue: { findUnique: Function; update: Function } },
  attributeValueId: number,
  name: string,
  groupName?: string | null
): Promise<string | null> {
  const cleanName = name.trim();
  if (!cleanName) return null;

  const existing = await prismaClient.attributeValue.findUnique({
    where: { id: attributeValueId },
    select: { color: true },
  }).catch(() => null);

  if (isIconUrl(existing?.color)) return existing.color;
  const staticHit = resolveStaticPokemonIcon(cleanName);
  if (staticHit) return staticHit;

  const gLower = (groupName || "").toLowerCase();
  const isPokemonGroup = gLower.includes("pokemon") || gLower.includes("pokémon");
  if (!isPokemonGroup) return null;

  const key = cleanName.toLowerCase();
  const slug =
    ALIASES[key] ||
    key
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  if (!slug) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let spriteUrl: string | null = null;
    if (slug === "pokeball" || slug === "poke-ball") {
      spriteUrl = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png";
    } else {
      const apiRes = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(slug)}`, {
        signal: controller.signal,
      });
      if (apiRes.ok) {
        const data = await apiRes.json();
        spriteUrl = data?.sprites?.front_default || null;
      }
    }
    clearTimeout(timer);
    if (!spriteUrl) return null;

    const imgRes = await fetch(spriteUrl);
    if (!imgRes.ok) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const dir = path.resolve(process.cwd(), "uploads", "pokemon-icons");
    await fs.mkdir(dir, { recursive: true });
    const fileName = `${slug}.png`;
    await fs.writeFile(path.join(dir, fileName), buf);
    const publicPath = `/api/uploads/pokemon-icons/${fileName}`;

    await prismaClient.attributeValue.update({
      where: { id: attributeValueId },
      data: { color: publicPath },
    });
    return publicPath;
  } catch {
    return null;
  }
}
