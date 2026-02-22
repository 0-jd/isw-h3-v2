import { z } from 'zod';

export interface NormalizedMarket {
  id: string;
  question: string;
  conditionId: string;
  slug: string;
  outcomes: string[];
  outcomePrices: number[];
  clobTokenIds: string[];
  umaResolutionStatuses: string[];
  volume: number;
  liquidity?: number;
  active: boolean;
  closed: boolean;
  bestAsk?: number;
  bestBid?: number;
  lastTradePrice?: number;
  enableOrderBook: boolean;
  orderPriceMinTickSize?: number;
  orderMinSize?: number;
  createdAt: string;
  updatedAt: string;
}

export interface NormalizedEvent {
  id: string;
  ticker: string;
  slug: string;
  title: string;
  description?: string;
  resolutionSource?: string;
  startDate: string;
  creationDate: string;
  endDate: string;
  liquidity?: number;
  volume?: number;
  openInterest?: number;
  updatedAt: string;
  markets: NormalizedMarket[];
}

const numericValue = z.union([z.string(), z.number()]);

function toNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(num) ? num : fallback;
}

function toOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const num = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(num) ? num : undefined;
}

function jsonArrayString<T>(schema: z.ZodType<T>) {
  return z.preprocess((val) => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return parsed;
      } catch {
        return val;
      }
    }
    return val;
  }, z.array(schema).default([]));
}

const marketRawSchema = z
  .object({
    id: z.string(),
    question: z.string(),
    conditionId: z.string(),
    slug: z.string(),
    outcomes: jsonArrayString(z.string()),
    outcomePrices: jsonArrayString(z.union([numericValue, z.number()])),
    clobTokenIds: jsonArrayString(z.string()).optional(),
    umaResolutionStatuses: jsonArrayString(z.string()).optional(),
    volume: numericValue,
    liquidity: numericValue.optional(),
    active: z.boolean(),
    closed: z.boolean(),
    bestAsk: numericValue.optional(),
    bestBid: numericValue.optional(),
    lastTradePrice: numericValue.optional(),
    enableOrderBook: z.boolean().optional(),
    orderPriceMinTickSize: numericValue.optional(),
    orderMinSize: numericValue.optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .passthrough();

const eventRawSchema = z
  .object({
    id: z.string(),
    ticker: z.string(),
    slug: z.string(),
    title: z.string(),
    description: z.string().optional(),
    resolutionSource: z.string().optional(),
    startDate: z.string(),
    creationDate: z.string(),
    endDate: z.string(),
    liquidity: numericValue.optional(),
    volume: numericValue.optional(),
    openInterest: numericValue.optional(),
    updatedAt: z.string(),
    markets: z.array(marketRawSchema),
  })
  .passthrough();

function normalizeMarket(raw: z.infer<typeof marketRawSchema>): NormalizedMarket {
  return {
    id: raw.id,
    question: raw.question,
    conditionId: raw.conditionId,
    slug: raw.slug,
    outcomes: raw.outcomes,
    outcomePrices: (raw.outcomePrices as Array<string | number>).map((v) => toNumber(v, 0)),
    clobTokenIds: raw.clobTokenIds ?? [],
    umaResolutionStatuses: raw.umaResolutionStatuses ?? [],
    volume: toNumber(raw.volume, 0),
    liquidity: toOptionalNumber(raw.liquidity),
    active: raw.active,
    closed: raw.closed,
    bestAsk: toOptionalNumber(raw.bestAsk),
    bestBid: toOptionalNumber(raw.bestBid),
    lastTradePrice: toOptionalNumber(raw.lastTradePrice),
    enableOrderBook: Boolean(raw.enableOrderBook),
    orderPriceMinTickSize: toOptionalNumber(raw.orderPriceMinTickSize),
    orderMinSize: toOptionalNumber(raw.orderMinSize),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function normalizeMarketList(payload: unknown): NormalizedMarket[] {
  const parsed = z.array(marketRawSchema).parse(payload);
  return parsed.map(normalizeMarket);
}

export function normalizeEvent(payload: unknown): NormalizedEvent {
  const parsed = eventRawSchema.parse(payload);
  return {
    id: parsed.id,
    ticker: parsed.ticker,
    slug: parsed.slug,
    title: parsed.title,
    description: parsed.description,
    resolutionSource: parsed.resolutionSource,
    startDate: parsed.startDate,
    creationDate: parsed.creationDate,
    endDate: parsed.endDate,
    liquidity: toOptionalNumber(parsed.liquidity),
    volume: toOptionalNumber(parsed.volume),
    openInterest: toOptionalNumber(parsed.openInterest),
    updatedAt: parsed.updatedAt,
    markets: parsed.markets.map(normalizeMarket),
  };
}
