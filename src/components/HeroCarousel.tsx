"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as THREE from "three";
import { ChevronLeft, ChevronRight, Hand } from "lucide-react";

export interface HeroSlideProduct {
  id: number;
  name: string;
  href: string;
  imageUrl: string;
  priceIncl: string;
  /** PVP antes de la rebaja (solo si la hay) */
  regularIncl?: string;
  categoryName?: string | null;
}

export interface HeroSlide {
  id: string;
  tabLabel?: string;
  badge?: string;
  titlePrefix: string;
  titleHighlight: string;
  description: string;
  tags?: string[];
  ctaLabel?: string;
  ctaHref?: string;
  /** Titular de oferta con tamaños distintos (sustituye al título normal) */
  headline?: { kicker: string; big: string; bigTop: string; bigBottom: string; tail: string };
  /** Oferta destacada (p. ej. Pack Cars) que presenta Maxi */
  offer?: { title: string; text: string };
  products: HeroSlideProduct[];
}

type Theme = "cars" | "figures" | "news" | "blackfriday";

/**
 * Three.js Canvas: Partículas ligeras y ráfagas optimizadas
 * Muy suave y sin sobrecargar la CPU/GPU (pausa fuera de vista y respeto a reduced-motion)
 */
function ThreeSparkleCanvas({
  theme,
  burstTrigger,
}: {
  theme: Theme;
  burstTrigger: { x: number; y: number; time: number } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstFnRef = useRef<((dx: number, dy: number) => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.z = 210;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    } catch {
      return;
    }

    const colorA =
      theme === "blackfriday"
        ? new THREE.Color("#facc15")
        : theme === "cars"
        ? new THREE.Color("#ff3800")
        : theme === "figures"
        ? new THREE.Color("#8d41fd")
        : new THREE.Color("#059669");

    const colorB =
      theme === "blackfriday"
        ? new THREE.Color("#f97316")
        : theme === "cars"
        ? new THREE.Color("#ffb703")
        : theme === "figures"
        ? new THREE.Color("#00d2ff")
        : new THREE.Color("#eab308");

    const createParticleTexture = () => {
      const c = document.createElement("canvas");
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext("2d");
      if (ctx) {
        const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.35, "rgba(255,255,255,0.85)");
        g.addColorStop(0.7, "rgba(255,255,255,0.2)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 32, 32);
      }
      return new THREE.CanvasTexture(c);
    };

    const particleTexture = createParticleTexture();

    // 35 partículas flotantes ligeras
    const count = 35;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 340;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 280;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 160;

      const mix = Math.random();
      const col = colorA.clone().lerp(colorB, mix);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 14,
      vertexColors: true,
      map: particleTexture,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const particles = new THREE.Points(geometry, material);
    scene.add(particles);

    // Chispas al lanzar una tarjeta
    const burstCount = 18;
    const burstGeo = new THREE.BufferGeometry();
    const burstPos = new Float32Array(burstCount * 3);
    const burstVel = new Float32Array(burstCount * 3);
    const burstLife = new Float32Array(burstCount);

    burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
    const burstMat = new THREE.PointsMaterial({
      size: 18,
      color: colorB,
      map: particleTexture,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstPoints = new THREE.Points(burstGeo, burstMat);
    scene.add(burstPoints);

    burstFnRef.current = (dirX: number, dirY: number) => {
      const pAttr = burstGeo.attributes.position as THREE.BufferAttribute;
      const norm = Math.hypot(dirX, dirY) || 1;
      const nx = dirX / norm;
      const ny = -dirY / norm;

      for (let i = 0; i < burstCount; i++) {
        burstPos[i * 3] = (Math.random() - 0.5) * 20;
        burstPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
        burstPos[i * 3 + 2] = 10;

        const spread = 0.7;
        burstVel[i * 3] = (nx + (Math.random() - 0.5) * spread) * (4 + Math.random() * 5);
        burstVel[i * 3 + 1] = (ny + (Math.random() - 0.5) * spread) * (4 + Math.random() * 5);
        burstVel[i * 3 + 2] = (Math.random() - 0.5) * 3;

        burstLife[i] = 1.0;
      }
      pAttr.needsUpdate = true;
      burstMat.opacity = 0.9;
    };

    const handleResize = () => {
      if (!canvas || !renderer) return;
      const parent = canvas.parentElement;
      const width = parent?.clientWidth || canvas.clientWidth || 300;
      const height = parent?.clientHeight || canvas.clientHeight || 300;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let animationFrameId = 0;
    const clock = new THREE.Clock();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let onScreen = true;
    const running = () => onScreen && !document.hidden && !reduceMotion;
    const start = () => {
      if (!animationFrameId && running()) {
        clock.getDelta();
        animationFrameId = requestAnimationFrame(animate);
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      start();
    });
    io.observe(canvas);
    const onVisibility = () => start();
    document.addEventListener("visibilitychange", onVisibility);

    const animate = () => {
      animationFrameId = running() ? requestAnimationFrame(animate) : 0;
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      particles.rotation.y = elapsed * 0.04;
      particles.rotation.x = Math.sin(elapsed * 0.03) * 0.04;

      if (burstMat.opacity > 0.01) {
        burstMat.opacity -= delta * 1.6;
        const bPos = burstGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < burstCount; i++) {
          if (burstLife[i] > 0) {
            burstPos[i * 3] += burstVel[i * 3];
            burstPos[i * 3 + 1] += burstVel[i * 3 + 1];
            burstPos[i * 3 + 2] += burstVel[i * 3 + 2];
            burstLife[i] -= delta * 1.6;
          }
        }
        bPos.needsUpdate = true;
      }

      if (renderer) renderer.render(scene, camera);
    };

    if (renderer) renderer.render(scene, camera);
    start();

    return () => {
      cancelAnimationFrame(animationFrameId);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      ro.disconnect();
      geometry.dispose();
      material.dispose();
      burstGeo.dispose();
      burstMat.dispose();
      particleTexture.dispose();
      if (renderer) renderer.dispose();
    };
  }, [theme]);

  useEffect(() => {
    if (burstTrigger && burstFnRef.current) {
      burstFnRef.current(burstTrigger.x, burstTrigger.y);
    }
  }, [burstTrigger]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}


const THEMES: Record<Theme, { bg: string; glowA: string; glowB: string; text: string; chip: string; bar: string; ring: string }> = {
  blackfriday: {
    bg: "from-white via-violet-50/60 to-white",
    glowA: "bg-[#b993ff]",
    glowB: "bg-[#8d41fd]",
    text: "from-[#4c1d95] via-[#8d41fd] to-[#b07cff]",
    chip: "text-[#752ce8] bg-violet-100",
    bar: "bg-gradient-to-r from-[#752ce8] to-[#b07cff]",
    ring: "ring-violet-300",
  },
  cars: {
    bg: "from-amber-50 via-orange-50/70 to-rose-50",
    glowA: "bg-amber-300",
    glowB: "bg-red-300",
    text: "from-red-600 via-orange-500 to-amber-500",
    chip: "text-red-700 bg-red-100/80",
    bar: "bg-gradient-to-r from-red-500 to-amber-400",
    ring: "ring-orange-200",
  },
  figures: {
    bg: "from-violet-50 via-indigo-50/70 to-sky-50",
    glowA: "bg-violet-300",
    glowB: "bg-cyan-300",
    text: "from-purple-700 via-indigo-500 to-cyan-500",
    chip: "text-violet-700 bg-violet-100/80",
    bar: "bg-gradient-to-r from-violet-600 to-cyan-400",
    ring: "ring-violet-200",
  },
  news: {
    bg: "from-emerald-50 via-teal-50/70 to-amber-50",
    glowA: "bg-emerald-300",
    glowB: "bg-amber-200",
    text: "from-emerald-600 via-teal-500 to-amber-500",
    chip: "text-emerald-700 bg-emerald-100/80",
    bar: "bg-gradient-to-r from-emerald-500 to-amber-400",
    ring: "ring-emerald-200",
  },
};

/**
 * Baraja de tarjetas de producto.
 * El escenario tiene el tamaño exacto de la tarjeta (las tarjetas usan inset-0), así que las
 * transformaciones de arrastre o abanico nunca descolocan ni recortan la tarjeta.
 * Arrastrar a un lado (o flechas del teclado) pasa a la siguiente; tocar abre la ficha.
 */
function InteractiveCardDeck({
  products,
  theme,
  onUserInteracting,
  intro = false,
  onIntroDone,
}: {
  products: HeroSlideProduct[];
  theme: Theme;
  onUserInteracting: (interacting: boolean) => void;
  /** Entrada especial: 3 tarjetas en fila que luego se juntan en la baraja */
  intro?: boolean;
  onIntroDone?: () => void;
}) {
  const router = useRouter();
  const [deck, setDeck] = useState<HeroSlideProduct[]>(products);
  const [drag, setDrag] = useState<{ active: boolean; x0: number; y0: number; dx: number; dy: number }>({ active: false, x0: 0, y0: 0, dx: 0, dy: 0 });
  const [fling, setFling] = useState<{ id: number; dx: number } | null>(null);
  const [burstTrigger, setBurstTrigger] = useState<{ x: number; y: number; time: number } | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  // Entrada: "hidden" → "spread" (3 en fila) → "stack" (baraja normal)
  const [phase, setPhase] = useState<"hidden" | "spread" | "stack">(intro ? "hidden" : "stack");
  const [spreadFit, setSpreadFit] = useState({ scale: 0.6, gap: 200 });
  const outerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onIntroDone);
  doneRef.current = onIntroDone;

  useEffect(() => {
    setDeck(products);
    setFling(null);
    if (!intro || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("stack");
      if (intro) doneRef.current?.();
      return;
    }
    const avail = outerRef.current?.clientWidth || 360;
    const w = stageRef.current?.offsetWidth || 264;
    const scale = Math.min(0.66, (avail * 0.88) / (w * 2.92));
    setSpreadFit({ scale, gap: w * scale * 0.96 });
    setPhase("hidden");
    const t1 = window.setTimeout(() => setPhase("spread"), 60);
    const t2 = window.setTimeout(() => setPhase("stack"), 1500);
    const t3 = window.setTimeout(() => doneRef.current?.(), 2050);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [products, intro]);

  const top = deck[0];
  const reset = () => setDrag({ active: false, x0: 0, y0: 0, dx: 0, dy: 0 });

  const flingOut = (dir: number) => {
    if (!top || fling) return;
    const dx = (dir >= 0 ? 1 : -1) * 520;
    setFling({ id: top.id, dx });
    setBurstTrigger({ x: dx, y: -40, time: Date.now() });
    window.setTimeout(() => {
      setDeck((prev) => (prev.length > 1 ? [...prev.slice(1), prev[0]] : prev));
      setFling(null);
      reset();
      onUserInteracting(false);
    }, 320);
  };

  const onDown = (e: React.PointerEvent) => {
    if (!top || fling) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ active: true, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
    onUserInteracting(true);
  };
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") {
      const r = e.currentTarget.getBoundingClientRect();
      setTilt({ x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 });
    }
    if (!drag.active) return;
    setDrag((d) => ({ ...d, dx: e.clientX - d.x0, dy: e.clientY - d.y0 }));
  };
  const onUp = () => {
    if (!drag.active) return;
    const dist = Math.hypot(drag.dx, drag.dy);
    if (Math.abs(drag.dx) > 60) return flingOut(drag.dx);
    if (dist < 6 && top) router.push(top.href);
    reset();
    onUserInteracting(false);
  };

  const visible = deck.slice(0, 3);

  return (
    <div
      ref={outerRef}
      className="relative w-full h-[400px] sm:h-[500px] lg:h-[560px] xl:h-[600px] flex items-center justify-center select-none"
      onPointerMove={onMove}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <ThreeSparkleCanvas theme={theme} burstTrigger={burstTrigger} />

      {/* Peana luminosa bajo la baraja */}
      <div className={`absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 w-[70%] h-10 rounded-[50%] blur-2xl opacity-50 ${THEMES[theme].glowA}`} aria-hidden="true" />

      {/* Escenario con el tamaño exacto de la tarjeta */}
      <div
        ref={stageRef}
        className="relative w-[264px] h-[348px] sm:w-[330px] sm:h-[432px] lg:w-[380px] lg:h-[490px] xl:w-[420px] xl:h-[530px]"
        style={{ perspective: 1100 }}
      >
        {visible
          .map((product, index) => {
            const isTop = index === 0;
            const flinging = fling?.id === product.id;
            // Abanico: la de atrás asoma por los lados, siempre dentro del escenario ampliado
            const fan = index === 0 ? 0 : index === 1 ? 1 : -1;
            const rx = 4 + tilt.y * -6;
            const ry = tilt.x * 10;
            let transform = `translate3d(${fan * 26}px, ${index * 6}px, ${-index * 40}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${fan * 7}deg) scale(${1 - index * 0.06})`;
            let transition = "transform 0.45s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.3s ease";
            let cardOpacity = flinging ? 0 : 1 - index * 0.12;
            // Orden en la fila de entrada: izquierda, centro, derecha
            const slot = index === 0 ? 0 : index === 1 ? 1 : -1;
            if (phase === "hidden") {
              transform = `translate3d(${slot * spreadFit.gap}px, 70px, 0) scale(${spreadFit.scale * 0.8})`;
              transition = "none";
              cardOpacity = 0;
            } else if (phase === "spread") {
              transform = `translate3d(${slot * spreadFit.gap}px, 0, 0) rotateZ(${slot * -2}deg) scale(${spreadFit.scale})`;
              transition = `transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) ${(slot + 1) * 0.11}s, opacity 0.35s ease ${(slot + 1) * 0.11}s`;
              cardOpacity = 1;
            } else if (intro && phase === "stack" && !drag.active && !fling) {
              transition = "transform 0.55s cubic-bezier(0.5, 0, 0.2, 1.25), opacity 0.3s ease";
            }
            if (isTop && flinging) {
              transform = `translate3d(${fling!.dx}px, -40px, 40px) rotateZ(${fling!.dx * 0.05}deg) scale(0.92)`;
              transition = "transform 0.32s cubic-bezier(0.3, 0.7, 0.3, 1), opacity 0.32s ease";
            } else if (isTop && drag.active) {
              transform = `translate3d(${drag.dx}px, ${drag.dy * 0.4}px, 30px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${drag.dx * 0.06}deg) scale(1.03)`;
              transition = "none";
            }

            return (
              <div
                key={product.id}
                onPointerDown={isTop ? onDown : undefined}
                onPointerUp={isTop ? onUp : undefined}
                onPointerCancel={
                  isTop
                    ? () => {
                        reset();
                        onUserInteracting(false);
                      }
                    : undefined
                }
                role={isTop ? "link" : undefined}
                tabIndex={isTop ? 0 : -1}
                aria-hidden={isTop ? undefined : true}
                aria-label={isTop ? `${product.name}, ${product.priceIncl} €. Intro para verlo; flechas para pasar de tarjeta` : undefined}
                onKeyDown={
                  isTop
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(product.href);
                        } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                          e.preventDefault();
                          flingOut(e.key === "ArrowRight" ? 1 : -1);
                        }
                      }
                    : undefined
                }
                className={`absolute inset-0 rounded-[22px] bg-white ring-1 ring-slate-900/5 overflow-hidden flex flex-col ${
                  isTop
                    ? "cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 will-change-transform"
                    : "pointer-events-none"
                }`}
                style={{
                  transform,
                  transition,
                  opacity: cardOpacity,
                  zIndex: 20 - index,
                  touchAction: isTop ? "pan-y" : "auto",
                  boxShadow: isTop
                    ? "0 24px 48px -16px rgba(15,23,42,0.35), 0 8px 16px -8px rgba(15,23,42,0.18)"
                    : "0 12px 24px -12px rgba(15,23,42,0.25)",
                }}
              >
                {/* Foto completa (object-contain): nunca se recorta el juguete */}
                <div className="relative flex-1 min-h-0 bg-gradient-to-b from-slate-50 to-white p-2 sm:p-3">
                  <img
                    src={product.imageUrl}
                    alt={isTop ? product.name : ""}
                    draggable={false}
                    loading={isTop ? "eager" : "lazy"}
                    className="w-full h-full object-contain pointer-events-none drop-shadow-[0_10px_12px_rgba(15,23,42,0.18)]"
                  />
                  <span className="absolute top-3 right-3 flex flex-col items-end gap-1">
                    <span className={`rounded-full ${product.regularIncl ? "bg-[#e0245e]" : "bg-slate-950"} text-white px-2.5 py-1 text-xs sm:text-sm font-black tracking-tight shadow`}>
                      {product.priceIncl.replace(".", ",")} €
                    </span>
                    {product.regularIncl && (
                      <s className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-slate-500 shadow-sm">
                        {product.regularIncl.replace(".", ",")} €
                      </s>
                    )}
                  </span>
                </div>
                <div className="shrink-0 px-4 py-2.5 border-t border-slate-100">
                  {product.categoryName && (
                    <span className={`inline-block max-w-full truncate rounded-md px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider ${THEMES[theme].chip}`}>
                      {product.categoryName}
                    </span>
                  )}
                  <h3 className="mt-1 text-[13px] sm:text-sm font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.5em]">{product.name}</h3>
                </div>
              </div>
            );
          })
          .reverse()}
      </div>

      {deck.length > 1 && (
        <div className={`absolute bottom-0 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider pointer-events-none text-slate-500`}>
          <Hand className="w-3.5 h-3.5" aria-hidden="true" /> Desliza para ver más
        </div>
      )}
    </div>
  );
}

