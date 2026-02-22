import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runLayerPollingCycle } from '../src/pipeline/poller';
import type { LayerResolved, AppConfig, PrecomputedState } from '../src/types/domain';
import type { ArcgisLayerMetadata, ArcgisQueryResponse } from '../src/services/arcgis/schemas';

function buildBaseLayer(overrides: Partial<LayerResolved> = {}): LayerResolved {
  return {
    id: 'layer-1',
    url: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0',
    queryUrl: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0/query',
    aoiList: [],
    isBusy: false,
    lastEditDate: null,
    payloads: {},
    ...overrides,
  };
}

function buildAppConfig(layerState: LayerResolved[]): AppConfig {
  return {
    system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
    layers: {
      reqDefaults: {
        generalize: true,
        maxAllowableOffset: 10,
        geometryPrecision: 4,
        returnZ: false,
        returnM: false,
      },
      layers: [],
    },
    layerState,
    aois: [],
    layerGroups: {},
    markets: { defaults: {}, markets: [] },
  };
}

const precomputed: PrecomputedState = {
  unionGeom: null,
  preStringifiedUnionGeom: '{"rings":[]}',
  H3GlobalHexAOI: new Set<string>(),
  H3GlobalHexBBOX: new Set<string>(),
};

const metadata: ArcgisLayerMetadata = {
  editingInfo: { lastEditDate: 1111 },
  fields: [
    { name: 'GlobalID', type: 'esriFieldTypeGlobalID' },
    { name: 'OBJECTID', type: 'esriFieldTypeOID' },
  ],
};

const feature = {
  attributes: { GlobalID: 'abc' },
  geometry: {
    rings: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ],
    ],
  },
  centroid: { x: 0.5, y: 0.5 },
  envelope: { xmin: 0, ymin: 0, xmax: 1, ymax: 1 },
};

const responseWithFeature: ArcgisQueryResponse = {
  spatialReference: { wkid: 4326, latestWkid: 4326 },
  fields: [],
  features: [feature],
};

const emptyResponse: ArcgisQueryResponse = {
  spatialReference: { wkid: 4326, latestWkid: 4326 },
  fields: [],
  features: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

function buildDeps(overrides: Partial<Parameters<typeof runLayerPollingCycle>[0]> = {}) {
  return overrides;
}

it('sets baseline on first run and proceeds to query', async () => {
  const layer = buildBaseLayer();
  const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
  const queryLayerFeatures = vi.fn().mockResolvedValue(responseWithFeature);
  const resolvePrimaryKey = vi.fn().mockReturnValue('GlobalID');
  const featureProcessor = vi.fn().mockResolvedValue(undefined);
  const now = vi.fn().mockReturnValue(5000);

  const appConfig = buildAppConfig([layer]);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    resolvePrimaryKey,
    featureProcessor,
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now,
  });

  expect(fetchLayerMetadata).toHaveBeenCalledTimes(1);
  expect(queryLayerFeatures).toHaveBeenCalledTimes(1);
  expect(featureProcessor).toHaveBeenCalledTimes(1);
  expect(layer.lastEditDate).toBe(metadata.editingInfo.lastEditDate);
  expect(layer.isBusy).toBe(false);
  expect(now).toHaveBeenCalled(); // baseline set
});

it('short-circuits when no change detected', async () => {
  const layer = buildBaseLayer({ lastEditDate: metadata.editingInfo.lastEditDate });
  const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
  const queryLayerFeatures = vi.fn();
  const featureProcessor = vi.fn();
  const appConfig = buildAppConfig([layer]);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    featureProcessor,
    resolvePrimaryKey: () => 'GlobalID',
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now: () => 0,
  });

  expect(fetchLayerMetadata).toHaveBeenCalledTimes(1);
  expect(queryLayerFeatures).not.toHaveBeenCalled();
  expect(featureProcessor).not.toHaveBeenCalled();
  expect(layer.isBusy).toBe(false);
  expect(layer.lastEditDate).toBe(metadata.editingInfo.lastEditDate);
});

it('updates timestamp and exits on empty feature set', async () => {
  const layer = buildBaseLayer({ lastEditDate: 5 });
  const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
  const queryLayerFeatures = vi.fn().mockResolvedValue(emptyResponse);
  const featureProcessor = vi.fn();
  const appConfig = buildAppConfig([layer]);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    featureProcessor,
    resolvePrimaryKey: () => 'GlobalID',
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now: () => 0,
  });

  expect(featureProcessor).not.toHaveBeenCalled();
  expect(layer.lastEditDate).toBe(metadata.editingInfo.lastEditDate);
  expect(layer.isBusy).toBe(false);
});

it('hands off to feature processor when features exist', async () => {
  const layer = buildBaseLayer({ lastEditDate: 5 });
  const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
  const queryLayerFeatures = vi.fn().mockResolvedValue(responseWithFeature);
  const featureProcessor = vi.fn().mockResolvedValue(undefined);
  const appConfig = buildAppConfig([layer]);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    featureProcessor,
    resolvePrimaryKey: () => 'GlobalID',
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now: () => 0,
  });

  expect(featureProcessor).toHaveBeenCalledTimes(1);
  expect(layer.lastEditDate).toBe(metadata.editingInfo.lastEditDate);
  expect(layer.isBusy).toBe(false);
});

it('resets busy flag on invalid query response', async () => {
  const layer = buildBaseLayer({ lastEditDate: 5 });
  const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
  const queryLayerFeatures = vi.fn().mockResolvedValue({ features: [] });
  const featureProcessor = vi.fn();
  const appConfig = buildAppConfig([layer]);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    featureProcessor,
    resolvePrimaryKey: () => 'GlobalID',
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now: () => 0,
  });

  expect(layer.isBusy).toBe(false);
  expect(layer.lastEditDate).toBe(5);
  expect(featureProcessor).not.toHaveBeenCalled();
});

it('isolates failures per layer', async () => {
  const layerA = buildBaseLayer({ id: 'A', lastEditDate: 1 });
  const layerB = buildBaseLayer({ id: 'B', lastEditDate: 2 });
  const appConfig = buildAppConfig([layerA, layerB]);

  const fetchLayerMetadata = vi
    .fn()
    .mockResolvedValueOnce(metadata)
    .mockResolvedValueOnce(metadata);

  const queryLayerFeatures = vi
    .fn()
    .mockRejectedValueOnce(new Error('boom'))
    .mockResolvedValueOnce(responseWithFeature);

  const featureProcessor = vi.fn().mockResolvedValue(undefined);

  await runLayerPollingCycle({
    fetchLayerMetadata,
    queryLayerFeatures,
    featureProcessor,
    resolvePrimaryKey: () => 'GlobalID',
    getAppConfig: () => appConfig,
    getPrecomputedState: () => precomputed,
    now: () => 0,
  });

  expect(featureProcessor).toHaveBeenCalledTimes(1);
  expect(layerA.isBusy).toBe(false);
  expect(layerB.isBusy).toBe(false);
});

