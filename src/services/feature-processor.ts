import { polygonToCells } from 'h3-js';
import { performance } from 'node:perf_hooks';
import { getLogger } from '../logger';
import { getAppConfig } from './state';
import type { FeatureCache } from '../types/domain';
import type { FeatureProcessorInput } from '../pipeline/types';
import { getLayerCache } from './feature-cache';
import {
  arcgisGeometryToGeoJSON,
  computeBBoxFromGeometry,
  makeSignature,
  toUint32Array,
} from './feature-utils';
import { evaluateTrigger } from './trigger-evaluator';

export async function processLayerFeatures(input: FeatureProcessorInput): Promise<void> {
  const { layer, response, primaryKey, editTimestamp, precomputed } = input;
  const log = getLogger('feature-processor', { layerId: layer.id });
  const cache = getLayerCache(layer.id);
  const epoch = cache.nextEpoch();
  const h3Resolution = getAppConfig().system.h3Resolution;

  let trigger = false;

  let inserted = 0;
  let duplicates = 0;
  let skipped = 0;
  let totalComputeMs = 0;

  for (const feature of response.features) {
    const signature = makeSignature(feature, primaryKey);
    if (!signature) {
      skipped += 1;
      continue;
    }

    const existing = cache.get(signature);
    if (existing) {
      existing.epoch = epoch;
      duplicates += 1;
      continue;
    }

    const { rings } = feature.geometry;
    const computeStarted = performance.now();
    const indices = polygonToCells(rings as any, h3Resolution, true);
    const computeTime = performance.now() - computeStarted;
    totalComputeMs += computeTime;

    const H3IndicesAOI = indices.filter((idx) => precomputed.H3GlobalHexAOI.has(idx));
    const H3IndicesBBOX = indices.filter((idx) => precomputed.H3GlobalHexBBOX.has(idx));

    const bbox = feature.envelope
      ? { minX: feature.envelope.xmin, minY: feature.envelope.ymin, maxX: feature.envelope.xmax, maxY: feature.envelope.ymax }
      : computeBBoxFromGeometry(feature.geometry);

    const entry: FeatureCache = {
      layerId: layer.id,
      H3IndicesAOI: toUint32Array([...new Set(H3IndicesAOI)]),
      H3IndicesBBOX: toUint32Array([...new Set(H3IndicesBBOX)]),
      computeTime: Math.round(computeTime),
      updatedAt: editTimestamp,
      status: 'active',
      epoch,
      feature: {
        geometry: arcgisGeometryToGeoJSON(feature.geometry),
        centroid: feature.centroid,
        bbox,
        rings: rings.length,
        vertices: rings.reduce((acc, ring) => acc + ring.length, 0),
        attributes: feature.attributes,
      },
    };

    cache.set(signature, entry);
    inserted += 1;
    trigger = true;
  }

  let markedRemoved = 0;
  for (const [, entry] of cache.entries()) {
    if (entry.epoch !== epoch) {
      const wasActive = entry.status === 'active';
      entry.status = 'removed';
      entry.updatedAt = editTimestamp;
      markedRemoved += 1;
      if (wasActive) {
        trigger = true;
      }
    }
  }

  log.info('Cache reconciliation complete', 'cache-reconcile', {
    epoch,
    markedRemoved,
    cacheSize: cache.size,
    trigger,
  } as any);

  if (trigger) {
    log.info('Trigger evaluation required', 'trigger-dispatch', {
      inserted,
      removalTransitions: markedRemoved,
      lastEditDate: editTimestamp,
    } as any);

    try {
      await evaluateTrigger(layer.id, editTimestamp);
    } catch (err) {
      log.error('Trigger evaluation failed', 'trigger-dispatch-error', { error: err } as any);
    }
  }

  let cleaned = 0;
  if (trigger) {
    for (const [signature, entry] of Array.from(cache.entries())) {
      if (entry.status === 'removed') {
        cache.delete(signature);
        cleaned += 1;
      }
    }
  }

  if (cleaned > 0) {
    log.info('Removed entries cleaned up after trigger evaluation', 'cache-cleanup', {
      cleaned,
      remaining: cache.size,
    } as any);
  }

  log.info('Feature processing completed', 'feature-process-complete', {
    inserted,
    duplicates,
    skipped,
    epoch,
    avgComputeMs: inserted ? Math.round(totalComputeMs / inserted) : 0,
    trigger,
    markedRemoved,
    cleaned,
  } as any);
}
