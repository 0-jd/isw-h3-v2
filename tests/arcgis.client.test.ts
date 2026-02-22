import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  fetchLayerMetadata,
  queryLayerFeatures,
  resolvePrimaryKey,
} from '../src/services/arcgis/client';
import type { LayerResolved } from '../src/types/domain';

const baseLayer: LayerResolved = {
  id: 'layer-1',
  url: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0',
  queryUrl: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0/query',
  aoiList: [],
  isBusy: false,
  lastEditDate: null,
};

const metadataResponse = {
  editingInfo: { lastEditDate: 1700000000000 },
  fields: [
    { name: 'GlobalID', type: 'esriFieldTypeGlobalID' },
    { name: 'OBJECTID', type: 'esriFieldTypeOID' },
    { name: 'NAME', type: 'esriFieldTypeString' },
  ],
};

const queryResponse = {
  spatialReference: { wkid: 4326, latestWkid: 4326 },
  fields: [
    {
      name: 'GlobalID',
      type: 'esriFieldTypeGlobalID',
      alias: 'GlobalID',
      sqlType: 'sqlTypeOther',
      nullable: false,
      editable: false,
      domain: null,
      defaultValue: null,
      length: 38,
    },
  ],
  features: [
    {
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
    },
  ],
  exceededTransferLimit: false,
};

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('resolvePrimaryKey', () => {
  it('prefers GlobalID then OID then fallback', () => {
    const fields = metadataResponse.fields;
    expect(resolvePrimaryKey(fields)).toBe('GlobalID');
    expect(resolvePrimaryKey(fields.filter((f) => f.name !== 'GlobalID'))).toBe('OBJECTID');
    expect(resolvePrimaryKey([])).toBe('*');
  });
});

describe('fetchLayerMetadata', () => {
  it('fetches and validates metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => metadataResponse,
    });
    vi.stubGlobal('fetch', fetchMock as any);

    const result = await fetchLayerMetadata(baseLayer);

    expect(result.editingInfo.lastEditDate).toBe(metadataResponse.editingInfo.lastEditDate);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = new URL((fetchMock.mock.calls[0] as any)[0] as string);
    expect(calledUrl.searchParams.get('f')).toBe('json');
  });

  it('throws on invalid metadata payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ fields: [] }),
    });
    vi.stubGlobal('fetch', fetchMock as any);

    await expect(fetchLayerMetadata(baseLayer)).rejects.toThrow();
  });

  it('throws on http failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock as any);

    await expect(fetchLayerMetadata(baseLayer)).rejects.toThrow('Layer metadata request failed');
  });
});

describe('queryLayerFeatures', () => {
  const geom = JSON.stringify({ rings: [[[0, 0]]] });

  it('sends query payload and parses response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => queryResponse,
    });
    vi.stubGlobal('fetch', fetchMock as any);

    const primaryKey = 'GlobalID';
    const result = await queryLayerFeatures(baseLayer, primaryKey, geom, 4326);

    expect(result.features.length).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0] as any;
    expect(options.method).toBe('POST');
    const params = new URLSearchParams(options.body as string);
    expect(params.get('outFields')).toBe(primaryKey);
    expect(params.get('geometry')).toBe(geom);
    expect(params.get('returnGeometry')).toBe('true');
    expect(params.get('returnCentroid')).toBe('true');
    expect(params.get('inSR')).toBe('4326');
    expect(params.get('outSR')).toBe('4326');
  });

  it('rejects missing preStringifiedUnionGeom', async () => {
    await expect(queryLayerFeatures(baseLayer, '*', null, 4326)).rejects.toThrow();
  });

  it('rejects response without spatialReference', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ...queryResponse, spatialReference: undefined }),
    });
    vi.stubGlobal('fetch', fetchMock as any);

    await expect(queryLayerFeatures(baseLayer, '*', geom, 4326)).rejects.toThrow(
      'Invalid query response: missing spatialReference',
    );
  });

  it('throws on http error', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    vi.stubGlobal('fetch', fetchMock as any);

    await expect(queryLayerFeatures(baseLayer, '*', geom, 4326)).rejects.toThrow('Layer query failed');
  });
});
