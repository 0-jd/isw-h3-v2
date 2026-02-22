import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BetExecutionServiceImpl, type BetExecutionAdapter } from '../src/services/bet-execution';
import { setAppConfig } from '../src/services/state';
import { setDiscordInfoService, type DiscordInfoService, type DiscordEmbedPayload } from '../src/services/discord-info';
import { polymarketClient } from '../src/services/polymarket/client';

class CaptureDiscord implements DiscordInfoService {
  public embeds: DiscordEmbedPayload[] = [];
  async sendInfoEmbed(embed: DiscordEmbedPayload) {
    this.embeds.push(embed);
    return { id: 'msg', sentAt: Date.now(), embed, includeConfirmation: false, channelId: 'info' };
  }
  async awaitConfirmation(): Promise<any> {
    throw new Error('not implemented');
  }
  async sendFollowup(): Promise<void> {
    throw new Error('not implemented');
  }
}

class StubAdapter implements BetExecutionAdapter {
  public lastOptions: any;
  async executeOrder(options: any) {
    this.lastOptions = options;
    const startedAt = 1_000;
    const completedAt = 2_000;
    return {
      totalShares: 100,
      totalSpent: 42,
      averagePrice: 0.42,
      fills: [
        { shares: 60, price: 0.40, subtotal: 24 },
        { shares: 40, price: 0.45, subtotal: 18 },
      ],
      startedAt,
      completedAt,
    };
  }
}

describe('BetExecutionServiceImpl', () => {
  let discord: CaptureDiscord;
  let adapter: StubAdapter;

  beforeEach(() => {
    discord = new CaptureDiscord();
    adapter = new StubAdapter();
    setDiscordInfoService(discord);

    setAppConfig({
      system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
      layers: { reqDefaults: { generalize: true, maxAllowableOffset: 1, geometryPrecision: 4, returnZ: false, returnM: false }, layers: [] },
      layerState: [],
      aois: [],
      layerGroups: {},
      markets: {
        defaults: { highestStake: 50, maxBuyPricePerShare: 0.5 },
        markets: [
          {
            slug: 'test-market',
            id: 'market1',
            active: true,
            outcomes: { default: { side: 'BUY', share: 'YES' } },
          },
        ],
      },
    });
  });

  afterEach(() => {
    setDiscordInfoService(null);
    vi.restoreAllMocks();
  });

  it('executes using config budget and builds report embed', async () => {
    vi.spyOn(polymarketClient, 'getMarketBySlug').mockResolvedValue([
      {
        id: '1',
        question: 'Question?',
        conditionId: '0x',
        slug: 'test-market',
        outcomes: ['Yes', 'No'],
        outcomePrices: [0.4, 0.6],
        clobTokenIds: [],
        umaResolutionStatuses: [],
        volume: 10,
        active: true,
        closed: false,
        enableOrderBook: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-02T00:00:00Z',
      },
    ]);

    const service = new BetExecutionServiceImpl({ adapter, dryRun: true });
    await service.execute({ aoiID: 'a1', layerID: 'l1', markets: ['market1'], sessionID: 's1' });

    expect(adapter.lastOptions.budgetUsd).toBe(50); // from config defaults
    expect(adapter.lastOptions.maxPricePerShare).toBe(0.5);
    expect(discord.embeds).toHaveLength(1);
    const embed = discord.embeds[0];
    expect(embed.title).toContain('Bet Execution Report');
    const fillsField = embed.fields?.find((f) => f.name === 'Order Fills');
    expect(fillsField?.value).toContain('60.00 shares @ $0.400');
  });

  it('skips inactive markets', async () => {
    setAppConfig({
      system: { h3Resolution: 9, spatialReference: 4326, logLevel: 'info', configDir: 'config' },
      layers: { reqDefaults: { generalize: true, maxAllowableOffset: 1, geometryPrecision: 4, returnZ: false, returnM: false }, layers: [] },
      layerState: [],
      aois: [],
      layerGroups: {},
      markets: {
        defaults: { highestStake: 50, maxBuyPricePerShare: 0.5 },
        markets: [{ slug: 'test-market', id: 'market1', active: false }],
      },
    });

    const service = new BetExecutionServiceImpl({ adapter, dryRun: true });
    await service.execute({ aoiID: 'a1', layerID: 'l1', markets: ['market1'], sessionID: 's1' });

    expect(discord.embeds).toHaveLength(0);
    expect(adapter.lastOptions).toBeUndefined();
  });
});
