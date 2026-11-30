import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 25;

export const paginationQueryShape = {
  page: z.string()
    .regex(/^[1-9]\d*$/, "Page must be a positive whole number.")
    .transform(Number)
    .pipe(z.number().int().max(1_000_000))
    .optional()
    .default(1),
  pageSize: z.enum(["25", "50", "100"])
    .transform(Number)
    .optional()
    .default(DEFAULT_PAGE_SIZE),
};

export function paginationFor(page, pageSize, totalItems) {
  const totalPages = Math.ceil(totalItems / pageSize);
  return {
    page: Math.min(page, Math.max(totalPages, 1)),
    pageSize,
    totalItems,
    totalPages,
  };
}
