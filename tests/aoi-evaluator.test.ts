import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { evaluateAOI } from '../src/services/aoi-evaluator';
import { setAppConfig } from '../src/services/state';
import { clearAllLayerCaches, getLayerCache } from '../src/services/feature-cache';
import { setDiscordInfoService, type DiscordInfoService, type DiscordEmbedPayload } from '../src/services/discord-info';
import { setBetExecutionService, type BetExecutionService, type BetExecutionRequest } from '../src/services/bet-service';
import type { AppConfig, AOIResolved, FeatureCache, LayerResolved, BBox } from '../src/types/domain';

class MockDiscordService implements DiscordInfoService {
  public sentEmbed: DiscordEmbedPayload | null = null;
  public includeConfirmation = false;
  public followups: string[] = [];
  public nextConfirmationStatus: 'yes' | 'no' | 'timeout' = 'timeout';
  public awaitedTimeoutMs = 0;

  async sendInfoEmbed(embed: DiscordEmbedPayload, options?: { includeConfirmationButtons?: boolean }) {
    this.sentEmbed = embed;
    this.includeConfirmation = Boolean(options?.includeConfirmationButtons);
    return {
      id: 'msg-1',
      sentAt: Date.now(),
      embed,
      includeConfirmation: this.includeConfirmation,
      channelId: 'info-channel',
    };
  }

  async awaitConfirmation(_handle: any, timeoutMs: number) {
    this.awaitedTimeoutMs = timeoutMs;
    return { status: this.nextConfirmationStatus, respondedAt: Date.now() };
  }

  async sendFollowup(_handle: any, content: string) {
    this.followups.push(content);
  }
}

class MockBetService implements BetExecutionService {
  public calls: BetExecutionRequest[] = [];

  async execute(request: BetExecutionRequest): Promise<void> {
    this.calls.push(request);
  }
}

const baseLayer: LayerResolved = {
  id: 'layer-1',
  url: 'https://example.com/layer/0',
  queryUrl: 'https://example.com/layer/0/query',
  aoiList: ['aoi-1'],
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

function makeBBox(): BBox {
  return { minX: 0, minY: 0, maxX: 10, maxY: 10 };
}

function buildAOI(): AOIResolved {
  const bbox = makeBBox();
  return {
    id: 'aoi-1',
    name: 'Test AOI',
    markets: ['m-1'],
    geoFile: 'test.geojson',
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
    area: 100,
    drawingInfo: {},
    captureThreshold: 0.5,
    H3IndicesAOI: new Uint32Array([1, 2, 3, 4]),
  };
}

function buildConfig(): AppConfig {
  const aois = [buildAOI()];
  return {
    system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
    layers: { reqDefaults, layers: [] },
    layerState: [{ ...baseLayer }],
    aois,
    layerGroups: {},
    markets: { defaults: {}, markets: [] },
  };
}

function addActiveFeature(layerId: string) {
  const cache = getLayerCache(layerId);
  const entry: FeatureCache = {
    layerId,
    H3IndicesAOI: new Uint32Array([3, 4]),
    H3IndicesBBOX: new Uint32Array([10]),
    computeTime: 1,
    updatedAt: 123456,
    status: 'active',
    epoch: 1,
    feature: {
      geometry: { type: 'Polygon', coordinates: [] } as any,
      centroid: { x: 1, y: 1 },
      bbox: { minX: 1, minY: 1, maxX: 2, maxY: 2 },
      rings: 1,
      vertices: 4,
      attributes: {},
    },
  };
  cache.set('sig-1', entry);
}

describe('evaluateAOI confirmation flow', () => {
  let discordMock: MockDiscordService;
  let betMock: MockBetService;

  beforeEach(() => {
    clearAllLayerCaches();
    setAppConfig(buildConfig());
    discordMock = new MockDiscordService();
    betMock = new MockBetService();
    setDiscordInfoService(discordMock);
    setBetExecutionService(betMock);
    addActiveFeature(baseLayer.id);
  });

  afterEach(() => {
    setDiscordInfoService(null);
    setBetExecutionService(null);
    clearAllLayerCaches();
  });

  it('executes bet when YES is confirmed', async () => {
    discordMock.nextConfirmationStatus = 'yes';

    await evaluateAOI({ aoiID: 'aoi-1', layerID: baseLayer.id });

    expect(discordMock.includeConfirmation).toBe(true);
    expect(discordMock.sentEmbed?.fields?.some((f) => f.name === 'Action')).toBe(true);
    expect(betMock.calls).toHaveLength(1);
    expect(discordMock.followups[0]).toContain('Bet placement confirmed');
  });

  it('sends cancellation follow-up on NO', async () => {
    discordMock.nextConfirmationStatus = 'no';

    await evaluateAOI({ aoiID: 'aoi-1', layerID: baseLayer.id });

    expect(betMock.calls).toHaveLength(0);
    expect(discordMock.followups[0]).toContain('user selected NO');
  });

  it('sends timeout follow-up when no response is received', async () => {
    discordMock.nextConfirmationStatus = 'timeout';

    await evaluateAOI({ aoiID: 'aoi-1', layerID: baseLayer.id });

    expect(betMock.calls).toHaveLength(0);
    expect(discordMock.followups[0]).toContain('Confirmation was not received');
  });
});
