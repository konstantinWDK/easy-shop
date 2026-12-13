import fs from "fs";
import type { PrismaClient } from "@prisma/client";

interface CrmThread {
  id_customer_thread: number;
  id_customer: number | null;
  id_order: number | null;
  id_product: number | null;
  id_contact: number | null;
  status: string | null;
  email: string | null;
  token: string | null;
  date_add: string | null;
}

interface CrmMessage {
  id_customer_message: number;
  id_customer_thread: number | null;
  id_employee: number | null;
  message: string | null;
  file_name: string | null;
  ip_address: string | null;
  user_agent: string | null;
  date_add: string | null;
  private: number | null;
  read: number | null;
}

interface CrmDump {
  threads: CrmThread[];
  messages: CrmMessage[];
}

function safeDate(val: string | null | undefined): Date {
  if (!val || val.startsWith("0000-00-00")) return new Date();
  const d = new Date(val.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? new Date() : d;
}

function normStatus(status: string | null): string {
  const s = (status || "open").toLowerCase();
  return ["open", "closed", "pending1", "pending2"].includes(s) ? s : "open";
}

export async function importCrmFromJson(prisma: PrismaClient, jsonPath: string): Promise<{
  threads: number;
  messages: number;
}> {
  if (!fs.existsSync(jsonPath)) {
    console.warn(`⚠️  No se encontró ${jsonPath}; se omite la importación de CRM.`);
    return { threads: 0, messages: 0 };
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf-8")) as CrmDump;

  const [customerRows, orders, products, employees] = await Promise.all([
    prisma.customer.findMany({ select: { id: true, email: true } }),
    prisma.order.findMany({ select: { id: true } }).then((r) => new Set(r.map((x) => x.id))),
    prisma.product.findMany({ select: { id: true } }).then((r) => new Set(r.map((x) => x.id))),
    prisma.employee.findMany({ select: { id: true } }).then((r) => new Set(r.map((x) => x.id))),
  ]);
  const customers = new Set(customerRows.map((x) => x.id));
  const customerByEmail = new Map(
    customerRows.map((x) => [x.email.trim().toLowerCase(), x.id] as const)
  );

  await prisma.customerMessage.deleteMany();
  await prisma.customerThread.deleteMany();

  const validThreads = new Set<number>();
  const threadRows = raw.threads
    .filter((t) => Number.isFinite(Number(t.id_customer_thread)))
    .map((t) => {
      const id = Number(t.id_customer_thread);
      validThreads.add(id);
      const customerId = Number(t.id_customer);
      const orderId = Number(t.id_order);
      const productId = Number(t.id_product);
      const email = String(t.email || "").trim().toLowerCase();
      // Si el hilo antiguo no traía id_customer válido, se vincula por email
      // para que el cliente conserve todo su historial de comunicación.
      const resolvedCustomerId = customers.has(customerId)
        ? customerId
        : customerByEmail.get(email) ?? null;
      return {
        id,
        legacyId: id,
        customerId: resolvedCustomerId,
        orderId: orders.has(orderId) ? orderId : null,
        productId: products.has(productId) ? productId : null,
        contactId: Number(t.id_contact || 0),
        email,
        status: normStatus(t.status),
        token: t.token ? String(t.token) : null,
        createdAt: safeDate(t.date_add),
        updatedAt: safeDate(t.date_add),
      };
    });

  for (let i = 0; i < threadRows.length; i += 500) {
    await prisma.customerThread.createMany({
      data: threadRows.slice(i, i + 500),
      skipDuplicates: true,
    });
  }

  const messageRows = raw.messages
    .filter(
      (m) =>
        Number.isFinite(Number(m.id_customer_message)) &&
        validThreads.has(Number(m.id_customer_thread))
    )
    .map((m) => {
      const id = Number(m.id_customer_message);
      const threadId = Number(m.id_customer_thread);
      const employeeId = Number(m.id_employee);
      const isStaff = Number.isFinite(employeeId) && employeeId > 0 && employees.has(employeeId);
      return {
        id,
        legacyId: id,
        threadId,
        employeeId: isStaff ? employeeId : null,
        authorType: isStaff ? "STAFF" : "CUSTOMER",
        body: String(m.message || ""),
        fileName: m.file_name ? String(m.file_name) : null,
        ipAddress: m.ip_address ? String(m.ip_address) : null,
        userAgent: m.user_agent ? String(m.user_agent) : null,
        isPrivate: Number(m.private || 0) === 1,
        isRead: Number(m.read || 0) === 1,
        createdAt: safeDate(m.date_add),
        updatedAt: safeDate(m.date_add),
      };
    });

  for (let i = 0; i < messageRows.length; i += 500) {
    await prisma.customerMessage.createMany({
      data: messageRows.slice(i, i + 500),
      skipDuplicates: true,
    });
  }

  return { threads: threadRows.length, messages: messageRows.length };
}
