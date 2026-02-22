import type { FeatureCache } from '../types/domain';

const DEFAULT_MAX_ENTRIES = 10_000;

class LayerCacheManager {
  private cache = new Map<string, FeatureCache>();
  private readonly maxEntries: number;
  private epochCounter = 0;

  constructor(maxEntries: number = DEFAULT_MAX_ENTRIES) {
    this.maxEntries = maxEntries;
  }

  get size(): number {
    return this.cache.size;
  }

  nextEpoch(): number {
    this.epochCounter += 1;
    return this.epochCounter;
  }

  getCurrentEpoch(): number {
    return this.epochCounter;
  }

  get(signature: string): FeatureCache | undefined {
    const entry = this.cache.get(signature);
    if (!entry) return undefined;
    // refresh LRU order
    this.cache.delete(signature);
    this.cache.set(signature, entry);
    return entry;
  }

  set(signature: string, entry: FeatureCache): void {
    if (this.cache.has(signature)) {
      this.cache.delete(signature);
    }
    this.cache.set(signature, entry);
    this.enforceLimit();
  }

  delete(signature: string): void {
    this.cache.delete(signature);
  }

  entries(): IterableIterator<[string, FeatureCache]> {
    return this.cache.entries();
  }

  values(): IterableIterator<FeatureCache> {
    return this.cache.values();
  }

  keys(): IterableIterator<string> {
    return this.cache.keys();
  }

  private enforceLimit() {
    if (this.cache.size <= this.maxEntries) return;
    const oldest = this.cache.keys().next().value;
    if (oldest) {
      this.cache.delete(oldest);
    }
  }
}

const layerCaches = new Map<string, LayerCacheManager>();

export function getLayerCache(layerId: string, maxEntries?: number): LayerCacheManager {
  let cache = layerCaches.get(layerId);
  if (!cache) {
    cache = new LayerCacheManager(maxEntries);
    layerCaches.set(layerId, cache);
  }
  return cache;
}

export function clearAllLayerCaches() {
  layerCaches.clear();
}

export type { LayerCacheManager };
