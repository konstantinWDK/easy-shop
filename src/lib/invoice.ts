import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Ejecuta una operación que necesita un número de factura secuencial y único.
 * Usa una transacción SERIALIZABLE y reintenta ante conflictos de escritura,
 * evitando facturas duplicadas o saltos por condiciones de carrera.
 */
export async function withInvoiceNumber<T>(
  prisma: PrismaClient,
  fn: (tx: Prisma.TransactionClient, invoiceNumber: number) => Promise<T>
): Promise<T> {
  const MAX_ATTEMPTS = 5;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const last = await tx.invoice.findFirst({
            orderBy: { number: "desc" },
            select: { number: true },
          });
          const next = Math.max(last?.number ?? 0, 1000) + 1;
          return fn(tx, next);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
    } catch (err) {
      const retryable =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === "P2034" || err.code === "P2002");
      if (retryable && attempt < MAX_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, 25 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw new Error("No se pudo reservar el número de factura");
}
