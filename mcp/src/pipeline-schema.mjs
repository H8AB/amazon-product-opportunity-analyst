import { z } from "zod";
const market = z.enum(["US", "CA", "UK", "DE", "FR", "IT", "ES", "JP", "AU"]);
export const configureSchema = z
  .object({
    market,
    postalCode: z.string().min(1).max(20),
    city: z.string().min(1).max(100).optional(),
    currency: z.enum(["USD", "CAD", "AUD", "GBP", "EUR", "JPY"]).optional(),
    keyword: z.string().min(1).max(300).optional(),
  })
  .strict();
export const validateSchema = z
  .object({ market, keyword: z.string().min(1).max(300).optional() })
  .strict();
export const runSchema = z
  .object({
    topic: z.string().min(1).max(100),
    markets: z
      .array(
        z
          .object({
            market,
            keyword: z.string().min(1).max(300),
            keywords: z.array(z.string().min(1).max(300)).max(7).optional(),
            postalCode: z.string().min(1).max(20).optional(),
            city: z.string().min(1).max(100).optional(),
            currency: z
              .enum(["USD", "CAD", "AUD", "GBP", "EUR", "JPY"])
              .optional(),
            node: z.string().min(1).max(100).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(9),
    maxPages: z.number().int().min(1).max(20).default(3),
    detailLimit: z.number().int().min(0).max(100).default(10),
    detailMode: z.enum(['sampled','all']).default('sampled'),
    reportProfile: z.enum(['amazon-market-research']).optional(),
    reviewLimit: z.number().int().min(0).max(10).default(0),
    excludeProfit: z.boolean().default(false),
  })
  .strict();
export const runIdSchema = z.object({ id: z.string().uuid() }).strict();
