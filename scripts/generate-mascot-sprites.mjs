#!/usr/bin/env node
/**
 * Genera los sprites pixel art de «Maxi», la mascota robot de Juguetes MAX.
 * Estilo retro de acción: 32×32, contorno oscuro grueso, sombreado de 4 tonos
 * con tramado, líneas interiores entre piezas y bufanda al viento.
 * Diseño original: androide morado con casco de aleta, visor cian y núcleo
 * amarillo que se transforma en camión y en avioneta.
 *
 * Poses del robot: idle (2), crouch, jump, hang (2), push, cheer.
 * Formas: camión (2), avioneta (2), dinosaurio (2 + rugido) y, para cada par de
 * formas, 3 fotogramas de transformación por piezas (morph-A-B-1..3).
 * Cofre del tesoro del juego: chest-closed y chest-open-1..3.
 *
 * Salida: public/mascot/maxi-*.svg (crispEdges) + maxi-sheet.svg (vista previa).
 * Uso: node scripts/generate-mascot-sprites.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "mascot");
const N = 32;
const OUTLINE = "#140a26";

// Materiales: [brillo, luz, base, sombra]
const MAT = {
  purple: ["#ede9fe", "#a78bfa", "#7c3aed", "#4c1d95"],
  deep: ["#a78bfa", "#7c3aed", "#5b21b6", "#2e1065"],
  orange: ["#fff7ed", "#fdba74", "#f97316", "#9a3412"],
  scarf: ["#ffedd5", "#fb923c", "#ea580c", "#7c2d12"],
  yellow: ["#ffffff", "#fef08a", "#facc15", "#a16207"],
  metal: ["#ffffff", "#e2e8f0", "#94a3b8", "#475569"],
  face: ["#ffffff", "#f1f5f9", "#cbd5e1", "#64748b"],
  eye: ["#ffffff", "#a5f3fc", "#22d3ee", "#0e7490"],
  visor: ["#64748b", "#334155", "#1e293b", "#0f172a"],
  tire: ["#94a3b8", "#475569", "#1e293b", "#0f172a"],
  white: ["#ffffff", "#ffffff", "#f1f5f9", "#cbd5e1"],
};

function canvas() {
  const px = Array.from({ length: N }, () => Array(N).fill(null));
  const parts = [];
  const set = (x, y, v) => {
    if (x >= 0 && y >= 0 && x < N && y < N) px[y][x] = v;
  };
  const add = (mat, cells) => {
    const p = parts.length;
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    parts.push({ mat, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
    for (const [x, y] of cells) set(x, y, { mat, part: p });
  };
  return {
    px,
    parts,
    rect(x, y, w, h, mat) {
      const cells = [];
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) cells.push([i, j]);
      add(mat, cells);
    },
    round(x, y, w, h, mat) {
      const cells = [];
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) {
          const corner = (i === x || i === x + w - 1) && (j === y || j === y + h - 1);
          if (!corner || w < 3 || h < 3) cells.push([i, j]);
        }
      add(mat, cells);
    },
    disc(cx, cy, r, mat) {
      const cells = [];
      for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++)
        for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++)
          if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r * r) cells.push([i, j]);
      add(mat, cells);
    },
    dots(list, color) {
      for (const [x, y] of list) set(x, y, { color });
    },
  };
}

/** Sombreado de 4 tonos + tramado + líneas interiores + contorno exterior. */
function render(c) {
  const { px, parts } = c;
  const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? px[y][x] : null);
  const out = Array.from({ length: N }, () => Array(N).fill(null));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = px[y][x];
      if (!v) continue;
      if (v.color) {
        out[y][x] = v.color;
        continue;
      }
      const [hi, light, base, dark] = MAT[v.mat];
      const P = parts[v.part];
      const same = (dx, dy) => at(x + dx, y + dy)?.part === v.part;
      const top = !same(0, -1);
      const left = !same(-1, 0);
      const bottom = !same(0, 1);
      const right = !same(1, 0);
      const h = P.y1 - P.y0 + 1;
      const below = at(x, y + 1);
      let col = base;
      if (bottom || right) col = dark;
      else if (top && left) col = hi;
      else if (top || left) col = light;
      else if (h >= 6 && y >= P.y1 - 1 && (x + y) % 2 === 0) col = dark; // tramado inferior
      // línea interior oscura donde la pieza se apoya sobre otra distinta
      if (bottom && below && !below.color && below.part !== v.part && MAT[below.mat] !== MAT[v.mat] && h >= 4) col = OUTLINE;
      out[y][x] = col;
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if (!px[y][x] && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) out[y][x] = OUTLINE;
  return out;
}

