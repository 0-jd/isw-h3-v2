import { performance } from 'node:perf_hooks';
import { getLogger } from '../logger';
import { getAppConfig } from './state';
import { getLayerCache } from './feature-cache';
import { buildFeatureIndex, searchFeatureIndex } from './spatial-index';
import { evaluateAOI } from './aoi-evaluator';
import { renderImage } from './image-renderer';
import type { FeatureCache } from '../types/domain';

export async function evaluateTrigger(layerId: string, lastEditDate: number): Promise<void> {
  const log = getLogger('trigger-evaluator', { layerId });

  const appConfig = getAppConfig();
  const layer = appConfig.layerState.find((l) => l.id === layerId);
  if (!layer) {
    log.warn('Layer not found for trigger evaluation', 'trigger-layer-missing', { lastEditDate } as any);
    return;
  }

  const aoiIds = layer.aoiList ?? [];
  if (aoiIds.length === 0) {
    log.info('No AOIs linked to layer; skipping trigger evaluation', 'trigger-no-aois', { lastEditDate } as any);
    return;
  }

  const cache = getLayerCache(layerId);
  const triggered: FeatureCache[] = [];
  for (const entry of cache.values()) {
    if (entry.updatedAt === lastEditDate) {
      triggered.push(entry);
    }
  }

  log.debug('Selected triggered cache entries', 'triggered-selection', {
    lastEditDate,
    triggeredCount: triggered.length,
  } as any);

  const index = buildFeatureIndex(triggered);
  const tasks: Promise<void>[] = [];

  for (const aoiID of aoiIds) {
    const aoi = appConfig.aois.find((a) => a.id === aoiID);
    if (!aoi) {
      log.warn('AOI not found; skipping', 'trigger-aoi-missing', { aoiID } as any);
      continue;
    }

    const prefilterStart = performance.now();
    const candidates = searchFeatureIndex(index, aoi.bbox);
    const prefilterDuration = performance.now() - prefilterStart;

    log.info('AOI candidate prefilter complete', 'trigger-aoi-prefilter', {
      aoiID,
      candidates: candidates.length,
      prefilterMs: Math.round(prefilterDuration),
    } as any);

    if (candidates.length === 0) continue;

    const task = (async () => {
      const execStart = performance.now();
      const results = await Promise.allSettled([
        evaluateAOI({ aoiID, layerID: layerId }),
        renderImage({ candidates, aoiID, layerID: layerId }),
      ]);
      const duration = performance.now() - execStart;

      results.forEach((res, idx) => {
        if (res.status === 'rejected') {
          log.error('AOI task failed', 'trigger-aoi-task-error', {
            aoiID,
            task: idx === 0 ? 'evaluateAOI' : 'renderImage',
            error: res.reason,
          } as any);
        }
      });

      log.info('AOI tasks completed', 'trigger-aoi-complete', {
        aoiID,
        candidates: candidates.length,
        durationMs: Math.round(duration),
      } as any);
    })();

    tasks.push(task);
  }

  if (tasks.length === 0) {
    log.info('No AOI tasks dispatched after prefiltering', 'trigger-no-tasks');
    return;
  }

  await Promise.allSettled(tasks);
}
