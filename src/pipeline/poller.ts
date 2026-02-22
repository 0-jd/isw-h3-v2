import { getLogger } from '../logger';
import { fetchLayerMetadata, queryLayerFeatures, resolvePrimaryKey } from '../services/arcgis/client';
import { processLayerFeatures } from '../services/feature-processor';
import { getAppConfig, getPrecomputedState } from '../services/state';
import type { ArcgisLayerMetadata, ArcgisQueryResponse } from '../services/arcgis/schemas';
import type { LayerResolved, PrecomputedState } from '../types/domain';
import type { FeatureProcessor, FeatureProcessorInput } from './types';

interface LayerPollerDeps {
  fetchLayerMetadata: typeof fetchLayerMetadata;
  queryLayerFeatures: typeof queryLayerFeatures;
  resolvePrimaryKey: typeof resolvePrimaryKey;
  getAppConfig: typeof getAppConfig;
  getPrecomputedState: typeof getPrecomputedState;
  featureProcessor: FeatureProcessor;
  now: () => number;
}

type ResolvedDeps = Required<LayerPollerDeps>;

const DEFAULT_INTERVAL_MS = 30_000;

const defaultFeatureProcessor: FeatureProcessor = processLayerFeatures;

function resolveDeps(partial?: Partial<LayerPollerDeps>): ResolvedDeps {
  return {
    fetchLayerMetadata,
    queryLayerFeatures,
    resolvePrimaryKey,
    getAppConfig,
    getPrecomputedState,
    featureProcessor: defaultFeatureProcessor,
    now: Date.now,
    ...partial,
  } as ResolvedDeps;
}

async function processLayer(layer: LayerResolved, deps: ResolvedDeps): Promise<void> {
  const log = getLogger('layer-poller', { layerId: layer.id });

  if (layer.isBusy) {
    log.debug('Layer already busy, skipping this tick', 'layer-skip-busy');
    return;
  }

  layer.isBusy = true;

  try {
    const metadata = await deps.fetchLayerMetadata(layer);
    const editTimestamp = metadata.editingInfo.lastEditDate;

    if (layer.lastEditDate == null) {
      layer.lastEditDate = deps.now();
      log.info('First run baseline established', 'layer-first-run', {
        baselineTimestamp: layer.lastEditDate,
        editTimestamp,
      } as any);
    }

    if (layer.lastEditDate === editTimestamp) {
      log.info('No change detected, short-circuiting', 'layer-no-change', { editTimestamp } as any);
      return;
    }

    const primaryKey = deps.resolvePrimaryKey(metadata.fields);
    const precomputed = deps.getPrecomputedState();
    const spatialReference = deps.getAppConfig().system.spatialReference;

    let response: ArcgisQueryResponse;
    try {
      response = await deps.queryLayerFeatures(
        layer,
        primaryKey,
        precomputed.preStringifiedUnionGeom,
        spatialReference,
      );
    } catch (error) {
      log.error('Query failed or response invalid', 'layer-query-failed', { error } as any);
      return;
    }

    if (!response || !response.spatialReference) {
      log.error('Invalid query response payload', 'layer-query-invalid');
      return;
    }

    if (response.features.length === 0) {
      layer.lastEditDate = editTimestamp;
      log.info('Query returned zero features; updating timestamp', 'layer-query-empty', {
        editTimestamp,
      } as any);
      return;
    }

    await deps.featureProcessor({
      layer,
      metadata,
      response,
      primaryKey,
      editTimestamp,
      precomputed,
    });

    layer.lastEditDate = editTimestamp;
    log.info('Feature processing dispatched', 'layer-query-processed', {
      featureCount: response.features.length,
      editTimestamp,
    } as any);
  } catch (error) {
    log.error('Layer processing failed', 'layer-cycle-error', { error } as any);
  } finally {
    layer.isBusy = false;
  }
}

async function runCycleWithDeps(deps: ResolvedDeps): Promise<void> {
  const { layerState } = deps.getAppConfig();
  await Promise.all(
    layerState.map((layer) =>
      processLayer(layer, deps).catch((error) => {
        const log = getLogger('layer-poller', { layerId: layer.id });
        log.error('Unhandled layer error', 'layer-cycle-unhandled', { error } as any);
      }),
    ),
  );
}

export async function runLayerPollingCycle(deps?: Partial<LayerPollerDeps>): Promise<void> {
  const resolved = resolveDeps(deps);
  await runCycleWithDeps(resolved);
}

export interface LayerPollerHandle {
  stop: () => void;
  intervalMs: number;
}

export interface LayerPollerOptions {
  intervalMs?: number;
  deps?: Partial<LayerPollerDeps>;
}

export function startLayerPolling(options?: LayerPollerOptions): LayerPollerHandle {
  const intervalMs = options?.intervalMs ?? DEFAULT_INTERVAL_MS;
  const deps = resolveDeps(options?.deps);
  const log = getLogger('layer-poller');

  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runCycleWithDeps(deps);
    } catch (error) {
      log.error('Polling cycle failed', 'poll-cycle-error', { error } as any);
    } finally {
      running = false;
    }
  };

  void tick();
  const timer = setInterval(() => {
    void tick();
  }, intervalMs);

  return {
    stop: () => clearInterval(timer),
    intervalMs,
  };
}

export { DEFAULT_INTERVAL_MS as DEFAULT_POLL_INTERVAL_MS };
