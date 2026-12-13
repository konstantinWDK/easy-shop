import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { importCrmFromJson } from "./crm-importer";

const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^"|"$/g, "");
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const prisma = new PrismaClient();
const LANG_ES = 2;

function slugify(input: string, fallbackId: number): string {
  const clean = (input || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean ? `${clean}-${fallbackId}` : `item-${fallbackId}`;
}

function safeDate(val: unknown): Date {
  if (!val || String(val).startsWith("0000-00-00")) return new Date();
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? new Date() : d;
}

async function main() {
  console.log("🚀 Iniciando migración ultrarrápida PrestaShop 1.7 -> juguetesmax-v2 (PostgreSQL)...");

  const dumpJsonPath = path.resolve(__dirname, "prestashop-dump-data.json");
  if (!fs.existsSync(dumpJsonPath)) {
    throw new Error("No se encontró prestashop-dump-data.json");
  }

  const raw = JSON.parse(fs.readFileSync(dumpJsonPath, "utf-8")) as Record<string, any>;
  const seoMapPath = path.resolve(__dirname, "..", "src", "lib", "seo-redirects-map.json");
  const seoMap = fs.existsSync(seoMapPath)
    ? (JSON.parse(fs.readFileSync(seoMapPath, "utf-8")) as {
        productsById: Record<string, string>;
        categoriesById: Record<string, string>;
      })
    : { productsById: {}, categoriesById: {} };
  const resolvedCatUrls: Record<string, string> = raw._resolved_category_urls || {};
  const resolvedImgUrls: Record<string, string> = raw._resolved_image_urls || {};

  // Limpiar tablas previas en orden inverso para importación limpia e idempotente
  await prisma.customerMessage.deleteMany();
  await prisma.customerThread.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.orderState.deleteMany();
  await prisma.address.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.productVariantAttribute.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.productFeature.deleteMany();
  await prisma.productCategory.deleteMany();
  await prisma.product.deleteMany();
  await prisma.featureValue.deleteMany();
  await prisma.feature.deleteMany();
  await prisma.attributeValue.deleteMany();
  await prisma.attributeGroup.deleteMany();
  await prisma.category.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.employee.deleteMany();

  // 1. Marcas
  console.log("📦 [1/10] Migrando Marcas...");
  await prisma.brand.createMany({
    data: (raw.mlic_manufacturer || []).map((m: any) => ({
      id: Number(m.id_manufacturer),
      legacyId: Number(m.id_manufacturer),
      name: String(m.name || `Marca ${m.id_manufacturer}`),
      slug: slugify(String(m.name || ""), Number(m.id_manufacturer)),
      active: Boolean(m.active),
    })),
    skipDuplicates: true,
  });
  const validBrands = new Set<number>(
    (raw.mlic_manufacturer || []).map((m: any) => Number(m.id_manufacturer))
  );

  // 2. Categorías
  console.log("📂 [2/10] Migrando 101 Categorías y su jerarquía...");
  const catLangMap = new Map<number, any>();
  for (const cl of raw.mlic_category_lang || []) {
    if (Number(cl.id_lang) === LANG_ES && Number(cl.id_shop || 1) === 1) {
      catLangMap.set(Number(cl.id_category), cl);
    }
  }
  const validCategories = new Set<number>();
  await prisma.category.createMany({
    data: (raw.mlic_category || []).map((c: any) => {
      const id = Number(c.id_category);
      validCategories.add(id);
      const cl = catLangMap.get(id) || {};
      const name = String(cl.name || `Categoría ${id}`);
      return {
        id,
        legacyId: id,
        name,
        slug: seoMap.categoriesById[String(id)] || slugify(String(cl.link_rewrite || name), id),
        description: cl.description ? String(cl.description) : null,
        metaTitle: cl.meta_title ? String(cl.meta_title) : null,
        metaDescription: cl.meta_description ? String(cl.meta_description) : null,
        levelDepth: Number(c.level_depth || 0),
        position: Number(c.position || 0),
        active: Boolean(c.active),
        isRoot: Boolean(c.is_root_category),
        imageUrl: resolvedCatUrls[String(id)] || null,
      };
    }),
    skipDuplicates: true,
  });

  for (const c of raw.mlic_category || []) {
    const id = Number(c.id_category);
    const parentId = Number(c.id_parent);
    if (parentId && parentId !== id && validCategories.has(parentId)) {
      await prisma.category.update({
        where: { id },
        data: { parentId },
      });
    }
  }

  // 3. Atributos
  console.log("🎨 [3/10] Migrando 21 Grupos y 1.536 Valores de Atributos...");
  const agLangMap = new Map<number, any>();
  for (const agl of raw.mlic_attribute_group_lang || []) {
    if (Number(agl.id_lang) === LANG_ES) {
      agLangMap.set(Number(agl.id_attribute_group), agl);
    }
  }
  const validAttrGroups = new Set<number>();
  await prisma.attributeGroup.createMany({
    data: (raw.mlic_attribute_group || []).map((ag: any) => {
      const id = Number(ag.id_attribute_group);
      validAttrGroups.add(id);
      const agl = agLangMap.get(id) || {};
      return {
        id,
        legacyId: id,
        name: String(agl.name || `Grupo ${id}`),
        publicName: String(agl.public_name || agl.name || `Grupo ${id}`),
        position: Number(ag.position || 0),
      };
    }),
    skipDuplicates: true,
  });

  const attrLangMap = new Map<number, string>();
  for (const al of raw.mlic_attribute_lang || []) {
    if (Number(al.id_lang) === LANG_ES) {
      attrLangMap.set(Number(al.id_attribute), String(al.name || ""));
    }
  }
  const validAttrValues = new Set<number>();
  await prisma.attributeValue.createMany({
    data: (raw.mlic_attribute || [])
      .filter((a: any) => validAttrGroups.has(Number(a.id_attribute_group)))
      .map((a: any) => {
        const id = Number(a.id_attribute);
        validAttrValues.add(id);
        return {
          id,
          legacyId: id,
          groupId: Number(a.id_attribute_group),
          name: attrLangMap.get(id) || `Atributo ${id}`,
          color: a.color ? String(a.color) : null,
          position: Number(a.position || 0),
        };
      }),
    skipDuplicates: true,
  });

  // 4. Características (Features)
  console.log("🧩 [4/10] Migrando 26 Características técnicas...");
  const featLangMap = new Map<number, string>();
  for (const fl of raw.mlic_feature_lang || []) {
    if (Number(fl.id_lang) === LANG_ES) {
      featLangMap.set(Number(fl.id_feature), String(fl.name || ""));
    }
  }
  const validFeatures = new Set<number>();
  await prisma.feature.createMany({
    data: (raw.mlic_feature || []).map((f: any) => {
      const id = Number(f.id_feature);
      validFeatures.add(id);
      return {
        id,
        legacyId: id,
        name: featLangMap.get(id) || `Característica ${id}`,
        position: Number(f.position || 0),
      };
    }),
    skipDuplicates: true,
  });

  const fvLangMap = new Map<number, string>();
  for (const fvl of raw.mlic_feature_value_lang || []) {
    if (Number(fvl.id_lang) === LANG_ES) {
      fvLangMap.set(Number(fvl.id_feature_value), String(fvl.value || "-"));
    }
  }
  const validFeatureValues = new Set<number>();
  await prisma.featureValue.createMany({
    data: (raw.mlic_feature_value || [])
      .filter((fv: any) => validFeatures.has(Number(fv.id_feature)))
      .map((fv: any) => {
        const id = Number(fv.id_feature_value);
        validFeatureValues.add(id);
        return {
          id,
          legacyId: id,
          featureId: Number(fv.id_feature),
          value: fvLangMap.get(id) || "-",
        };
      }),
    skipDuplicates: true,
  });

  // 5. Productos (1.144 productos)
  console.log("🧸 [5/10] Migrando 1.144 Productos y su stock...");
  const prodLangMap = new Map<number, any>();
  for (const pl of raw.mlic_product_lang || []) {
    if (Number(pl.id_lang) === LANG_ES && Number(pl.id_shop || 1) === 1) {
      prodLangMap.set(Number(pl.id_product), pl);
    }
  }
  const prodStockMap = new Map<string, number>();
  for (const sa of raw.mlic_stock_available || []) {
    if (Number(sa.id_shop || 1) === 1) {
      prodStockMap.set(`${sa.id_product}:${sa.id_product_attribute}`, Number(sa.quantity || 0));
    }
  }

  const validProducts = new Set<number>();
  await prisma.product.createMany({
    data: (raw.mlic_product || []).map((p: any) => {
      const id = Number(p.id_product);
      validProducts.add(id);
      const pl = prodLangMap.get(id) || {};
      const name = String(pl.name || `Producto #${id}`);
      const stock = prodStockMap.get(`${id}:0`) ?? Number(p.quantity || 0);
      const brandId = validBrands.has(Number(p.id_manufacturer))
        ? Number(p.id_manufacturer)
        : null;
      const defaultCategoryId = validCategories.has(Number(p.id_category_default))
        ? Number(p.id_category_default)
        : null;

      return {
        id,
        legacyId: id,
        sku: p.reference ? String(p.reference) : null,
        supplierReference: p.supplier_reference ? String(p.supplier_reference) : null,
        ean13: p.ean13 ? String(p.ean13) : null,
        isbn: p.isbn ? String(p.isbn) : null,
        upc: p.upc ? String(p.upc) : null,
        name,
        slug: seoMap.productsById[String(id)] || slugify(String(pl.link_rewrite || name), id),
        shortDescription: pl.description_short ? String(pl.description_short) : null,
        description: pl.description ? String(pl.description) : null,
        metaTitle: pl.meta_title ? String(pl.meta_title) : null,
        metaDescription: pl.meta_description ? String(pl.meta_description) : null,
        price: Number(p.price || 0),
        wholesalePrice: Number(p.wholesale_price || 0),
        stock,
        minimalQuantity: Number(p.minimal_quantity || 1),
        weight: Number(p.weight || 0),
        width: Number(p.width || 0),
        height: Number(p.height || 0),
        depth: Number(p.depth || 0),
        condition: String(p.condition || "new"),
        active: Boolean(p.active),
        availableForOrder: Boolean(p.available_for_order),
        onSale: Boolean(p.on_sale),
        brandId,
        defaultCategoryId,
        createdAt: safeDate(p.date_add),
      };
    }),
    skipDuplicates: true,
  });

  // 6. Relaciones Producto-Categoría, Producto-Característica y Combinaciones
  console.log("🔗 [6/10] Migrando relaciones de Categorías, Características y 1.939 Combinaciones...");
  await prisma.productCategory.createMany({
    data: (raw.mlic_category_product || [])
      .filter(
        (cp: any) =>
          validProducts.has(Number(cp.id_product)) &&
          validCategories.has(Number(cp.id_category))
      )
      .map((cp: any) => ({
        productId: Number(cp.id_product),
        categoryId: Number(cp.id_category),
        position: Number(cp.position || 0),
      })),
    skipDuplicates: true,
  });

  await prisma.productFeature.createMany({
    data: (raw.mlic_feature_product || [])
      .filter(
        (fp: any) =>
          validProducts.has(Number(fp.id_product)) &&
          validFeatures.has(Number(fp.id_feature)) &&
          validFeatureValues.has(Number(fp.id_feature_value))
      )
      .map((fp: any) => ({
        productId: Number(fp.id_product),
        featureId: Number(fp.id_feature),
        featureValueId: Number(fp.id_feature_value),
      })),
    skipDuplicates: true,
  });

  const validVariants = new Set<number>();
  await prisma.productVariant.createMany({
    data: (raw.mlic_product_attribute || [])
      .filter((pa: any) => validProducts.has(Number(pa.id_product)))
      .map((pa: any) => {
        const id = Number(pa.id_product_attribute);
        const pid = Number(pa.id_product);
        validVariants.add(id);
        const stock = prodStockMap.get(`${pid}:${id}`) ?? Number(pa.quantity || 0);
        return {
          id,
          legacyId: id,
          productId: pid,
          sku: pa.reference ? String(pa.reference) : null,
          ean13: pa.ean13 ? String(pa.ean13) : null,
          priceImpact: Number(pa.price || 0),
          weightImpact: Number(pa.weight || 0),
          wholesalePrice: Number(pa.wholesale_price || 0),
          stock,
          isDefault: Boolean(pa.default_on),
        };
      }),
    skipDuplicates: true,
  });

  await prisma.productVariantAttribute.createMany({
    data: (raw.mlic_product_attribute_combination || [])
      .filter(
        (pac: any) =>
          validVariants.has(Number(pac.id_product_attribute)) &&
          validAttrValues.has(Number(pac.id_attribute))
      )
      .map((pac: any) => ({
        variantId: Number(pac.id_product_attribute),
        attributeValueId: Number(pac.id_attribute),
      })),
    skipDuplicates: true,
  });

  // 7. Imágenes de Productos (3.768 fotos)
  console.log("🖼️  [7/10] Enlazando las 3.768 Fotos de Productos...");
  const imgLegendMap = new Map<number, string>();
  for (const il of raw.mlic_image_lang || []) {
    if (Number(il.id_lang) === LANG_ES && il.legend) {
      imgLegendMap.set(Number(il.id_image), String(il.legend));
    }
  }
  await prisma.productImage.createMany({
    data: (raw.mlic_image || [])
      .filter((img: any) => validProducts.has(Number(img.id_product)))
      .map((img: any) => {
        const id = Number(img.id_image);
        const digits = String(id).split("").join("/");
        return {
          id,
          legacyId: id,
          productId: Number(img.id_product),
          url: resolvedImgUrls[String(id)] || "/legacy-media/products/placeholder.svg",
          legacyPath: `img/p/${digits}/${id}.jpg`,
          legend: imgLegendMap.get(id) || null,
          position: Number(img.position || 0),
          isCover: Boolean(img.cover),
        };
      }),
    skipDuplicates: true,
  });

  // 8. Clientes y Direcciones
  console.log("👥 [8/10] Migrando 2.025 Clientes y 4.036 Direcciones...");
  const seenEmails = new Set<string>();
  const validCustomers = new Set<number>();
  await prisma.customer.createMany({
    data: (raw.mlic_customer || []).map((c: any) => {
      const id = Number(c.id_customer);
      validCustomers.add(id);
      const baseEmail = String(c.email || `cliente-${id}@juguetesmax.local`)
        .trim()
        .toLowerCase();
      const email = seenEmails.has(baseEmail) ? `${id}.${baseEmail}` : baseEmail;
      seenEmails.add(email);

      let birthday: Date | null = null;
      if (c.birthday && !String(c.birthday).startsWith("0000-00-00")) {
        const d = new Date(String(c.birthday));
        if (!isNaN(d.getTime())) birthday = d;
      }

      return {
        id,
        legacyId: id,
        firstName: String(c.firstname || ""),
        lastName: String(c.lastname || ""),
        email,
        legacyPasswd: c.passwd ? String(c.passwd) : null,
        company: c.company ? String(c.company) : null,
        birthday,
        newsletter: Boolean(c.newsletter),
        optin: Boolean(c.optin),
        note: c.note ? String(c.note) : null,
        active: Boolean(c.active),
        isGuest: Boolean(c.is_guest),
        deleted: Boolean(c.deleted),
        createdAt: safeDate(c.date_add),
      };
    }),
    skipDuplicates: true,
  });

  const stateNameMap = new Map<number, string>();
  for (const s of raw.mlic_state || []) {
    stateNameMap.set(Number(s.id_state), String(s.name || ""));
  }
  const countryNameMap = new Map<number, string>();
  for (const cl of raw.mlic_country_lang || []) {
    if (Number(cl.id_lang) === LANG_ES) {
      countryNameMap.set(Number(cl.id_country), String(cl.name || "España"));
    }
  }

  const validAddresses = new Set<number>();
  await prisma.address.createMany({
    data: (raw.mlic_address || []).map((a: any) => {
      const id = Number(a.id_address);
      validAddresses.add(id);
      const cid = Number(a.id_customer);
      return {
        id,
        legacyId: id,
        customerId: validCustomers.has(cid) ? cid : null,
        alias: String(a.alias || "Dirección"),
        company: a.company ? String(a.company) : null,
        vatNumber: a.vat_number ? String(a.vat_number) : null,
        dni: a.dni ? String(a.dni) : null,
        firstName: String(a.firstname || ""),
        lastName: String(a.lastname || ""),
        address1: String(a.address1 || ""),
        address2: a.address2 ? String(a.address2) : null,
        postcode: a.postcode ? String(a.postcode) : null,
        city: String(a.city || ""),
        stateName: a.id_state ? stateNameMap.get(Number(a.id_state)) || null : null,
        countryName: a.id_country
          ? countryNameMap.get(Number(a.id_country)) || "España"
          : "España",
        phone: a.phone ? String(a.phone) : null,
        phoneMobile: a.phone_mobile ? String(a.phone_mobile) : null,
        other: a.other ? String(a.other) : null,
        active: Boolean(a.active),
        deleted: Boolean(a.deleted),
        createdAt: safeDate(a.date_add),
      };
    }),
    skipDuplicates: true,
  });

  // 9. Estados de Pedido, Pedidos, Detalles y Facturas
  console.log("🧾 [9/10] Migrando 1.283 Pedidos, 1.690 Líneas y 1.277 Facturas...");
  const osLangMap = new Map<number, any>();
  for (const osl of raw.mlic_order_state_lang || []) {
    if (Number(osl.id_lang) === LANG_ES) {
      osLangMap.set(Number(osl.id_order_state), osl);
    }
  }
  const validStates = new Set<number>();
  await prisma.orderState.createMany({
    data: (raw.mlic_order_state || []).map((os: any) => {
      const id = Number(os.id_order_state);
      validStates.add(id);
      const osl = osLangMap.get(id) || {};
      return {
        id,
        legacyId: id,
        name: String(osl.name || `Estado #${id}`),
        color: os.color ? String(os.color) : "#3b82f6",
        template: osl.template ? String(osl.template) : null,
      };
    }),
    skipDuplicates: true,
  });

  const validOrders = new Set<number>();
  await prisma.order.createMany({
    data: (raw.mlic_orders || []).map((o: any) => {
      const id = Number(o.id_order);
      validOrders.add(id);
      const cid = Number(o.id_customer);
      const delivId = Number(o.id_address_delivery);
      const invId = Number(o.id_address_invoice);
      const stId = Number(o.current_state);

      return {
        id,
        legacyId: id,
        reference: String(o.reference || `ORD-${id}`),
        customerId: validCustomers.has(cid) ? cid : null,
        deliveryAddressId: validAddresses.has(delivId) ? delivId : null,
        invoiceAddressId: validAddresses.has(invId) ? invId : null,
        stateId: validStates.has(stId) ? stId : null,
        paymentMethod: String(o.payment || "Pago online"),
        paymentModule: o.module ? String(o.module) : null,
        shippingNumber: o.shipping_number ? String(o.shipping_number) : null,
        totalDiscountsTaxExcl: Number(o.total_discounts_tax_excl || 0),
        totalDiscountsTaxIncl: Number(o.total_discounts_tax_incl || 0),
        totalPaidTaxExcl: Number(o.total_paid_tax_excl || 0),
        totalPaidTaxIncl: Number(o.total_paid_tax_incl || 0),
        totalPaidReal: Number(o.total_paid_real || 0),
        totalProducts: Number(o.total_products || 0),
        totalProductsWt: Number(o.total_products_wt || 0),
        totalShippingTaxExcl: Number(o.total_shipping_tax_excl || 0),
        totalShippingTaxIncl: Number(o.total_shipping_tax_incl || 0),
        carrierTaxRate: Number(o.carrier_tax_rate || 0),
        invoiceNumber: Number(o.invoice_number || 0),
        deliveryNumber: Number(o.delivery_number || 0),
        valid: Boolean(o.valid),
        createdAt: safeDate(o.date_add),
      };
    }),
    skipDuplicates: true,
  });

  await prisma.orderItem.createMany({
    data: (raw.mlic_order_detail || [])
      .filter((od: any) => validOrders.has(Number(od.id_order)))
      .map((od: any) => {
        const id = Number(od.id_order_detail);
        const pid = Number(od.product_id);
        const vid = Number(od.product_attribute_id);
        return {
          id,
          legacyId: id,
          orderId: Number(od.id_order),
          productId: validProducts.has(pid) ? pid : null,
          variantId: validVariants.has(vid) ? vid : null,
          productName: String(od.product_name || "Producto"),
          productReference: od.product_reference ? String(od.product_reference) : null,
          productEan13: od.product_ean13 ? String(od.product_ean13) : null,
          quantity: Number(od.product_quantity || 1),
          unitPriceTaxExcl: Number(od.unit_price_tax_excl || 0),
          unitPriceTaxIncl: Number(od.unit_price_tax_incl || 0),
          totalPriceTaxExcl: Number(od.total_price_tax_excl || 0),
          totalPriceTaxIncl: Number(od.total_price_tax_incl || 0),
          taxRate: Number(od.tax_rate || 21),
        };
      }),
    skipDuplicates: true,
  });

  await prisma.invoice.createMany({
    data: (raw.mlic_order_invoice || [])
      .filter((inv: any) => validOrders.has(Number(inv.id_order)))
      .map((inv: any) => {
        const id = Number(inv.id_order_invoice);
        return {
          id,
          legacyId: id,
          orderId: Number(inv.id_order),
          number: Number(inv.number || id),
          deliveryNumber: Number(inv.delivery_number || 0),
          totalDiscountTaxExcl: Number(inv.total_discount_tax_excl || 0),
          totalDiscountTaxIncl: Number(inv.total_discount_tax_incl || 0),
          totalPaidTaxExcl: Number(inv.total_paid_tax_excl || 0),
          totalPaidTaxIncl: Number(inv.total_paid_tax_incl || 0),
          totalProducts: Number(inv.total_products || 0),
          totalProductsWt: Number(inv.total_products_wt || 0),
          totalShippingTaxExcl: Number(inv.total_shipping_tax_excl || 0),
          totalShippingTaxIncl: Number(inv.total_shipping_tax_incl || 0),
          shopAddress: inv.shop_address ? String(inv.shop_address) : null,
          note: inv.note ? String(inv.note) : null,
          issuedAt: safeDate(inv.date_add),
        };
      }),
    skipDuplicates: true,
  });

  // 10. Trabajadores
  console.log("👔 [10/10] Migrando Trabajadores / Empleados...");
  await prisma.employee.createMany({
    data: (raw.mlic_employee || []).map((emp: any) => {
      const id = Number(emp.id_employee);
      return {
        id,
        legacyId: id,
        firstName: String(emp.firstname || ""),
        lastName: String(emp.lastname || ""),
        email: String(emp.email || `staff-${id}@juguetesmax.com`).toLowerCase(),
        legacyPasswd: emp.passwd ? String(emp.passwd) : null,
        role: Number(emp.id_profile) === 1 ? "ADMIN" : "STAFF",
        active: Boolean(emp.active),
      };
    }),
    skipDuplicates: true,
  });

  // 11. Conversaciones de clientes (CRM) desde el volcado SQL de PrestaShop
  console.log("💬 [11/11] Importando Conversaciones y Mensajes de Clientes (CRM)...");
  const crmResult = await importCrmFromJson(
    prisma,
    path.resolve(__dirname, "crm-dump-data.json")
  );

  // 12. Sincronizar secuencias de PostgreSQL: la migración inserta IDs explícitos
  // y sin este paso el próximo INSERT nuevo (pedido, factura, mensaje...) chocaría.
  const autoIdTables = [
    "Brand", "Category", "Product", "ProductImage", "AttributeGroup", "AttributeValue",
    "ProductVariant", "Feature", "FeatureValue", "Customer", "Address", "OrderState",
    "Order", "OrderItem", "Invoice", "Employee", "CustomerThread", "CustomerMessage",
  ];
  for (const table of autoIdTables) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`
    );
  }
  console.log("🔧 Secuencias de PostgreSQL sincronizadas con los IDs migrados.");

  const [pCount, cCount, imgCount, custCount, ordCount, invCount] = await Promise.all([
    prisma.product.count(),
    prisma.category.count(),
    prisma.productImage.count(),
    prisma.customer.count(),
    prisma.order.count(),
    prisma.invoice.count(),
  ]);

  console.log("=================================================================");
  console.log("✅ ¡MIGRACIÓN COMPLETADA AL 100% EN POSTGRESQL (juguetesmax-v2)!");
  console.log(`   - Productos migrados:  ${pCount}`);
  console.log(`   - Categorías migradas: ${cCount}`);
  console.log(`   - Fotos enlazadas:     ${imgCount}`);
  console.log(`   - Clientes migrados:   ${custCount}`);
  console.log(`   - Pedidos migrados:    ${ordCount}`);
  console.log(`   - Facturas migradas:   ${invCount}`);
  console.log(`   - Conversaciones CRM:  ${crmResult.threads} (${crmResult.messages} mensajes)`);
  console.log("=================================================================");
}

main()
  .catch((err) => {
    console.error("❌ Error en la migración:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
