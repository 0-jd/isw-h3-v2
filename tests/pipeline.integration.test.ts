import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runLayerPollingCycle } from '../src/pipeline/poller';
import { setAppConfig, setPrecomputedState, getPrecomputedState } from '../src/services/state';
import { buildPrecomputedState } from '../src/services/precompute';
import { setDiscordInfoService, type DiscordInfoService, type DiscordEmbedPayload } from '../src/services/discord-info';
import { setDiscordImageService, type DiscordImageService, type ImageEmbedPayload } from '../src/services/discord-image';
import { clearAllLayerCaches, getLayerCache } from '../src/services/feature-cache';
import type { AppConfig, AOIResolved, LayerResolved } from '../src/types/domain';
import type { ArcgisLayerMetadata, ArcgisQueryResponse } from '../src/services/arcgis/schemas';

class CaptureInfoService implements DiscordInfoService {
  public embeds: DiscordEmbedPayload[] = [];
  async sendInfoEmbed(embed: DiscordEmbedPayload) {
    this.embeds.push(embed);
    return { id: 'info-1', sentAt: Date.now(), embed, includeConfirmation: false, channelId: 'info' };
  }
  async awaitConfirmation() {
    return { status: 'no', respondedAt: Date.now() };
  }
  async sendFollowup() {
    return;
  }
}

class CaptureImageService implements DiscordImageService {
  public payloads: ImageEmbedPayload[] = [];
  async sendImageEmbed(payload: ImageEmbedPayload) {
    this.payloads.push(payload);
    return { id: 'img-1', sentAt: Date.now(), payload };
  }
}

const reqDefaults = {
  generalize: true,
  maxAllowableOffset: 10,
  geometryPrecision: 4,
  returnZ: false,
  returnM: false,
};

const baseLayer: LayerResolved = {
  id: 'layer-1',
  url: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0',
  queryUrl: 'https://example.com/ArcGIS/rest/services/Foo/FeatureServer/0/query',
  aoiList: ['aoi-1'],
  isBusy: false,
  lastEditDate: null,
  payloads: {},
};

const aoi: AOIResolved = {
  id: 'aoi-1',
  name: 'Integration AOI',
  markets: ['m1'],
  geoFile: 'integration.geojson',
  triggerLayers: [baseLayer.id],
  geometry: {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
          [0, 0],
        ],
      ],
    },
    properties: {},
  },
  bbox: { minX: 0, minY: 0, maxX: 2, maxY: 2 },
  area: 4,
  drawingInfo: {},
  captureThreshold: 0.25,
  H3IndicesAOI: new Uint32Array([1, 2]),
};

const metadata: ArcgisLayerMetadata = {
  editingInfo: { lastEditDate: 12345 },
  fields: [{ name: 'GlobalID', type: 'esriFieldTypeGlobalID' }],
};

const response: ArcgisQueryResponse = {
  spatialReference: { wkid: 4326, latestWkid: 4326 },
  fields: [],
  features: [
    {
      attributes: { GlobalID: 'gid-1', Name: 'Integration Feature' },
      geometry: {
        rings: [
          [
            [0.4, 0.4],
            [1.2, 0.4],
            [1.2, 1.2],
            [0.4, 1.2],
            [0.4, 0.4],
          ],
        ],
      },
      centroid: { x: 0.8, y: 0.8 },
      envelope: { xmin: 0.4, ymin: 0.4, xmax: 1.2, ymax: 1.2 },
    },
  ],
};

describe('Full pipeline integration', () => {
  let infoService: CaptureInfoService;
  let imageService: CaptureImageService;
  let appConfig: AppConfig;

  beforeEach(() => {
    clearAllLayerCaches();
    infoService = new CaptureInfoService();
    imageService = new CaptureImageService();
    setDiscordInfoService(infoService);
    setDiscordImageService(imageService);

    appConfig = {
      system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
      layers: { reqDefaults, layers: [] },
      layerState: [{ ...baseLayer }],
      aois: [{ ...aoi }],
      layerGroups: {},
      markets: { defaults: {}, markets: [] },
    };
    appConfig.system.rendering = { image: { width: 320, height: 240, paddingRatio: 0.05 } };

    setAppConfig(appConfig);
    setPrecomputedState(buildPrecomputedState(appConfig.aois, appConfig.system.h3Resolution));
  });

  afterEach(() => {
    clearAllLayerCaches();
    setDiscordInfoService(null);
    setDiscordImageService(null);
    vi.restoreAllMocks();
  });

  it('runs change detection through render + discord publishing', async () => {
    const fetchLayerMetadata = vi.fn().mockResolvedValue(metadata);
    const queryLayerFeatures = vi.fn().mockResolvedValue(response);
    const resolvePrimaryKey = vi.fn().mockReturnValue('GlobalID');

    await runLayerPollingCycle({
      fetchLayerMetadata,
      queryLayerFeatures,
      resolvePrimaryKey,
      getAppConfig: () => appConfig,
      getPrecomputedState,
    });

    // layer state updated
    expect(appConfig.layerState[0].lastEditDate).toBe(metadata.editingInfo.lastEditDate);

    // cache populated
    expect(getLayerCache(baseLayer.id).size).toBeGreaterThan(0);

    // downstream notifications
    expect(infoService.embeds.length).toBe(1);
    expect(imageService.payloads.length).toBe(1);

    const imageEmbed = imageService.payloads[0];
    expect(imageEmbed.fields.map((f) => f.name)).toEqual([
      'Session ID',
      'Coordinates',
      'Affected AOI',
      'Feature Attributes',
      'Statistics',
      'Feature Stats',
    ]);
    expect(imageEmbed.image.data.length).toBeGreaterThan(0);
    expect(imageEmbed.title).toContain('Feature Added');

  });
});