// ---------- Robot (androide) ----------
function robot(pose, f = 0) {
  const c = canvas();
  const dy = { idle: f, crouch: 3, jump: 0, hang: 4, push: 1, cheer: 0, splat: 2, dizzy: f, sleep: 3 }[pose];

  // brazos detrás del cuerpo al colgarse
  if (pose === "hang") {
    c.rect(9, 3, 3, 13, "metal");
    c.rect(21, 3, 3, 13, "metal");
    c.round(8, 1, 4, 4, "orange");
    c.round(20, 1, 4, 4, "orange");
  }

  // cola de la bufanda (detrás)
  if (pose === "hang") {
    c.rect(9 + f, 13 + dy, 2, 4, "scarf");
    c.rect(8 + f * 2, 17 + dy, 2, 3, "scarf");
  } else if (pose === "jump" || pose === "push") {
    c.rect(6, 11 + dy, 6, 2, "scarf");
    c.rect(3, 10 + dy, 4, 2, "scarf");
    c.rect(1, 8 + dy, 3, 2, "scarf");
  } else if (f === 0) {
    c.rect(7, 12 + dy, 5, 2, "scarf");
    c.rect(4, 13 + dy, 4, 2, "scarf");
    c.rect(2, 15 + dy, 3, 2, "scarf");
  } else {
    c.rect(7, 11 + dy, 5, 2, "scarf");
    c.rect(4, 12 + dy, 4, 2, "scarf");
    c.rect(1, 12 + dy, 3, 2, "scarf");
  }

  // piernas
  if (pose === "crouch" || pose === "sleep") {
    c.rect(10, 26, 5, 1, "purple");
    c.rect(17, 26, 5, 1, "purple");
    c.round(8, 27, 7, 4, "orange");
    c.round(18, 27, 7, 4, "orange");
  } else if (pose === "jump") {
    c.rect(11, 23, 4, 3, "purple");
    c.round(8, 25, 6, 4, "orange");
    c.rect(18, 22, 4, 3, "purple");
    c.round(20, 24, 7, 4, "orange");
  } else if (pose === "hang") {
    c.rect(12 + f, 27, 3, 2, "purple");
    c.rect(17 + f, 27, 3, 2, "purple");
    c.round(11 + f, 29, 5, 2, "orange");
    c.round(17 + f, 29, 5, 2, "orange");
  } else if (pose === "splat") {
    // estampado: brazos y piernas abiertos
    c.rect(9, 24, 4, 3, "purple");
    c.round(5, 27, 7, 4, "orange");
    c.rect(19, 24, 4, 3, "purple");
    c.round(20, 27, 7, 4, "orange");
  } else if (pose === "push") {
    c.rect(9, 24, 4, 3, "purple");
    c.round(6, 27, 6, 4, "orange");
    c.rect(18, 24, 4, 3, "purple");
    c.round(19, 27, 7, 4, "orange");
  } else {
    c.rect(11, 23, 4, 4, "purple");
    c.rect(17, 23, 4, 4, "purple");
    c.rect(11, 24, 4, 1, "metal"); // rodilleras
    c.rect(17, 24, 4, 1, "metal");
    c.round(10, 27, 6, 4, "orange");
    c.round(17, 27, 7, 4, "orange");
  }

  // cuerpo
  c.rect(11, 21 + dy, 10, 2, "deep"); // cadera
  c.rect(11, 19 + dy, 10, 2, "metal"); // cinturón
  c.rect(15, 19 + dy, 2, 2, "orange"); // hebilla
  c.round(11, 12 + dy, 10, 7, "purple"); // torso
  c.round(13, 13 + dy, 6, 4, "deep"); // placa pectoral
  c.rect(15, 14 + dy, 2, 2, "yellow"); // núcleo

  // brazo trasero (izquierda)
  if (pose === "splat") {
    c.rect(3, 15 + dy, 6, 3, "metal");
    c.round(0, 13 + dy, 4, 5, "orange");
  } else if (pose === "jump") {
    c.rect(6, 15 + dy, 3, 2, "metal");
    c.round(3, 14 + dy, 4, 4, "orange");
  } else if (pose !== "hang") {
    c.rect(9, 16 + dy, 3, 3, "metal");
    c.round(8, 19 + dy, 4, 3, "orange");
  }
  if (pose !== "hang") c.round(8, 12 + dy, 4, 4, "orange"); // hombrera trasera

  // cabeza
  c.round(10, 2 + dy, 12, 9, "purple"); // casco
  c.rect(15, 1 + dy, 3, 2, "orange"); // aleta
  c.round(9, 5 + dy, 3, 4, "orange"); // oreja
  c.round(13, 7 + dy, 8, 3, "face"); // mandíbula metálica
  c.round(12, 4 + dy, 10, 3, "visor"); // visor oscuro
  c.rect(15, 5 + dy, 2, 2, "eye"); // ojos
  c.rect(19, 5 + dy, 2, 2, "eye");
  c.rect(16, 8 + dy, 4, 1, "visor"); // rejilla boca
  c.round(11, 10 + dy, 11, 3, "scarf"); // bufanda al cuello

  // brazo delantero (derecha)
  if (pose === "splat") {
    c.rect(23, 15 + dy, 6, 3, "metal");
    c.round(28, 13 + dy, 4, 5, "orange");
  } else if (pose === "jump") {
    c.rect(23, 11 + dy, 3, 3, "metal");
    c.round(25, 8 + dy, 4, 4, "orange");
  } else if (pose === "push") {
    c.rect(23, 15 + dy, 4, 3, "metal");
    c.round(26, 13 + dy, 5, 5, "orange");
  } else if (pose === "cheer") {
    c.rect(21, 6 + dy, 3, 7, "metal");
    c.round(20, 2 + dy, 5, 4, "orange");
  } else if (pose !== "hang") {
    c.rect(21, 16 + dy, 3, 3, "metal");
    c.round(21, 19 + dy, 4, 3, "orange");
  }
  if (pose !== "hang") c.round(20, 12 + dy, 4, 4, "orange"); // hombrera delantera
  else {
    c.round(8, 14 + dy - 2, 4, 3, "orange");
    c.round(20, 14 + dy - 2, 4, 3, "orange");
  }

  if (pose === "sleep") {
    // ojos cerrados y «Zzz»
    c.rect(15, 5 + dy, 2, 2, "visor");
    c.rect(19, 5 + dy, 2, 2, "visor");
    c.dots([[15, 6 + dy], [16, 6 + dy], [19, 6 + dy], [20, 6 + dy]], "#67e8f9");
    const z = (x, y) => c.dots([[x, y], [x + 1, y], [x + 2, y], [x + 1, y + 1], [x, y + 2], [x + 1, y + 2], [x + 2, y + 2]], "#ffffff");
    if (f === 0) {
      z(24, 2);
      c.dots([[28, 0], [29, 0], [28, 1]], "#ffffff");
    } else {
      z(25, 0);
      c.dots([[23, 4], [24, 4], [23, 5]], "#ffffff");
    }
  } else if (pose === "splat" || pose === "dizzy") {
    // ojos en espiral / aspa
    c.rect(15, 5 + dy, 2, 2, "visor");
    c.rect(19, 5 + dy, 2, 2, "visor");
    c.dots([[15, 5 + dy], [16, 6 + dy], [19, 5 + dy], [20, 6 + dy]], "#ffffff");
    c.dots([[12, 3 + dy]], "#ffffff");
  } else c.dots([[12, 3 + dy], [15, 5 + dy], [19, 5 + dy], [13, 4 + dy]], "#ffffff"); // brillos
  if (pose === "dizzy") {
    // estrellitas dando vueltas sobre la cabeza
    const stars = f === 0 ? [[9, 1], [21, 0], [27, 3]] : [[12, 0], [24, 1], [5, 3]];
    for (const [x, y] of stars) c.dots([[x, y], [x - 1, y + 1], [x + 1, y + 1], [x, y + 2]].filter(([a, b]) => a >= 0 && b >= 0), "#fde047");
  }
  if (pose === "splat") c.dots([[1, 4], [30, 5], [3, 9], [29, 10], [16, 0]], "#fde047");
  if (pose === "cheer") c.dots([[27, 2], [28, 1], [29, 2], [28, 3], [26, 6], [30, 5]], "#fde047");
  return render(c);
}

