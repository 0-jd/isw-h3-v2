import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { processLayerFeatures } from '../src/services/feature-processor';
import { setAppConfig } from '../src/services/state';
import { getLayerCache, clearAllLayerCaches } from '../src/services/feature-cache';
import { makeSignature } from '../src/services/feature-utils';
import { evaluateTrigger } from '../src/services/trigger-evaluator';
import type { LayerResolved, AppConfig, PrecomputedState } from '../src/types/domain';
import type { ArcgisQueryResponse } from '../src/services/arcgis/schemas';

vi.mock('h3-js', () => ({
  polygonToCells: vi.fn(),
}));

vi.mock('../src/services/trigger-evaluator', () => ({
  evaluateTrigger: vi.fn(),
}));

// import after mock to receive the stubbed implementation
import { polygonToCells } from 'h3-js';
const polygonToCellsMock = vi.mocked(polygonToCells);
const evaluateTriggerMock = vi.mocked(evaluateTrigger);

const baseLayer: LayerResolved = {
  id: 'layer-1',
  url: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0',
  queryUrl: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0/query',
  aoiList: [],
  isBusy: false,
  lastEditDate: null,
};

const appConfig: AppConfig = {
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
  layerState: [baseLayer],
  aois: [],
  layerGroups: {},
  markets: { defaults: {}, markets: [] },
};

const baseFeature = {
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

const buildResponse = (featureOverrides = {}): ArcgisQueryResponse => ({
  spatialReference: { wkid: 4326, latestWkid: 4326 },
  fields: [],
  features: [{ ...baseFeature, ...featureOverrides } as any],
});

const precomputed: PrecomputedState = {
  unionGeom: null,
  preStringifiedUnionGeom: '{}',
  H3GlobalHexAOI: new Set<string>(['abcd', 'deadbeef']),
  H3GlobalHexBBOX: new Set<string>(['ef01', 'babe']),
};

beforeEach(() => {
  clearAllLayerCaches();
  polygonToCellsMock.mockReset();
  evaluateTriggerMock.mockReset();
  evaluateTriggerMock.mockResolvedValue();
  setAppConfig(appConfig);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('processLayerFeatures', () => {
  it('inserts new cache entry and computes h3 indices', async () => {
    polygonToCellsMock.mockReturnValue(['abcd', 'ef01', '9999']);
    const perfSpy = vi
      .spyOn(performance, 'now')
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(130);

    const response = buildResponse();
    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 1234,
      precomputed,
    });

    const signature = makeSignature(response.features[0] as any, 'GlobalID');
    const entry = getLayerCache(baseLayer.id).get(signature!);

    expect(entry).toBeDefined();
    expect(entry!.H3IndicesAOI.length).toBe(1);
    expect(entry!.H3IndicesBBOX.length).toBe(1);
    expect(entry!.status).toBe('active');
    expect(entry!.updatedAt).toBe(1234);
    expect(entry!.epoch).toBe(1);
    expect(entry!.feature?.bbox).toEqual({ minX: 0, minY: 0, maxX: 1, maxY: 1 });
    expect(entry!.computeTime).toBe(30);

    perfSpy.mockRestore();
  });

  it('skips heavy compute for duplicate signature and bumps epoch', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);
    const response = buildResponse();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 111,
      precomputed,
    });

    polygonToCellsMock.mockClear();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 2 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 222,
      precomputed,
    });

    const signature = makeSignature(response.features[0] as any, 'GlobalID');
    const entry = getLayerCache(baseLayer.id).get(signature!);

    expect(entry).toBeDefined();
    expect(entry!.epoch).toBe(2);
    expect(polygonToCellsMock).not.toHaveBeenCalled();
    // updatedAt should remain original to avoid false triggers
    expect(entry!.updatedAt).toBe(111);
  });

  it('skips features with null signature', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);
    const response = buildResponse({ attributes: {} });

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 99,
      precomputed,
    });

    expect(getLayerCache(baseLayer.id).size).toBe(0);
    expect(polygonToCellsMock).not.toHaveBeenCalled();
  });

  it('does not trigger when no insertions or removals occur', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);

    const response = buildResponse();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 100,
      precomputed,
    });

    evaluateTriggerMock.mockClear();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 2 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 200,
      precomputed,
    });

    expect(evaluateTriggerMock).not.toHaveBeenCalled();
  });

  it('triggers on new insertion', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);
    const response = buildResponse();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 123,
      precomputed,
    });

    expect(evaluateTriggerMock).toHaveBeenCalledTimes(1);
    expect(evaluateTriggerMock).toHaveBeenCalledWith(baseLayer.id, 123);
  });

  it('triggers when entry transitions to removed', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);
    const response = buildResponse();

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 100,
      precomputed,
    });

    evaluateTriggerMock.mockClear();

    const cache = getLayerCache(baseLayer.id);
    const signature = makeSignature(response.features[0] as any, 'GlobalID')!;
    const entry = cache.get(signature)!;
    expect(entry.status).toBe('active');

    polygonToCellsMock.mockReturnValue(['abcd']);

    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 2 }, fields: [] },
      response: { ...response, features: [] },
      primaryKey: 'GlobalID',
      editTimestamp: 200,
      precomputed,
    });

    expect(evaluateTriggerMock).toHaveBeenCalledTimes(1);

    const removedEntry = cache.get(signature);
    expect(removedEntry).toBeUndefined();
  });

  it('defers removal cleanup until after trigger evaluation', async () => {
    polygonToCellsMock.mockReturnValue(['abcd']);
    const response = buildResponse();

    // first pass: insert entry
    await processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 1 }, fields: [] },
      response,
      primaryKey: 'GlobalID',
      editTimestamp: 100,
      precomputed,
    });

    const cache = getLayerCache(baseLayer.id);
    const signature = makeSignature(response.features[0] as any, 'GlobalID')!;

    const triggerDeferred = new Promise<void>((resolve) => setTimeout(resolve, 5));
    evaluateTriggerMock.mockImplementationOnce(async () => {
      const duringEval = cache.get(signature);
      expect(duringEval).toBeDefined();
      expect(duringEval?.status).toBe('removed'); // should be available during trigger
      await triggerDeferred;
    });

    // second pass: removal path (no features in response)
    const promise = processLayerFeatures({
      layer: { ...baseLayer },
      metadata: { editingInfo: { lastEditDate: 2 }, fields: [] },
      response: { ...response, features: [] },
      primaryKey: 'GlobalID',
      editTimestamp: 200,
      precomputed,
    });

    await promise;

    const afterCleanup = cache.get(signature);
    expect(afterCleanup).toBeUndefined();
  });
});
