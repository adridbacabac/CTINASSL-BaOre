import { z } from "zod";
import { MAX_EXPIRY_YEAR, MIN_EXPIRY_YEAR } from "../models/constants.js";

const EXPIRY_DATE_MESSAGE = `Expiry date must be a valid calendar date from ${MIN_EXPIRY_YEAR} to ${MAX_EXPIRY_YEAR} in YYYY-MM-DD format.`;

export const expiryDateSchema = z.string({ error: EXPIRY_DATE_MESSAGE })
  .regex(/^\d{4}-\d{2}-\d{2}$/, EXPIRY_DATE_MESSAGE)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    const year = Number(value.slice(0, 4));
    return year >= MIN_EXPIRY_YEAR
      && year <= MAX_EXPIRY_YEAR
      && !Number.isNaN(date.getTime())
      && date.toISOString().slice(0, 10) === value;
  }, EXPIRY_DATE_MESSAGE);