function svgBody(grid) {
  const rects = [];
  for (let y = 0; y < N; y++) {
    let x = 0;
    while (x < N) {
      const col = grid[y][x];
      if (!col) { x++; continue; }
      let w = 1;
      while (x + w < N && grid[y][x + w] === col) w++;
      rects.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${col}"/>`);
      x += w;
    }
  }
  return rects.join("");
}
const toSvg = (grid, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" width="${N * 2}" height="${N * 2}" shape-rendering="crispEdges"><title>${title}</title>${svgBody(grid)}</svg>\n`;

// ---------- Camión de reparto ----------
function truck(f = 0) {
  const c = canvas();
  c.rect(19, 5, 2, 6, "metal"); // tubo de escape
  c.round(1, 9, 19, 14, "purple"); // caja de carga
  c.rect(1, 13, 19, 3, "orange"); // franja
  c.rect(1, 16, 19, 1, "yellow");
  c.round(3, 10, 4, 2, "yellow"); // luz de gálibo
  c.round(9, 18, 8, 3, "deep"); // portón
  c.rect(11, 19, 4, 1, "eye");
  c.round(20, 11, 10, 12, "orange"); // cabina
  c.rect(20, 10, 7, 1, "deep"); // alerón
  c.round(22, 12, 6, 5, "visor"); // parabrisas
  c.rect(24, 13, 2, 2, "eye"); // ojos del robot al volante
  c.rect(29, 15, 1, 5, "metal"); // rejilla
  c.round(27, 18, 3, 2, "yellow"); // faro
  c.rect(1, 23, 30, 2, "metal"); // chasis
  c.rect(28, 21, 3, 2, "metal"); // parachoques
  for (const cx of [7, 24]) {
    c.disc(cx, 26.5, 3.8, "tire");
    c.round(cx - 1, 25, 3, 3, "metal");
    if (f === 0) c.dots([[cx, 23], [cx, 29]], "#cbd5e1");
    else c.dots([[cx - 3, 26], [cx + 3, 26]], "#cbd5e1");
  }
  if (f === 1) c.dots([[18, 3], [17, 2], [20, 2]], "#cbd5e1"); // humo
  else c.dots([[19, 3], [21, 2]], "#e2e8f0");
  c.dots([[2, 10], [21, 12], [23, 12]], "#ffffff");
  return render(c);
}

// ---------- Avioneta ----------
function plane(f = 0) {
  const c = canvas();
  c.round(2, 5, 6, 9, "orange"); // deriva
  c.rect(3, 7, 3, 1, "yellow");
  c.round(0, 14, 4, 4, "yellow"); // estela
  c.round(3, 11, 23, 9, "purple"); // fuselaje
  c.rect(5, 15, 20, 1, "white");
  c.rect(5, 16, 20, 1, "orange");
  c.round(15, 8, 8, 5, "visor"); // cabina
  c.rect(18, 9, 2, 2, "eye");
  c.rect(20, 9, 2, 2, "eye");
  c.round(25, 12, 5, 7, "orange"); // morro
  c.rect(29, 15, 2, 2, "yellow"); // buje
  if (f === 0) c.rect(30, 7, 1, 17, "metal");
  else c.rect(30, 13, 1, 6, "metal");
  c.round(8, 18, 14, 5, "orange"); // ala
  c.rect(9, 22, 12, 1, "deep");
  c.round(3, 10, 6, 3, "deep"); // estabilizador
  c.rect(12, 23, 2, 2, "metal"); // tren
  c.disc(13, 26, 1.6, "tire");
  c.dots([[16, 8], [4, 11], [9, 18]], "#ffffff");
  if (f === 1) c.dots([[30, 8], [30, 23], [31, 10], [31, 21]], "#cbd5e1");
  return render(c);
}

// ---------- Dinosaurio robot (rex mecánico) ----------
function dino(pose = "walk", f = 0) {
  const c = canvas();
  const roar = pose === "roar";
  const hy = roar ? -2 : 0;
  // cola
  c.round(1, 13, 9, 5, "purple");
  c.rect(0, 11, 3, 3, "orange");
  // patas traseras/delanteras (detrás del cuerpo)
  const back = f === 0 ? 9 : 11;
  const front = f === 0 ? 16 : 14;
  c.rect(back, 21, 4, 5, "deep");
  c.round(back - 1, 26, 7, 4, "orange");
  c.rect(front, 21, 4, f === 0 ? 5 : 4, "purple");
  c.round(front, f === 0 ? 26 : 25, 7, 4, "orange");
  // cuerpo
  c.round(6, 10, 15, 12, "purple");
  c.round(9, 15, 10, 6, "deep"); // vientre blindado
  c.rect(13, 16, 2, 2, "yellow"); // núcleo
  // placas dorsales
  for (const [x, y] of [[7, 8], [10, 7], [13, 7], [16, 8]]) c.rect(x, y, 2, 3, "orange");
  // brazitos
  c.rect(19, 15, 3, 2, "metal");
  c.round(21, 16, 3, 3, "orange");
  // cuello y cabeza
  c.rect(17, 8 + hy, 5, 6, "purple");
  c.round(18, 3 + hy, 12, 7, "purple"); // cráneo
  c.rect(19, 4 + hy, 6, 1, "deep"); // ceja
  c.round(22, 5 + hy, 4, 3, "visor"); // cuenca
  c.rect(23, 6 + hy, 2, 1, "eye"); // ojo
  c.round(19, (roar ? 12 : 10) + hy, 11, 3, "metal"); // mandíbula
  if (roar) c.rect(21, 10 + hy, 8, 2, "visor"); // boca abierta
  for (const x of [22, 25, 28]) c.dots([[x, (roar ? 12 : 10) + hy]], "#ffffff"); // dientes
  c.dots([[29, 6 + hy]], "#140a26"); // fosa nasal
  c.dots([[20, 4 + hy], [8, 11], [24, 6 + hy]], "#ffffff");
  if (roar) c.dots([[31, 4], [31, 8], [30, 1]], "#fde047");
  return render(c);
}

// ---------- Transformación por piezas ----------
// Las formas se trocean en paneles de 4×4; cada panel de A vuela hasta un panel
// de B (emparejados por posición) y a mitad de camino cambia su contenido,
// como piezas de juguete que se recolocan.
const TILE = 4;
function tiles(grid) {
  const out = [];
  for (let ty = 0; ty < N / TILE; ty++)
    for (let tx = 0; tx < N / TILE; tx++) {
      const px = [];
      for (let y = 0; y < TILE; y++)
        for (let x = 0; x < TILE; x++) {
          const col = grid[ty * TILE + y][tx * TILE + x];
          if (col) px.push([x, y, col]);
        }
      if (px.length) out.push({ x: tx * TILE, y: ty * TILE, px });
    }
  return out;
}
function morphFrames(gA, gB, steps = [0.25, 0.5, 0.75]) {
  const A = tiles(gA);
  const B = tiles(gB);
  const len = Math.max(A.length, B.length);
  const pairs = [];
  for (let i = 0; i < len; i++) pairs.push([A[Math.floor((i * A.length) / len)], B[Math.floor((i * B.length) / len)]]);
  return steps.map((t, si) => {
    const out = Array.from({ length: N }, () => Array(N).fill(null));
    const e = t * t * (3 - 2 * t);
    const lift = Math.round(Math.sin(Math.PI * t) * 2);
    for (const [a, b] of pairs) {
      const cx = a.x + (b.x - a.x) * e;
      const cy = a.y + (b.y - a.y) * e;
      // separa un poco los paneles del centro a mitad de camino
      const ox = Math.round(cx + Math.sign(cx + 2 - 16) * lift);
      const oy = Math.round(cy + Math.sign(cy + 2 - 16) * lift);
      for (const [x, y, col] of (t < 0.5 ? a : b).px) {
        const X = ox + x;
        const Y = oy + y;
        if (X >= 0 && Y >= 0 && X < N && Y < N) out[Y][X] = col;
      }
    }
    if (si === 1) {
      for (const [x, y] of [[4, 4], [27, 3], [3, 27], [28, 27], [16, 1]])
        for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) out[y + oy][x + ox] = "#fde047";
    }
    return out;
  });
}