const AUTOPLAY_MS = 7000;

/** Círculos sólidos full color corporativo acumulados en la izquierda, con mezcla al solaparse. */
const BUBBLES = [
  { x: "10%", y: "20%", size: "clamp(150px, 21vw, 290px)", o: 0.44, d: 15, orange: false },
  { x: "28%", y: "28%", size: "clamp(120px, 16vw, 220px)", o: 0.42, d: 18, orange: true },
  { x: "16%", y: "68%", size: "clamp(140px, 20vw, 265px)", o: 0.46, d: 17, orange: true },
  { x: "35%", y: "72%", size: "clamp(105px, 14vw, 195px)", o: 0.4, d: 14, orange: false },
  { x: "6%", y: "48%", size: "clamp(78px, 10vw, 140px)", o: 0.38, d: 13, orange: false },
  { x: "39%", y: "46%", size: "clamp(62px, 8vw, 115px)", o: 0.38, d: 12, orange: true },
  { x: "22%", y: "86%", size: "clamp(54px, 7vw, 96px)", o: 0.36, d: 16, orange: false },
];

const BUBBLE_PURPLE = {
  backgroundColor: "#8d41fd",
};
const BUBBLE_ORANGE = {
  backgroundColor: "#f97316",
};

/** Círculos corporativos acumulados a la izquierda; al solaparse entre sí generan mezcla de color. */
function HeroBubbles({ variant }: { variant: "purple" | "mixed" }) {
  return (
    <div
      className="absolute inset-y-0 left-0 w-full lg:w-[56%] pointer-events-none overflow-hidden isolate"
      aria-hidden="true"
    >
      {BUBBLES.map((b, k) => {
        const s = b.size;
        const pad = "14px";
        const look = variant === "purple" && !b.orange ? BUBBLE_PURPLE : b.orange ? BUBBLE_ORANGE : BUBBLE_PURPLE;
        return (
          <span
            key={k}
            className="hero-bubble absolute rounded-full mix-blend-multiply"
            style={{
              width: s,
              height: s,
              left: `clamp(${pad}, calc(${b.x} - ${s} / 2), calc(100% - ${s} - ${pad}))`,
              top: `clamp(${pad}, calc(${b.y} - ${s} / 2), calc(100% - ${s} - ${pad}))`,
              opacity: b.o,
              ...look,
              animationDuration: `${b.d}s`,
              animationDelay: `${-k * 1.7}s`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Efecto de rayo eléctrico que separa el bloque de texto/burbujas de la zona de productos. */
function HeroLightningBolt({ theme }: { theme: Theme }) {
  const c1 = theme === "blackfriday" ? "#fde047" : theme === "cars" ? "#fde047" : theme === "figures" ? "#67e8f9" : "#fde047";
  const c2 = theme === "blackfriday" ? "#8d41fd" : theme === "cars" ? "#ff3800" : theme === "figures" ? "#8d41fd" : "#10b981";
  const glow = theme === "blackfriday" ? "rgba(250,204,21,0.55)" : theme === "cars" ? "rgba(255,140,0,0.55)" : "rgba(16,185,129,0.5)";
  return (
    <div
      className="pointer-events-none absolute right-4 top-5 sm:right-8 sm:top-8 lg:left-[44%] lg:right-auto lg:top-1/2 lg:-translate-y-1/2 z-[5] select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 220"
        className="hero-bolt w-16 h-28 sm:w-24 sm:h-44 lg:w-32 lg:h-60 opacity-85"
        style={{ filter: `drop-shadow(0 0 18px ${glow})` }}
        fill="none"
      >
        <defs>
          <linearGradient id={`bolt-${theme}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={c1} />
            <stop offset="55%" stopColor="#fb923c" />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <path
          d="M72 4 L18 112 L56 112 L34 216 L106 94 L66 94 Z"
          fill={`url(#bolt-${theme})`}
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Hero de portada: colección destacada + baraja de productos.
 * Se adapta sin recortes: en móvil apila texto, baraja y controles; en escritorio, dos columnas.
 */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const validSlides = useMemo(() => (slides || []).filter((s) => s.products.length > 0), [slides]);
  const [active, setActive] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [round, setRound] = useState(0);
  // La animación de entrada solo al cambiar de colección: en la primera carga el texto se ve al instante
  const [changed, setChanged] = useState(false);
  // Se incrementa al terminar la entrada de las tarjetas para lanzar el efecto del titular
  const [pop, setPop] = useState(0);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  const paused = interacting || hovered || reduced || validSlides.length < 2;
  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => {
      setChanged(true);
      setActive((i) => (i + 1) % validSlides.length);
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [active, paused, round, validSlides.length]);

  const slide = validSlides[active] || validSlides[0];
  if (!slide) return null;

  const go = (i: number) => {
    setChanged(true);
    setActive((i + validSlides.length) % validSlides.length);
    setRound((r) => r + 1);
  };

  const theme: Theme = slide.id.includes("black") ? "blackfriday" : slide.id.includes("cars") ? "cars" : slide.id.includes("figuras") ? "figures" : "news";
  const t = THEMES[theme];
  const dk = false; // todos los fondos son claros
  const bubbles = theme === "blackfriday";
  const bf = theme === "blackfriday";
  const anim = (extra = "") => (changed ? `hero-in ${extra}` : "");

  return (
    <section className="relative w-full max-w-[1440px] mx-auto px-3 sm:px-6 pt-3 sm:pt-5" aria-roledescription="carrusel" aria-label="Colecciones destacadas">
      <style jsx global>{`
        @keyframes hero-gradient-flow {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
        @keyframes hero-in {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: none; }
        }
        @keyframes hero-progress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        .animate-hero-gradient { background-size: 250% 250%; }
        @media (prefers-reduced-motion: no-preference) {
          .animate-hero-gradient { animation: hero-gradient-flow 7s ease infinite; }
          .hero-in { animation: hero-in 0.55s cubic-bezier(0.2, 0.9, 0.25, 1) both; }
          .hero-in-2 { animation-delay: 0.08s; }
          .hero-in-3 { animation-delay: 0.16s; }
        }
        @keyframes hero-pop {
          0% { transform: scale(1) rotate(0deg); filter: drop-shadow(0 6px 0 rgba(15,23,42,0.12)); }
          25% { transform: scale(1.28) rotate(-5deg); filter: drop-shadow(0 0 22px rgba(255,140,0,0.75)) brightness(1.15); }
          50% { transform: scale(0.94) rotate(2deg); }
          70% { transform: scale(1.07) rotate(-1deg); filter: drop-shadow(0 0 12px rgba(255,140,0,0.45)); }
          100% { transform: scale(1) rotate(0deg); filter: drop-shadow(0 6px 0 rgba(15,23,42,0.12)); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .hero-pop { animation: hero-pop 0.9s cubic-bezier(0.3, 1.4, 0.5, 1) both, hero-gradient-flow 7s ease infinite; }
        }
        @keyframes hero-bubble {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(12px, -26px, 0) scale(1.04); }
        }
        @keyframes hero-bolt {
          0%, 100% { transform: scale(1) rotate(-4deg); opacity: 0.82; }
          12% { transform: scale(1.09) rotate(-2deg); opacity: 1; }
          16% { transform: scale(0.98) rotate(-5deg); opacity: 0.72; }
          22% { transform: scale(1.07) rotate(-3deg); opacity: 1; }
          50% { transform: scale(1.02) rotate(-4deg); opacity: 0.86; }
        }
        @media (prefers-reduced-motion: no-preference) {
          .hero-bubble { animation: hero-bubble ease-in-out infinite; }
          .hero-bolt { animation: hero-bolt 3.6s ease-in-out infinite; }
        }
        .hero-progress { transform-origin: left; animation: hero-progress ${AUTOPLAY_MS}ms linear both; }
        .hero-tags::-webkit-scrollbar { display: none; }
      `}</style>

      <div
        className={`relative overflow-hidden rounded-[28px] sm:rounded-[36px] bg-gradient-to-br ${t.bg} ring-1 ring-slate-900/5 transition-colors duration-700`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Decoración de fondo */}
        {!bubbles && (
          <>
            <div className={`absolute -top-24 -right-16 w-72 h-72 sm:w-[28rem] sm:h-[28rem] rounded-full blur-3xl opacity-30 pointer-events-none transition-colors duration-700 ${t.glowA}`} aria-hidden="true" />
            <div className={`absolute -bottom-32 -left-20 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl opacity-25 pointer-events-none transition-colors duration-700 ${t.glowB}`} aria-hidden="true" />
          </>
        )}
        <HeroBubbles key={bubbles ? "bf" : "rest"} variant={bubbles ? "purple" : "mixed"} />
        <HeroLightningBolt theme={theme} />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-2 lg:gap-6 px-5 pt-6 pb-4 sm:px-10 sm:pt-10 lg:px-14 lg:py-10">
          {/* Texto */}
          <div key={`txt-${slide.id}`} className={`lg:col-span-6 xl:col-span-5 min-w-0 ${dk ? "text-white" : "text-slate-900"}`}>
{slide.headline ? (
              <h1 className={`${anim("hero-in-2")} font-black uppercase tracking-tight ${dk ? "text-white" : "text-slate-950"}`}>
                <span className={`inline-block -rotate-2 rounded-xl ${bf ? "bg-[#8d41fd] text-white" : "bg-slate-950 text-white"} px-3 py-1.5 text-sm sm:text-xl lg:text-2xl tracking-wide shadow-lg`}>
                  {slide.headline.kicker}
                </span>
                <span className="mt-2 sm:mt-3 flex items-center gap-2 sm:gap-4">
                  <span
                    key={`pop-${pop}`}
                    className={`${pop ? "hero-pop" : ""} inline-block origin-left text-transparent bg-clip-text bg-gradient-to-br animate-hero-gradient leading-none pt-[0.08em] pb-[0.02em] px-[0.03em] -ml-[0.03em] text-[104px] sm:text-[150px] xl:text-[170px] tracking-tighter drop-shadow-[0_6px_0_rgba(15,23,42,0.12)] ${t.text}`}
                  >
                    {slide.headline.big}
                  </span>
                  <span className="flex flex-col leading-[0.9]">
                    <span className={`text-xl sm:text-3xl xl:text-4xl ${dk ? "text-white" : "text-slate-950"}`}>{slide.headline.bigTop}</span>
                    <span className={`text-[28px] sm:text-5xl text-transparent bg-clip-text bg-gradient-to-r ${t.text}`}>{slide.headline.bigBottom}</span>
                  </span>
                </span>
                <span className="mt-2 sm:mt-3 block text-2xl sm:text-4xl xl:text-5xl leading-[0.95]">
                  {slide.headline.tail}
                </span>
              </h1>
            ) : (
            <h1 className={`${anim("hero-in-2")} text-[34px] leading-[0.95] sm:text-6xl lg:text-[3.4rem] xl:text-7xl font-black uppercase tracking-tight`}>
              <span className={`block ${dk ? "text-white" : "text-slate-950"}`}>{slide.titlePrefix}</span>
              <span className={`block text-transparent bg-clip-text bg-gradient-to-r animate-hero-gradient pb-1 ${t.text}`}>{slide.titleHighlight}</span>
            </h1>
            )}
            <p className={`${anim("hero-in-3")} mt-3 sm:mt-5 text-[15px] sm:text-lg lg:text-xl font-medium ${dk ? "text-zinc-300" : "text-slate-600"} leading-snug max-w-xl`}>{slide.description}</p>

            {slide.ctaHref && slide.ctaLabel && (
              <div className={`${anim("hero-in-3")} mt-4 sm:mt-7 flex flex-wrap items-center gap-3`}>
                <Link
                  href={slide.ctaHref}
                  className={`inline-flex items-center gap-2 rounded-2xl ${bf ? "bg-[#8d41fd] hover:bg-[#752ce8] text-white" : "bg-slate-950 hover:bg-slate-800 text-white"} px-5 py-3 sm:px-7 sm:py-4 text-xs sm:text-sm font-black uppercase tracking-wide shadow-lg shadow-slate-900/20 transition hover:-translate-y-0.5`}
                >
                  {slide.ctaLabel}
                </Link>
              </div>
            )}


          </div>

          {/* Baraja */}
          <div className="lg:col-span-6 xl:col-span-7 min-w-0">
            <InteractiveCardDeck
              key={slide.id}
              products={slide.products}
              theme={theme}
              onUserInteracting={setInteracting}
              intro={Boolean(slide.headline)}
              onIntroDone={() => setPop((n) => n + 1)}
            />
          </div>
        </div>

        {/* Controles: pestañas con progreso + flechas (sin tapar contenido) */}
        {validSlides.length > 1 && (
          <div className="relative z-10 flex items-center gap-2 sm:gap-3 px-5 pb-5 sm:px-10 lg:px-14 sm:pb-8">
            <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${validSlides.length}, minmax(0, 1fr))` }} role="tablist">
              {validSlides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => go(i)}
                  className={`group text-left min-w-0 rounded-xl px-2.5 py-2 transition ${i === active ? (dk ? "bg-white/10 ring-1 ring-white/15" : "bg-white/80 shadow-sm ring-1 ring-slate-900/5") : dk ? "hover:bg-white/5" : "hover:bg-white/50"}`}
                >
                  <span className={`block h-1 rounded-full ${dk ? "bg-white/15" : "bg-slate-900/10"} overflow-hidden`}>
                    {i === active && (
                      <span
                        key={`${active}-${round}-${paused ? "p" : "r"}`}
                        className={`block h-full rounded-full ${t.bar} ${paused ? "" : "hero-progress"}`}
                        style={paused ? { width: "100%" } : undefined}
                      />
                    )}
                  </span>
                  <span className={`mt-1.5 block truncate text-[10px] sm:text-xs font-black uppercase tracking-wider ${i === active ? (dk ? "text-white" : "text-slate-900") : dk ? "text-zinc-400 group-hover:text-zinc-200" : "text-slate-500 group-hover:text-slate-700"}`}>
                    {s.tabLabel || s.titlePrefix}
                  </span>
                </button>
              ))}
            </div>
            <div className="hidden sm:flex items-center gap-2">
              <button type="button" onClick={() => go(active - 1)} className="grid place-items-center w-11 h-11 rounded-full bg-white text-slate-800 shadow-md ring-1 ring-slate-900/5 transition hover:scale-105 active:scale-95" aria-label="Colección anterior">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => go(active + 1)} className="grid place-items-center w-11 h-11 rounded-full bg-slate-950 text-white shadow-md transition hover:scale-105 active:scale-95" aria-label="Siguiente colección">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
