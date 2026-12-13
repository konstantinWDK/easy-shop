import fs from "node:fs/promises";
import path from "node:path";

const NAMES = [
  "Abra", "Aerodactyl", "Alakazam", "Ampharos", "Arbok", "Azumarill", "Banette",
  "Blastoise", "Bulbasur", "Butterfree", "Chansey", "Charizard", "Charmander",
  "Charmeleon", "Chikorita", "Chimchar", "Clefairy", "Cleffa", "Cubone",
  "Cyndaquil", "Diglett", "Ditto", "Dragonair", "Dragonite", "Dugtrio",
  "Eevee", "Espeon", "Farfetch'd", "Flareon", "Gengar", "Golbat", "Golduck",
  "Growlithe", "Gyarados", "Haunter", "Hitmonchan", "Hitmonlee", "Hoothoot",
  "Hypno", "Igglybuff", "Ivysaur", "Jigglypuff", "Kabutops", "Lapras",
  "Larvitar", "Litten", "Lucario", "Lunala", "Machamp", "Magicarp",
  "Magneton", "Marill", "Meowth", "Mew", "MewTwo", "Moltres", "Mudkip",
  "Muk", "Nidoking", "Nidoqueen", "Ninetales", "Pichu", "Pidgeot",
  "Pidgeotto", "Pikachu", "Piplup", "Pokeball", "Politoed", "Poliwhirl",
  "Poliwrath", "Psyduck", "Raichu", "Rockruff", "Rowlet", "Sandshrew",
  "Scyther", "Seel", "Slowbro", "Slowking", "Slowpoke", "Snorlax",
  "Solgaleo", "Squirtle", "Teddiursa", "Togepi", "Togetic", "Torchic",
  "Totodile", "Treecko", "Umbreon", "Vaporeon", "Venusaur", "Vileplume",
  "Vulpix", "Wartortle", "Wigglytuff", "Zapdos",
];

const ALIASES = {
  bulbasur: "bulbasaur",
  magicarp: "magikarp",
  "farfetch'd": "farfetchd",
  mewtwo: "mewtwo",
};

const outDir = path.resolve("public", "pokemon-icons");
const mapPath = path.resolve("src", "lib", "pokemon-icons.json");

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const res = await fetch("https://pokeapi.co/api/v2/pokemon?limit=1500");
  if (!res.ok) throw new Error(`PokéAPI list failed: ${res.status}`);
  const data = await res.json();
  const idBySlug = new Map();
  for (const item of data.results || []) {
    const m = String(item.url || "").match(/\/pokemon\/(\d+)\//);
    if (m) idBySlug.set(item.name.toLowerCase(), m[1]);
  }

  const iconMap = {};
  for (const rawName of NAMES) {
    const key = rawName.trim().toLowerCase();
    const slug = ALIASES[key] || key.replace(/[^a-z0-9-]/g, "");
    let imgUrl = null;
    if (key === "pokeball") {
      imgUrl = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png";
    } else {
      const id = idBySlug.get(slug);
      if (id) {
        imgUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
      }
    }
    if (!imgUrl) {
      console.warn(`No match for ${rawName} (${slug})`);
      continue;
    }
    const fileName = `${slug}.png`;
    const filePath = path.join(outDir, fileName);
    const imgRes = await fetch(imgUrl);
    if (!imgRes.ok) {
      console.warn(`Failed download ${imgUrl}: ${imgRes.status}`);
      continue;
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    await fs.writeFile(filePath, buf);
    iconMap[key] = `/pokemon-icons/${fileName}`;
  }

  await fs.writeFile(mapPath, JSON.stringify(iconMap, null, 2) + "\n", "utf8");
  console.log(`Downloaded ${Object.keys(iconMap).length} Pokémon icons to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
