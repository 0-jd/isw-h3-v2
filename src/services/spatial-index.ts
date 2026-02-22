import RBush from 'rbush';
import type { BBox, FeatureCache } from '../types/domain';

export type IndexedFeatureCache = BBox & { cache: FeatureCache };

/**
 * Build an RBush index from feature cache entries using their stored bounding boxes.
 */
export function buildFeatureIndex(entries: FeatureCache[]): RBush<IndexedFeatureCache> {
  const index = new RBush<IndexedFeatureCache>();

  const items: IndexedFeatureCache[] = entries
    .map((entry) => {
      const bbox = entry.feature?.bbox;
      if (!bbox) return null;
      return { ...bbox, cache: entry } as IndexedFeatureCache;
    })
    .filter((item): item is IndexedFeatureCache => Boolean(item));

  if (items.length > 0) {
    index.load(items);
  }

  return index;
}

/**
 * Query the RBush index for cache entries whose bounding boxes intersect the provided bbox.
 */
export function searchFeatureIndex(index: RBush<IndexedFeatureCache>, bbox: BBox): FeatureCache[] {
  if (!bbox) return [];
  return index.search(bbox).map((item: IndexedFeatureCache) => item.cache);
}