// ---------- Cofre del tesoro (juego de Maxi) ----------
// closed → open-1 (la tapa se levanta) → open-2 (abierta, brilla) → open-3 (monedas y destellos)
function chest(state = "closed") {
  const c = canvas();
  const lid = { closed: [8, 8], "open-1": [4, 6], "open-2": [2, 4], "open-3": [2, 4] }[state];
  const open = state !== "closed";
  if (state === "open-2" || state === "open-3") c.disc(16, 13, 9, "yellow"); // resplandor
  // caja
  c.round(4, 16, 24, 13, "purple");
  c.rect(4, 16, 24, 2, "orange"); // borde dorado
  c.rect(8, 16, 2, 13, "yellow"); // flejes
  c.rect(22, 16, 2, 13, "yellow");
  c.rect(4, 27, 24, 2, "deep"); // base
  if (open) {
    c.rect(6, 13, 20, 3, "visor"); // interior
    c.rect(7, 13, 18, 1, "yellow"); // brillo del tesoro
  }
  // tapa
  const [ly, lh] = lid;
  c.round(4, ly, 24, lh, "deep");
  c.rect(8, ly, 2, lh, "yellow");
  c.rect(22, ly, 2, lh, "yellow");
  c.rect(4, ly + lh - 1, 24, 1, "orange");
  // cerradura
  if (!open) {
    c.round(14, 13, 4, 6, "orange");
    c.dots([[15, 15], [16, 15], [15, 16]], "#140a26");
  }
  if (state === "open-3") {
    c.disc(10, 6, 1.8, "yellow"); // monedas
    c.disc(16, 2.5, 1.8, "yellow");
    c.disc(23, 7, 1.8, "yellow");
    c.dots([[5, 3], [27, 2], [2, 10], [29, 11], [13, 1], [20, 0]], "#ffffff");
  }
  if (state === "open-2") c.dots([[16, 1], [9, 4], [23, 4]], "#ffffff");
  c.dots([[5, 17], [12, 21]], "#ffffff");
  return render(c);
}

