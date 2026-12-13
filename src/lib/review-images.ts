import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/** Fotos de opiniones: se guardan en uploads/reviews y se sirven en /api/uploads/reviews/… */
const MAGIC: { ext: string; test: (b: Buffer) => boolean }[] = [
  { ext: ".webp", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { ext: ".jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: ".png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
];
export const REVIEW_IMAGE_MAX = 6 * 1024 * 1024;
const dir = () => path.resolve(process.cwd(), "uploads", "reviews");

export async function saveReviewImage(productId: number, buf: Buffer): Promise<string | null> {
  const kind = MAGIC.find((m) => m.test(buf));
  if (!kind || buf.length > REVIEW_IMAGE_MAX) return null;
  await fs.mkdir(dir(), { recursive: true });
  const name = `r${productId}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${kind.ext}`;
  await fs.writeFile(path.join(dir(), name), buf);
  return `/api/uploads/reviews/${name}`;
}

export async function deleteReviewImage(url: string) {
  const m = String(url).match(/^\/api\/uploads\/reviews\/(r\d+-[a-z0-9-]+\.(?:webp|jpg|png))$/);
  if (m) await fs.rm(path.join(dir(), m[1]), { force: true }).catch(() => {});
}

export const reviewImages = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
