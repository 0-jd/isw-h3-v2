import { getLogger } from '../../logger';

/**
 * Lightweight in-memory order book cache for a single asset.
 * Maintains price levels on a fixed grid (0.0001) using dense Float64Arrays
 * for fast sweeps while staying GC-friendly.
 */
export class BookCache {
  static readonly PRICE_SCALE = 10_000; // 0.0001 granularity
  static readonly MAX_INDEX = 10_000; // covers prices 0.0000 -> 1.0000

  private readonly asks: Float64Array;
  private readonly bids: Float64Array;
  private bestAskIdx = -1;
  private bestBidIdx = -1;
  public ready = false;

  constructor(public readonly assetId: string) {
    this.asks = new Float64Array(BookCache.MAX_INDEX + 1);
    this.bids = new Float64Array(BookCache.MAX_INDEX + 1);
  }

  private p2i(price: string | number): number {
    const idx = Math.round(Number(price) * BookCache.PRICE_SCALE);
    return idx >= 0 && idx <= BookCache.MAX_INDEX ? idx : -1;
  }

  private i2p(idx: number): number {
    return idx / BookCache.PRICE_SCALE;
  }

  private findBestAsk(): number {
    for (let i = 0; i <= BookCache.MAX_INDEX; i += 1) {
      if (this.asks[i] > 1e-9) return i;
    }
    return -1;
  }

  private findBestBid(): number {
    for (let i = BookCache.MAX_INDEX; i >= 0; i -= 1) {
      if (this.bids[i] > 1e-9) return i;
    }
    return -1;
  }

  /** Apply full snapshot message. */
  applyBookSnapshot(msg: { asks: Array<{ price: string | number; size: string | number }>; bids: Array<{ price: string | number; size: string | number }> }) {
    this.asks.fill(0);
    this.bids.fill(0);

    for (const lvl of msg.asks ?? []) {
      const idx = this.p2i(lvl.price);
      if (idx >= 0) this.asks[idx] = Number(lvl.size);
    }

    for (const lvl of msg.bids ?? []) {
      const idx = this.p2i(lvl.price);
      if (idx >= 0) this.bids[idx] = Number(lvl.size);
    }

    this.bestAskIdx = this.findBestAsk();
    this.bestBidIdx = this.findBestBid();
    this.ready = this.bestAskIdx >= 0 || this.bestBidIdx >= 0;
  }

  /** Apply incremental price change message. */
  applyPriceChanges(msg: {
    price_changes: Array<{ asset_id: string; price: string | number; size: string | number; side: 'SELL' | 'BUY'; best_ask?: string | number | null; best_bid?: string | number | null }>;
  }) {
    for (const ch of msg.price_changes ?? []) {
      if (ch.asset_id !== this.assetId) continue;
      const idx = this.p2i(ch.price);
      if (idx < 0) continue;

      const newSize = Number(ch.size) || 0;

      if (ch.side === 'SELL') this.asks[idx] = newSize;
      else if (ch.side === 'BUY') this.bids[idx] = newSize;

      if (ch.best_ask !== undefined && ch.best_ask !== null) this.bestAskIdx = this.p2i(ch.best_ask);
      if (ch.best_bid !== undefined && ch.best_bid !== null) this.bestBidIdx = this.p2i(ch.best_bid);
    }

    // Repair if pointers landed on empty levels
    if (this.bestAskIdx >= 0 && this.asks[this.bestAskIdx] <= 1e-9) {
      this.bestAskIdx = this.findBestAsk();
    }
    if (this.bestBidIdx >= 0 && this.bids[this.bestBidIdx] <= 1e-9) {
      this.bestBidIdx = this.findBestBid();
    }
  }

  bestAskPrice(): number | null {
    return this.bestAskIdx >= 0 ? this.i2p(this.bestAskIdx) : null;
  }

  buildSweepOrders(maxPrice: number, budget: number): Array<{ price: number; size: number }> {
    if (!this.ready) return [];

    const maxIdx = Math.min(BookCache.MAX_INDEX, Math.floor(maxPrice * BookCache.PRICE_SCALE));
    if (this.bestAskIdx < 0 || this.bestAskIdx > maxIdx) return [];

    let remaining = budget;
    const orders: Array<{ price: number; size: number }> = [];

    for (let i = this.bestAskIdx; i <= maxIdx && remaining > 0; i += 1) {
      const avail = this.asks[i];
      if (avail <= 1e-9) continue;

      const price = this.i2p(i);
      const affordable = remaining / price;
      const take = Math.min(avail, affordable);
      const size = Math.floor(take * 10_000) / 10_000; // round down to 4dp

      if (size <= 0) continue;

      orders.push({ price, size });
      remaining -= price * size;
    }

    return orders;
  }
}

/** Utility cache manager for per-asset book caches. */
export class BookCacheRegistry {
  private readonly caches = new Map<string, BookCache>();
  private readonly log = getLogger('book-cache-reg');

  get(assetId: string): BookCache {
    let cache = this.caches.get(assetId);
    if (!cache) {
      cache = new BookCache(assetId);
      this.caches.set(assetId, cache);
      this.log.debug('Created book cache', 'book-cache-new', { assetId } as any);
    }
    return cache;
  }
}

export const globalBookCacheRegistry = new BookCacheRegistry();
