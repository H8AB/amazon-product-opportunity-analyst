import { z } from "zod";
import { COLLECTIONS } from "./research.mjs";
const id = z.string().uuid();
export const recordsSchema = z
  .object({
    id,
    collection: z.enum(Object.keys(COLLECTIONS)).default("products"),
    offset: z.number().int().min(0).default(0),
    limit: z.number().int().min(1).max(100).default(25),
    fields: z
      .array(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]*$/))
      .min(1)
      .max(50)
      .optional(),
  })
  .strict();
export const summarySchema = z
  .object({
    ids: z.array(id).min(1).max(20),
    deduplicate: z.boolean().default(true),
  })
  .strict();
