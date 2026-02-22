import { performance } from 'node:perf_hooks';
import { getLogger } from '../logger';
import { polymarketClient } from './polymarket/client';
import type { BetExecutionRequest } from './bet-service';
import type { NormalizedMarket } from './polymarket/schemas';
import { getDiscordInfoService, type DiscordEmbedPayload } from './discord-info';
import { getAppConfig } from './state';
import { RealTradingAdapter } from './polymarket/trading-adapter';

export interface BetExecutionResultFill {
  shares: number;
  price: number;
  subtotal: number;
}

export interface BetExecutionResult {
  totalShares: number;
  totalSpent: number;
  averagePrice: number;
  fills: BetExecutionResultFill[];
  startedAt: number;
  completedAt: number;
}

export interface BetExecutionAdapter {
  executeOrder(options: {
    market: NormalizedMarket;
    budgetUsd: number;
    maxPricePerShare: number;
    side: 'YES' | 'NO';
    dryRun: boolean;
  }): Promise<BetExecutionResult>;
}

export interface BetExecutionServiceOptions {
  dryRun?: boolean;
  budgetUsd?: number;
  maxPricePerShare?: number;
  adapter?: BetExecutionAdapter;
}

const DEFAULT_BUDGET_USD = 25;

class MockAdapter implements BetExecutionAdapter {
  async executeOrder({ budgetUsd, maxPricePerShare }: { budgetUsd: number; maxPricePerShare: number }): Promise<BetExecutionResult> {
    // Produce deterministic mock fills for tests and dry run
    const price = Math.min(maxPricePerShare, 0.45);
    const shares = budgetUsd / price;
    const startedAt = Date.now();
    const completedAt = startedAt + 1234;
    const fill = { shares, price, subtotal: budgetUsd };
    return {
      totalShares: shares,
      totalSpent: budgetUsd,
      averagePrice: price,
      fills: [fill],
      startedAt,
      completedAt,
    };
  }
}

export class BetExecutionServiceImpl {
  private readonly dryRun: boolean;
  private readonly budgetUsd: number;
  private readonly maxPricePerShare: number;
  private readonly adapter: BetExecutionAdapter;

  constructor(options?: BetExecutionServiceOptions) {
    this.dryRun = options?.dryRun ?? true;
    this.budgetUsd = options?.budgetUsd ?? DEFAULT_BUDGET_USD;
    this.maxPricePerShare = options?.maxPricePerShare ?? 1;
    this.adapter = options?.adapter ?? (this.dryRun ? new MockAdapter() : new RealTradingAdapter());
  }

  async execute(request: BetExecutionRequest): Promise<void> {
    const log = getLogger('bet-exec', {
      aoiID: request.aoiID,
      layerID: request.layerID,
      sessionID: request.sessionID,
    });

    const started = performance.now();
    const executionStartedAt = Date.now();

    const appConfig = getAppConfig();
    const marketsCfg = appConfig.markets.markets;
    const marketId = request.markets[0];

    if (!marketId) {
      log.error('No markets provided for bet execution', 'bet-exec-no-market');
      return;
    }

    const cfgMarket = marketsCfg.find((m) => m.id === marketId || m.slug === marketId);
    if (!cfgMarket) {
      log.error('Market id not found in config', 'bet-exec-missing-config', { marketId } as any);
      return;
    }

    if (!cfgMarket.active) {
      log.warn('Market inactive; skipping execution', 'bet-exec-inactive-market', { marketId } as any);
      return;
    }

    const marketSlug = cfgMarket.slug;

    let markets: NormalizedMarket[];
    try {
      markets = await polymarketClient.getMarketBySlug(marketSlug);
    } catch (err) {
      log.error('Failed to fetch market by slug', 'bet-exec-market-fetch', { error: err, slug: marketSlug } as any);
      return;
    }

    if (markets.length === 0) {
      log.warn('Market slug returned empty list', 'bet-exec-empty-market', { slug: marketSlug } as any);
      return;
    }

    const market = markets[0];

    const outcomeConfig = cfgMarket.outcomes?.default;
    const outcomeShare = (outcomeConfig?.share ?? request.context?.outcome ?? 'YES') as 'YES' | 'NO';
    const side: 'YES' | 'NO' = outcomeShare === 'NO' ? 'NO' : 'YES';

    const budgetUsd =
      outcomeConfig?.highestStake ?? appConfig.markets.defaults.highestStake ?? this.budgetUsd;
    const maxPricePerShare =
      outcomeConfig?.maxBuyPricePerShare ??
      appConfig.markets.defaults.maxBuyPricePerShare ??
      this.maxPricePerShare;

    let result: BetExecutionResult;
    try {
      result = await this.adapter.executeOrder({
        market,
        budgetUsd,
        maxPricePerShare,
        side,
        dryRun: this.dryRun,
      });
    } catch (err) {
      log.error('Order execution failed', 'bet-exec-order-failed', { error: err } as any);
      return;
    }

    const durationMs = performance.now() - started;
    const embed = this.buildExecutionEmbed({
      request,
      market,
      result,
      side,
    });

    await getDiscordInfoService().sendInfoEmbed(embed);

    log.info('Bet execution completed', 'bet-exec-complete', {
      dryRun: this.dryRun,
      totalShares: result.totalShares,
      totalSpent: result.totalSpent,
      fills: result.fills.length,
      durationMs,
    } as any);
  }

  private buildExecutionEmbed(args: {
    request: BetExecutionRequest;
    market: NormalizedMarket;
    result: BetExecutionResult;
    side: 'YES' | 'NO';
  }): DiscordEmbedPayload {
    const { request, market, result, side } = args;
    const lines = result.fills.map((fill) => `${fill.shares.toFixed(2)} shares @ $${fill.price.toFixed(3)} (${fill.subtotal.toFixed(2)})`);
    const durationMs = Math.max(0, result.completedAt - result.startedAt);

    return {
      title: 'Bet Execution Report',
      description: `Session ${request.sessionID} • AOI ${request.aoiID} • Layer ${request.layerID}`,
      fields: [
        { name: 'Market', value: `${market.question}\nSlug: ${market.slug}` },
        { name: 'Side', value: side, inline: true },
        { name: 'Dry Run', value: this.dryRun ? 'true' : 'false', inline: true },
        { name: 'Total Shares', value: result.totalShares.toFixed(2), inline: true },
        { name: 'Total Spent (USD)', value: `$${result.totalSpent.toFixed(2)}`, inline: true },
        { name: 'Avg Price', value: `$${result.averagePrice.toFixed(3)}`, inline: true },
        { name: 'Order Fills', value: lines.length ? lines.join('\n') : 'none' },
        {
          name: 'Timing',
          value: [
            `Start: ${new Date(result.startedAt).toISOString()}`,
            `End: ${new Date(result.completedAt).toISOString()}`,
            `Duration: ${durationMs.toFixed(0)} ms`,
          ].join('\n'),
        },
      ],
      footer: `Markets: ${request.markets.join(', ')}`,
      timestamp: new Date().toISOString(),
    };
  }
}

export function createBetExecutionService(options?: BetExecutionServiceOptions) {
  return new BetExecutionServiceImpl(options);
}

export const defaultBetExecutionService = createBetExecutionService();
