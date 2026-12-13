export interface DataLayerItem {
  item_id: string;
  item_name: string;
  item_variant?: string;
  item_category?: string;
  price: number;
  quantity: number;
  index?: number;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

function roundCurrency(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function pushEcommerceEvent(
  eventName: string,
  ecommercePayload: Record<string, unknown>
) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  // Limpiar objeto ecommerce previo según especificación oficial de GA4/GTM
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: eventName,
    ecommerce: {
      currency: "EUR",
      ...ecommercePayload,
    },
  });
}

export function trackViewItemList(listName: string, items: DataLayerItem[]) {
  if (items.length === 0) return;
  pushEcommerceEvent("view_item_list", {
    item_list_name: listName,
    items: items.slice(0, 24).map((item, idx) => ({
      ...item,
      price: roundCurrency(item.price),
      index: item.index ?? idx,
    })),
  });
}

export function trackViewItem(item: DataLayerItem) {
  pushEcommerceEvent("view_item", {
    value: roundCurrency(item.price * (item.quantity || 1)),
    items: [
      {
        ...item,
        price: roundCurrency(item.price),
        quantity: item.quantity || 1,
      },
    ],
  });
}

export function trackAddToCart(item: DataLayerItem) {
  const qty = item.quantity || 1;
  pushEcommerceEvent("add_to_cart", {
    value: roundCurrency(item.price * qty),
    items: [
      {
        ...item,
        price: roundCurrency(item.price),
        quantity: qty,
      },
    ],
  });
}

export function trackRemoveFromCart(item: DataLayerItem) {
  const qty = item.quantity || 1;
  pushEcommerceEvent("remove_from_cart", {
    value: roundCurrency(item.price * qty),
    items: [
      {
        ...item,
        price: roundCurrency(item.price),
        quantity: qty,
      },
    ],
  });
}

export function trackViewCart(items: DataLayerItem[], totalValue: number) {
  if (items.length === 0) return;
  pushEcommerceEvent("view_cart", {
    value: roundCurrency(totalValue),
    items: items.map((item) => ({
      ...item,
      price: roundCurrency(item.price),
    })),
  });
}

export function trackBeginCheckout(
  items: DataLayerItem[],
  totalValue: number,
  coupon?: string
) {
  if (items.length === 0) return;
  pushEcommerceEvent("begin_checkout", {
    value: roundCurrency(totalValue),
    ...(coupon ? { coupon } : {}),
    items: items.map((item) => ({
      ...item,
      price: roundCurrency(item.price),
    })),
  });
}

export function trackAddShippingInfo(
  items: DataLayerItem[],
  totalValue: number,
  shippingTier: string,
  coupon?: string
) {
  if (items.length === 0) return;
  pushEcommerceEvent("add_shipping_info", {
    value: roundCurrency(totalValue),
    shipping_tier: shippingTier,
    ...(coupon ? { coupon } : {}),
    items: items.map((item) => ({
      ...item,
      price: roundCurrency(item.price),
    })),
  });
}

export function trackAddPaymentInfo(
  items: DataLayerItem[],
  totalValue: number,
  paymentType: string,
  coupon?: string
) {
  if (items.length === 0) return;
  pushEcommerceEvent("add_payment_info", {
    value: roundCurrency(totalValue),
    payment_type: paymentType,
    ...(coupon ? { coupon } : {}),
    items: items.map((item) => ({
      ...item,
      price: roundCurrency(item.price),
    })),
  });
}

export function trackPurchase(params: {
  transactionId: string;
  value: number;
  shipping?: number;
  tax?: number;
  coupon?: string;
  items: DataLayerItem[];
}) {
  pushEcommerceEvent("purchase", {
    transaction_id: params.transactionId,
    value: roundCurrency(params.value),
    shipping: roundCurrency(params.shipping ?? 0),
    ...(typeof params.tax === "number" ? { tax: roundCurrency(params.tax) } : {}),
    ...(params.coupon ? { coupon: params.coupon } : {}),
    items: params.items.map((item) => ({
      ...item,
      price: roundCurrency(item.price),
    })),
  });
}

