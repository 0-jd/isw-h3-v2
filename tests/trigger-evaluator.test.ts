import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setAppConfig } from '../src/services/state';
import { getLayerCache, clearAllLayerCaches } from '../src/services/feature-cache';
import { evaluateTrigger } from '../src/services/trigger-evaluator';
import type { AppConfig, AOIResolved, LayerResolved, BBox, FeatureCache } from '../src/types/domain';
import { evaluateAOI } from '../src/services/aoi-evaluator';
import { renderImage } from '../src/services/image-renderer';

vi.mock('../src/services/aoi-evaluator', () => ({
  evaluateAOI: vi.fn(),
}));

vi.mock('../src/services/image-renderer', () => ({
  renderImage: vi.fn(),
}));

const evaluateAOIMock = vi.mocked(evaluateAOI);
const renderImageMock = vi.mocked(renderImage);

const baseLayer: LayerResolved = {
  id: 'layer-1',
  url: 'https://example.com/layer/0',
  queryUrl: 'https://example.com/layer/0/query',
  aoiList: ['aoi-1', 'aoi-2'],
  isBusy: false,
  lastEditDate: null,
};

const reqDefaults = {
  generalize: true,
  maxAllowableOffset: 1,
  geometryPrecision: 4,
  returnZ: false,
  returnM: false,
};

function makeAoi(id: string, bbox: BBox): AOIResolved {
  return {
    id,
    name: id,
    markets: ['m1'],
    geoFile: `${id}.json`,
    triggerLayers: [baseLayer.id],
    geometry: {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [bbox.minX, bbox.minY],
            [bbox.maxX, bbox.minY],
            [bbox.maxX, bbox.maxY],
            [bbox.minX, bbox.maxY],
            [bbox.minX, bbox.minY],
          ],
        ],
      },
      properties: {},
    },
    bbox,
    area: 1,
    drawingInfo: {},
    captureThreshold: 0.8,
    H3IndicesAOI: new Uint32Array([1, 2]),
  };
}

function buildConfig(): AppConfig {
  const aois = [
    makeAoi('aoi-1', { minX: -1, minY: -1, maxX: 2, maxY: 2 }),
    makeAoi('aoi-2', { minX: 10, minY: 10, maxX: 11, maxY: 11 }),
  ];
  return {
    system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
    layers: { reqDefaults, layers: [] },
    layerState: [{ ...baseLayer }],
    aois,
    layerGroups: {},
    markets: { defaults: {}, markets: [] },
  };
}

function addTriggeredEntry(layerId: string, lastEditDate: number, bbox: BBox) {
  const cache = getLayerCache(layerId);
  const entry: FeatureCache = {
    layerId,
    H3IndicesAOI: new Uint32Array([1]),
    H3IndicesBBOX: new Uint32Array([2]),
    computeTime: 1,
    updatedAt: lastEditDate,
    status: 'active',
    epoch: 1,
    feature: {
      geometry: { type: 'Polygon', coordinates: [] } as any,
      centroid: { x: 0, y: 0 },
      bbox,
      rings: 1,
      vertices: 4,
      attributes: {},
    },
  };
  cache.set('sig-1', entry);
}

beforeEach(() => {
  clearAllLayerCaches();
  evaluateAOIMock.mockReset();
  renderImageMock.mockReset();
  setAppConfig(buildConfig());
});

describe('evaluateTrigger', () => {
  it('skips AOIs when no candidates are found', async () => {
    await evaluateTrigger(baseLayer.id, 123);

    expect(evaluateAOIMock).not.toHaveBeenCalled();
    expect(renderImageMock).not.toHaveBeenCalled();
  });

  it('dispatches AOI evaluation and rendering when candidates exist', async () => {
    const lastEditDate = 500;
    addTriggeredEntry(baseLayer.id, lastEditDate, { minX: 0, minY: 0, maxX: 1, maxY: 1 });

    await evaluateTrigger(baseLayer.id, lastEditDate);

    expect(evaluateAOIMock).toHaveBeenCalledTimes(1);
    expect(evaluateAOIMock).toHaveBeenCalledWith({ aoiID: 'aoi-1', layerID: baseLayer.id });

    expect(renderImageMock).toHaveBeenCalledTimes(1);
    const [renderArgs] = renderImageMock.mock.calls[0];
    expect(renderArgs.aoiID).toBe('aoi-1');
    expect(renderArgs.layerID).toBe(baseLayer.id);
    expect(renderArgs.candidates).toHaveLength(1);
  });
});
