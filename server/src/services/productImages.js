import { mkdir, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { HttpError } from "../http/errors.js";

export const PRODUCT_IMAGE_DIRECTORY = fileURLToPath(new URL("../../uploads/products/", import.meta.url));
const PRODUCT_IMAGE_PATH = /^\/uploads\/products\/[a-f0-9-]+\.(?:jpg|png|webp)$/;

function imageExtension(buffer) {
  if (
    buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return "png";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (
    buffer.length >= 12
    && buffer.toString("ascii", 0, 4) === "RIFF"
    && buffer.toString("ascii", 8, 12) === "WEBP"
  ) return "webp";
  return null;
}

export async function storeProductImage(file) {
  const extension = imageExtension(file.buffer);
  const expectedMime = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension];
  if (!extension || file.mimetype !== expectedMime) {
    throw new HttpError(415, "Upload a valid JPEG, PNG, or WebP image.");
  }

  const filename = `${randomUUID()}.${extension}`;
  await mkdir(PRODUCT_IMAGE_DIRECTORY, { recursive: true });
  await writeFile(join(PRODUCT_IMAGE_DIRECTORY, filename), file.buffer, { flag: "wx" });
  return `/uploads/products/${filename}`;
}

export async function removeProductImage(imageUrl) {
  if (typeof imageUrl !== "string" || !PRODUCT_IMAGE_PATH.test(imageUrl)) return;
  const filename = imageUrl.slice("/uploads/products/".length);
  await unlink(join(PRODUCT_IMAGE_DIRECTORY, filename));
}