const FORMS = ["robot", "truck", "plane", "dino"];
const frames = {
  "robot-idle-0": robot("idle", 0),
  "robot-idle-1": robot("idle", 1),
  "robot-crouch": robot("crouch"),
  "robot-jump": robot("jump"),
  "robot-hang-0": robot("hang", 0),
  "robot-hang-1": robot("hang", 1),
  "robot-push": robot("push"),
  "robot-cheer": robot("cheer"),
  "robot-splat": robot("splat"),
  "robot-dizzy-0": robot("dizzy", 0),
  "robot-dizzy-1": robot("dizzy", 1),
  "robot-sleep-0": robot("sleep", 0),
  "robot-sleep-1": robot("sleep", 1),
  "truck-0": truck(0),
  "truck-1": truck(1),
  "plane-0": plane(0),
  "plane-1": plane(1),
  "dino-0": dino("walk", 0),
  "dino-1": dino("walk", 1),
  "dino-roar": dino("roar"),
  "chest-closed": chest("closed"),
  "chest-open-1": chest("open-1"),
  "chest-open-2": chest("open-2"),
  "chest-open-3": chest("open-3"),
};
const base = { robot: frames["robot-idle-0"], truck: frames["truck-0"], plane: frames["plane-0"], dino: frames["dino-0"] };
// morph-A-B-1..3 con A antes que B en FORMS (para B→A se reproducen al revés)
for (let i = 0; i < FORMS.length; i++)
  for (let j = i + 1; j < FORMS.length; j++)
    morphFrames(base[FORMS[i]], base[FORMS[j]]).forEach((g, k) => (frames[`morph-${FORMS[i]}-${FORMS[j]}-${k + 1}`] = g));

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/^maxi-.*\.svg$/.test(f)) fs.unlinkSync(path.join(OUT, f));
for (const [name, grid] of Object.entries(frames)) fs.writeFileSync(path.join(OUT, `maxi-${name}.svg`), toSvg(grid, `Maxi ${name}`));

const order = Object.keys(frames);
const cell = N + 4;
const cols = 9;
const rows = Math.ceil(order.length / cols);
const cells = order
  .map((n, i) => `<g transform="translate(${(i % cols) * cell + 2} ${Math.floor(i / cols) * cell + 2})">${svgBody(frames[n])}</g>`)
  .join("");
fs.writeFileSync(
  path.join(OUT, "maxi-sheet.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * cell} ${rows * cell}" width="${cols * cell * 3}" height="${rows * cell * 3}" shape-rendering="crispEdges"><title>Maxi: hoja de sprites</title><rect width="100%" height="100%" fill="#1e3a5f"/>${cells}</svg>\n`
);
console.log(`Sprites generados en ${path.relative(ROOT, OUT)}: ${order.length} fotogramas + maxi-sheet.svg`);
