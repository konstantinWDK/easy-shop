"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "./CartContext";
import { PayPalCheckoutButtons } from "./PayPalCheckoutButtons";
import {
  Menu,
  User,
  ShoppingCart,
  Search,
  LogOut,
  LogIn,
  Gamepad2,
  Heart,
  Crown,
  Sparkles,
  Target,
  Music,
  Zap,
  Bot,
  Users,
  X,
  Check,
  Mail,
  Tag,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from "lucide-react";

interface StoreHeaderProps {
  categories: Array<{ id: number; legacyId?: number | null; name: string; slug: string }>;
  csrfToken: string;
  initialQuery?: string;
}

const GORRAS_LINKS = [
  { label: "Dibujos animados y series", href: "/categoria/dibujos-animados-y-series" },
  { label: "Gorras de Superhéroes", href: "/categoria/gorras-de-superheroes" },
  { label: "Gorras Dragon Ball", href: "/categoria/gorras-dragon-ball" },
  { label: "Gorras Looney Tunes", href: "/categoria/looney-tunes" },
  { label: "Gorras Street Fighter", href: "/categoria/gorras-street-fighter" },
  { label: "Gorras Tortugas Ninja", href: "/categoria/gorras-tortugas-ninja" },
  { label: "Gorras Pokémon", href: "/categoria/gorras-pokemon" },
  { label: "Gorras Sonic", href: "/categoria/gorras-sonic" },
  { label: "Gorras One Piece", href: "/categoria/gorras-one-piece" },
  { label: "Gorras Naruto", href: "/categoria/gorras-naruto" },
  { label: "Gorras Rick y Morty", href: "/categoria/gorras-rick-y-morty" },
  { label: "Gorras Star Wars", href: "/categoria/gorras-de-star-wars" },
  { label: "Gorras Saint Seiya", href: "/categoria/gorras-saint-seiya" },
  { label: "Gorras Hunter x Hunter", href: "/categoria/gorras-hunter-x-hunter" },
  { label: "Gorras Visera Plana", href: "/categoria/gorras-con-visera-plana" },
  { label: "Gorras Visera Curvada", href: "/categoria/gorras-con-visera-curvada" },
  { label: "Gorras Trucker", href: "/categoria/gorras-trucker" },
  { label: "Gorras Vintage", href: "/categoria/gorras-vintage" },
  { label: "Gorras Traperas", href: "/categoria/gorras-traperas" },
  { label: "Gorras de Animales", href: "/categoria/gorras-de-animales" },
  { label: "Estampado 3D", href: "/categoria/estampado-3d-gorra" },
  { label: "Estilo Rapero", href: "/categoria/estilo-rapero" },
  { label: "Gorras de Gamers", href: "/categoria/gorras-de-gamers-videojuegos" },
  { label: "Gorras Newsboy", href: "/categoria/gorras-newsboy" },
  { label: "Gorras para Niños", href: "/categoria/gorras-para-ninos" },
  { label: "Gorras Skate", href: "/categoria/gorras-para-hacer-skate" },
  { label: "Gorras Luminosas", href: "/categoria/gorras-luminosas-fluorescentes" },
  { label: "Gorras Deportivas", href: "/categoria/gorras-deportivas" },
  { label: "Marcas de Coches", href: "/categoria/marcas-de-coches" },
  { label: "Gorras Graffiti", href: "/categoria/gorras-graffiti" },
  { label: "Gorras Cerradas", href: "/categoria/gorras-cerradas" },
];

const GORROS_LINKS = [
  { label: "Gorros para Hombre", href: "/categoria/gorros-para-hombre" },
  { label: "Gorros de Mujer", href: "/categoria/gorros-de-mujer" },
  { label: "Invierno con Visera", href: "/categoria/gorros-de-invierno-con-visera" },
  { label: "Gorros con Pon Pon", href: "/categoria/gorros-con-pon-pon" },
  { label: "Gorro con Estampado", href: "/categoria/gorro-con-estampado" },
  { label: "Gorros con Orejas", href: "/categoria/gorros-con-orejas" },
  { label: "Gorros con Logotipo", href: "/categoria/gorros-con-logotipo" },
  { label: "Niños 2-8 años", href: "/categoria/gorros-para-ninos-2-8-anos" },
  { label: "Gorros de Verano", href: "/categoria/gorros-de-verano" },
  { label: "Gorros Tipo Aviador", href: "/categoria/gorros-tipo-aviador" },
  { label: "Gorros de Esquiar", href: "/categoria/gorros-de-esquiar" },
  { label: "Gorros Superhéroes", href: "/categoria/gorros-de-superheroes" },
  { label: "Gorros de Pescador", href: "/categoria/gorros-de-pescador" },
  { label: "Gorros con Frases", href: "/categoria/gorros-con-frases" },
  { label: "Gorro Docker", href: "/categoria/gorro-docker" },
  { label: "Gorros Anime", href: "/categoria/gorros-anime" },
  { label: "Gorros de Disney", href: "/categoria/gorros-de-disney" },
];

const SOMBREROS_LINKS = [
  { label: "Sombrero para Hombre", href: "/categoria/sombrero-para-hombre" },
  { label: "Sombreros de Mujer", href: "/categoria/sombreros-de-mujer" },
  { label: "Sombrero Trilby", href: "/categoria/sombrero-trilby" },
  { label: "Sombrero de Vaquero", href: "/categoria/sombrero-de-vaquero" },
  { label: "Sombrero de Ala Ancha", href: "/categoria/sombrero-de-ala-ancha" },
  { label: "Sombreros para Pescar", href: "/categoria/sombreros-para-pescar" },
  { label: "Boinas y Gatsby", href: "/categoria/boinas-y-gatsby" },
];

type MegaTabKey = null | "gorras" | "gorros" | "sombreros";
export function StoreHeader({ csrfToken, initialQuery }: StoreHeaderProps) {
  const router = useRouter();
  const { items, isOpen, setIsOpen, removeItem, updateQty, clearCart, totalItems, totalPriceTaxIncl, promotions, promotionHints, promoDiscountIncl } =
    useCart();

  const [activeMegaTab, setActiveMegaTab] = useState<MegaTabKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedTab, setMobileExpandedTab] = useState<MegaTabKey>("gorras");
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/customer")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d && typeof d.authenticated === "boolean") {
          setIsCustomerLoggedIn(d.authenticated);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [userMenuOpen]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  async function handleHeaderLogout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({ csrfToken }),
      });
      setIsCustomerLoggedIn(false);
      setUserMenuOpen(false);
      router.refresh();
    } catch {
      // Ignore network error
    }
  }

  const [checkoutStep, setCheckoutStep] = useState<"cart" | "details" | "success">("cart");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loadingPayPal, setLoadingPayPal] = useState(false);
  const [orderConfirmedRef, setOrderConfirmedRef] = useState<string | null>(null);
  const [orderConfirmedInvoice, setOrderConfirmedInvoice] = useState<number | null>(null);
  const [orderConfirmedTotal, setOrderConfirmedTotal] = useState<number | null>(null);
  const [orderConfirmedEmail, setOrderConfirmedEmail] = useState<string>("");

  // Cupón: el descuento lo calcula siempre el servidor; aquí solo se muestra.
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; name: string; discountIncl: number; totalIncl: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const cartKey = items.map((i) => `${i.productId}:${i.variantId ?? 0}:${i.quantity}`).join("|");

  async function applyCoupon(code: string, silent = false) {
    if (!code.trim() || items.length === 0) return;
    setCouponLoading(true);
    if (!silent) setCouponError(null);
    try {
      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          code: code.trim(),
          email: customerForm.email || "",
          items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCoupon(null);
        setCouponError(data?.error || "Código no válido.");
        return;
      }
      setCoupon({ code: data.code, name: data.name, discountIncl: data.discountIncl, totalIncl: data.totalIncl });
      setCouponError(null);
      setCouponInput(data.code);
    } catch {
      setCouponError("No se pudo comprobar el código.");
    } finally {
      setCouponLoading(false);
    }
  }

  // Si cambia el carrito, se vuelve a calcular el descuento del cupón aplicado.
  useEffect(() => {
    if (coupon && items.length) void applyCoupon(coupon.code, true);
    if (!items.length) setCoupon(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);

  const SHIPPING_COST = 6;
  // el cupón ya viene calculado por el servidor sobre los precios con promociones
  const payableTotal = coupon ? coupon.totalIncl : totalPriceTaxIncl - promoDiscountIncl + SHIPPING_COST;

  const [customerForm, setCustomerForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    dni: "",
    address1: "",
    postcode: "",
    city: "",
  });

  // Paso 1: el formulario valida los datos; paso 2: el cliente paga con los botones de PayPal.
  const [paymentReady, setPaymentReady] = useState(false);
  const cartItemsPayload = () =>
    items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity }));

  function handlePayPalCheckout(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setPaymentReady(true);
  }

  /** Crea la orden en PayPal con el importe calculado en el servidor. */
  async function createPayPalOrder(): Promise<string> {
    setStatusMessage(null);
    const createRes = await fetch("/api/paypal/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csrfToken,
        couponCode: coupon?.code,
        email: customerForm.email || undefined,
        items: cartItemsPayload(),
      }),
    });
    const createData = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      if (createData?.couponError) {
        setCoupon(null);
        setCouponError(createData.error);
      }
      const msg = createData?.couponError ? `Cupón no aplicado: ${createData.error}` : createData?.error || "No se pudo iniciar el pago.";
      setStatusMessage(msg);
      throw new Error(msg);
    }
    return createData.paypalOrderId as string;
  }

  /** Tras aprobar el pago en PayPal: se cobra y se crea el pedido. */
  async function capturePayPalOrder(paypalOrderId: string) {
    setLoadingPayPal(true);
    setStatusMessage(null);
    try {
      const captureRes = await fetch("/api/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          paypalOrderId,
          couponCode: coupon?.code,
          customer: customerForm,
          items: cartItemsPayload(),
        }),
      });
      const captureData = await captureRes.json().catch(() => ({}));
      if (!captureRes.ok) {
        setStatusMessage(captureData?.error || "No se pudo completar el pago en PayPal.");
        return;
      }
      setOrderConfirmedRef(captureData.reference);
      setOrderConfirmedInvoice(typeof captureData.invoiceNumber === "number" ? captureData.invoiceNumber : null);
      setOrderConfirmedTotal(payableTotal);
      setCoupon(null);
      setCouponInput("");
      setOrderConfirmedEmail(customerForm.email);
      clearCart();
      setPaymentReady(false);
      setCheckoutStep("success");
    } catch {
      setStatusMessage("Error de red al confirmar el pago. Si PayPal te ha cobrado, contacta con nosotros.");
    } finally {
      setLoadingPayPal(false);
    }
  }


  return (
    <>
      <div className="bg-[#ffdb00] text-slate-950 text-center text-xs sm:text-sm font-bold py-1.5 px-3 border-b border-black/10">
        Envío gratis con seguimiento en todos tus pedidos · Tienda de Gorras Online
      </div>
      <header
        className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm"
        onMouseLeave={() => setActiveMegaTab(null)}
      >
        <div className="max-w-[1440px] mx-auto px-4 py-2.5 sm:py-3 flex items-center justify-between gap-3 lg:gap-6">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                setSearchOpen(false);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 shrink-0"
              aria-label="Abrir menú de categorías"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link href="/" className="inline-flex items-center shrink-0">
              <img
                src="/legacy-media/logo/my-shop-logo-1589026578.jpg"
                alt="Easy Shop - Tienda Online de Gorras"
                width={220}
                height={70}
                className="h-11 sm:h-14 w-auto object-contain"
              />
            </Link>
          </div>

          <form
            action="/"
            method="GET"
            className="hidden md:flex flex-1 min-w-0 max-w-xl mx-auto items-center bg-slate-50 border border-slate-300 focus-within:border-slate-900 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#ffdb00]/60 rounded-xl p-1 transition"
          >
            <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
            <input
              type="search"
              name="q"
              defaultValue={initialQuery || ""}
              placeholder="Busca gorra, gorro, boina o sombrero..."
              className="w-full min-w-0 bg-transparent px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#ffdb00] hover:bg-yellow-400 text-slate-950 text-xs font-black transition shrink-0"
            >
              Buscar
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                setMobileMenuOpen(false);
                setSearchOpen(!searchOpen);
              }}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              aria-label="Buscar productos"
            >
              <Search className="w-4 h-4" />
            </button>

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 transition"
              >
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">{isCustomerLoggedIn ? "Mi Cuenta" : "Entrar"}</span>
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                  <Link
                    href="/mi-cuenta"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 hover:bg-slate-50 font-semibold text-slate-800"
                  >
                    {isCustomerLoggedIn ? <User className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                    <span>{isCustomerLoggedIn ? "Panel de Mi Cuenta" : "Iniciar sesión / Registro"}</span>
                  </Link>
                  {isCustomerLoggedIn && (
                    <button
                      type="button"
                      onClick={handleHeaderLogout}
                      className="w-full flex items-center gap-2 px-3.5 py-2 hover:bg-rose-50 font-semibold text-rose-600 text-left"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Cerrar sesión</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-extrabold transition"
            >
              <ShoppingCart className="w-4 h-4 text-[#ffdb00]" />
              <span className="hidden sm:inline">Carrito</span>
              {totalItems > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#ffdb00] text-slate-950 text-[11px] font-black">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="md:hidden border-t border-slate-100 px-4 py-2.5 bg-slate-50">
            <form action="/" method="GET" className="flex items-center gap-2">
              <input
                ref={searchInputRef}
                type="search"
                name="q"
                defaultValue={initialQuery || ""}
                placeholder="Busca gorra, gorro, boina..."
                className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[#ffdb00] text-slate-950 text-xs font-black"
              >
                Ir
              </button>
            </form>
          </div>
        )}

        {/* Barra Horizontal de Categorías (estilo Warehouse negro + #ffdb00) */}
        <nav className="hidden lg:block relative bg-[#131212] border-b-2 border-[#ffdb00]">
          <div className="max-w-[1440px] mx-auto px-4 relative">
            <ul className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white">
              <li onMouseEnter={() => setActiveMegaTab("gorras")}>
                <Link
                  href="/categoria/gorras-hombre"
                  onClick={() => setActiveMegaTab(null)}
                  className={`inline-flex items-center gap-1.5 px-4 py-3 transition ${
                    activeMegaTab === "gorras" ? "bg-[#ffdb00] text-slate-950" : "hover:text-[#ffdb00]"
                  }`}
                >
                  <img src="/legacy-media/cms/banners/gorramenu.png" alt="" className="w-5 h-5 object-contain shrink-0" />
                  <span>Gorras</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </Link>
              </li>
              <li onMouseEnter={() => setActiveMegaTab("gorros")}>
                <Link
                  href="/categoria/gorros"
                  onClick={() => setActiveMegaTab(null)}
                  className={`inline-flex items-center gap-1.5 px-4 py-3 transition ${
                    activeMegaTab === "gorros" ? "bg-[#ffdb00] text-slate-950" : "hover:text-[#ffdb00]"
                  }`}
                >
                  <img src="/legacy-media/cms/banners/gorromenu.png" alt="" className="w-5 h-5 object-contain shrink-0" />
                  <span>Gorros</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </Link>
              </li>
              <li onMouseEnter={() => setActiveMegaTab(null)}>
                <Link
                  href="/categoria/boinas-y-gatsby"
                  onClick={() => setActiveMegaTab(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-3 hover:text-[#ffdb00] transition"
                >
                  <span>Boinas</span>
                </Link>
              </li>
              <li onMouseEnter={() => setActiveMegaTab("sombreros")}>
                <Link
                  href="/categoria/sombreros"
                  onClick={() => setActiveMegaTab(null)}
                  className={`inline-flex items-center gap-1.5 px-4 py-3 transition ${
                    activeMegaTab === "sombreros" ? "bg-[#ffdb00] text-slate-950" : "hover:text-[#ffdb00]"
                  }`}
                >
                  <img src="/legacy-media/cms/banners/sombreromenu.png" alt="" className="w-5 h-5 object-contain shrink-0" />
                  <span>Sombreros</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </Link>
              </li>
              <li onMouseEnter={() => setActiveMegaTab(null)}>
                <Link
                  href="/#tematicas-top"
                  onClick={() => setActiveMegaTab(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-[#ffdb00] hover:underline transition"
                >
                  <span>Temáticas TOP</span>
                </Link>
              </li>
            </ul>
          </div>

          {activeMegaTab && (
            <div className="absolute left-0 right-0 top-full bg-white text-slate-900 border-b border-slate-200 shadow-2xl z-40">
              <div className="max-w-[1440px] mx-auto px-6 py-5 grid grid-cols-3 md:grid-cols-4 gap-3 text-xs">
                {(activeMegaTab === "gorras"
                  ? GORRAS_LINKS
                  : activeMegaTab === "gorros"
                  ? GORROS_LINKS
                  : SOMBREROS_LINKS
                ).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setActiveMegaTab(null)}
                    className="px-3 py-2 rounded-lg hover:bg-[#ffdb00]/25 font-bold text-slate-800 hover:text-slate-950 transition"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 pb-8 space-y-3 max-h-[calc(100dvh-68px)] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-xs font-black uppercase tracking-wider text-slate-950">
                Categorías Easy Shop
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cerrar</span>
              </button>
            </div>
            {[
              { key: "gorras" as const, title: "Gorras", href: "/categoria/gorras-hombre", links: GORRAS_LINKS },
              { key: "gorros" as const, title: "Gorros", href: "/categoria/gorros", links: GORROS_LINKS },
              { key: "sombreros" as const, title: "Sombreros", href: "/categoria/sombreros", links: SOMBREROS_LINKS },
            ].map((sec) => (
              <div key={sec.key} className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5">
                  <Link
                    href={sec.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs font-extrabold text-slate-900"
                  >
                    {sec.title}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileExpandedTab(mobileExpandedTab === sec.key ? null : sec.key)}
                    className="text-xs font-bold text-slate-700 px-2 py-0.5"
                  >
                    {mobileExpandedTab === sec.key ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
                {mobileExpandedTab === sec.key && (
                  <div className="p-3 grid grid-cols-2 gap-2 bg-white text-xs">
                    {sec.links.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="text-slate-700 hover:text-slate-950 font-semibold truncate"
                      >
                        • {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <Link
              href="/categoria/boinas-y-gatsby"
              onClick={() => setMobileMenuOpen(false)}
              className="block border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 text-xs font-extrabold text-slate-900"
            >
              Boinas y Gatsby
            </Link>
          </div>
        )}
      </header>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {checkoutStep === "cart" && "Tu Carrito de Compra"}
                {checkoutStep === "details" && "Datos de Envío y Pago PayPal"}
                {checkoutStep === "success" && "¡Pedido Confirmado!"}
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1"
              >
                <X className="w-4 h-4" />
                <span>Cerrar</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {checkoutStep === "cart" && (
                <>
                  {items.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 text-sm">
                      Tu carrito está vacío. Añade alguna gorra o producto del catálogo para comenzar.
                    </div>
                  ) : (
                    items.map((item) => (
                      <div
                        key={`${item.productId}-${item.variantId || 0}`}
                        className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-16 h-16 rounded-lg object-contain bg-white border border-slate-200"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                          {item.variantLabel && (
                            <p className="text-xs text-slate-500">{item.variantLabel}</p>
                          )}
                          <p className="text-xs font-semibold text-brand-600 mt-0.5">
                            {item.unitPriceTaxIncl.toFixed(2)} € (IVA incl.)
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(item.productId, item.variantId, item.quantity - 1)
                              }
                              className="w-6 h-6 rounded bg-white border border-slate-300 text-xs font-bold"
                            >
                              -
                            </button>
                            <span className="text-xs font-semibold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQty(item.productId, item.variantId, item.quantity + 1)
                              }
                              className="w-6 h-6 rounded bg-white border border-slate-300 text-xs font-bold"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.productId, item.variantId)}
                              className="ml-auto text-xs text-red-600 hover:underline"
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {checkoutStep === "details" && (
                <form id="paypal-checkout-form" onSubmit={handlePayPalCheckout} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Nombre *</label>
                      <input
                        required
                        value={customerForm.firstName}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, firstName: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Apellidos *</label>
                      <input
                        required
                        value={customerForm.lastName}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, lastName: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Email *</label>
                    <input
                      type="email"
                      required
                      value={customerForm.email}
                      onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">DNI / NIF *</label>
                      <input
                        required
                        value={customerForm.dni}
                        onChange={(e) => setCustomerForm({ ...customerForm, dni: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Teléfono *</label>
                      <input
                        required
                        value={customerForm.phone}
                        onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Dirección de Entrega *
                    </label>
                    <input
                      required
                      value={customerForm.address1}
                      onChange={(e) =>
                        setCustomerForm({ ...customerForm, address1: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Código Postal *
                      </label>
                      <input
                        required
                        value={customerForm.postcode}
                        onChange={(e) =>
                          setCustomerForm({ ...customerForm, postcode: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Ciudad *</label>
                      <input
                        required
                        value={customerForm.city}
                        onChange={(e) => setCustomerForm({ ...customerForm, city: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  {statusMessage && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                      {statusMessage}
                    </div>
                  )}
                </form>
              )}

              {checkoutStep === "success" && (
                <div className="space-y-5 text-center">
                  <div className="relative mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                    <Check className="w-8 h-8" />
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-lg font-black text-slate-900">
                      ¡Gracias por tu compra en Easy Shop!
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tu pago se ha procesado correctamente y ya estamos preparando tu pedido.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-semibold">Referencia del pedido</span>
                      <span className="font-mono font-black text-slate-900">
                        {orderConfirmedRef}
                      </span>
                    </div>
                    {orderConfirmedInvoice && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-semibold">Factura</span>
                        <span className="font-bold text-slate-900">
                          FA-{String(orderConfirmedInvoice).padStart(6, "0")}
                        </span>
                      </div>
                    )}
                    {orderConfirmedTotal !== null && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-semibold">Total pagado</span>
                        <span className="font-black text-brand-600">
                          {orderConfirmedTotal.toFixed(2)} €
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-purple-50 border border-purple-100 p-3 text-[11px] text-purple-900 flex items-start gap-2">
                    <Mail className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <span>
                      Hemos enviado la confirmación de tu compra a{" "}
                      <strong>{orderConfirmedEmail || "tu correo"}</strong>. Podrás descargar tu
                      factura desde Mi Cuenta.
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <a
                      href="/mi-cuenta"
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-xs transition"
                    >
                      Ver mis pedidos y facturas →
                    </a>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="w-full border border-slate-300 text-slate-700 font-bold py-2.5 rounded-xl text-xs hover:bg-slate-50 transition"
                    >
                      Seguir comprando
                    </button>
                  </div>
                </div>
              )}
            </div>

            {items.length > 0 && checkoutStep !== "success" && (
              <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
                {coupon ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-emerald-800">
                      <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        <strong>{coupon.code}</strong> · {coupon.name}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCoupon(null);
                        setCouponInput("");
                        setCouponError(null);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-red-600"
                      aria-label="Quitar cupón"
                    >
                      <span>Quitar</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void applyCoupon(couponInput);
                    }}
                    className="space-y-1"
                  >
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="¿Tienes un código de descuento?"
                        maxLength={40}
                        autoComplete="off"
                        className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase placeholder:normal-case"
                      />
                      <button
                        type="submit"
                        disabled={couponLoading || !couponInput.trim()}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
                      >
                        {couponLoading ? "…" : "Aplicar"}
                      </button>
                    </div>
                    {couponError && <p className="text-[11px] font-semibold text-red-600">{couponError}</p>}
                  </form>
                )}
                <div className="space-y-1 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal productos</span>
                    <span>{totalPriceTaxIncl.toFixed(2)} €</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Gastos de transporte</span>
                    <span>{SHIPPING_COST.toFixed(2)} €</span>
                  </div>
                  {promotions.map((p) => (
                    <div key={p.id} className="flex justify-between text-emerald-700 font-semibold">
                      <span>{p.label} ({p.units} uds.)</span>
                      <span>-{p.discountIncl.toFixed(2)} €</span>
                    </div>
                  ))}
                  {promotionHints.map((h) => (
                    <div key={h.id} className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2 py-1.5 text-[11px] font-semibold">
                      🚗 Añade {h.need} {h.need === 1 ? "coche" : "coches"} más de Cars y llévate un {h.percent}% en todos ({h.label})
                    </div>
                  ))}
                  {coupon && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Descuento ({coupon.code})</span>
                      <span>-{coupon.discountIncl.toFixed(2)} €</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>Total (IVA 21% incl.)</span>
                  <span className="text-lg text-brand-600">{payableTotal.toFixed(2)} €</span>
                </div>

                {checkoutStep === "cart" ? (
                  <div className="space-y-2">
                    <Link
                      href="/checkout"
                      onClick={() => setIsOpen(false)}
                      className="block w-full text-center bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 rounded-xl text-sm transition shadow-sm"
                    >
                      Pagar / Checkout →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="w-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition"
                    >
                      Seguir comprando
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentReady(false);
                        setCheckoutStep("cart");
                      }}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 self-start"
                    >
                      ← Volver
                    </button>
                    {paymentReady ? (
                      <div className="flex-1 min-w-0 space-y-1">
                        {loadingPayPal && (
                          <p className="text-center text-xs font-semibold text-slate-600">Confirmando el pago…</p>
                        )}
                        <PayPalCheckoutButtons
                          createOrder={createPayPalOrder}
                          onApprove={capturePayPalOrder}
                          onError={(m) => setStatusMessage(m)}
                          disabled={loadingPayPal}
                        />
                      </div>
                    ) : (
                      <button
                        type="submit"
                        form="paypal-checkout-form"
                        className="flex-1 bg-[#0070ba] hover:bg-[#003087] text-white font-bold py-2.5 rounded-xl text-sm transition"
                      >
                        Continuar al pago →
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
