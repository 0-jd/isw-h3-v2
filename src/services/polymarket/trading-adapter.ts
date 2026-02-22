import { Wallet } from '@ethersproject/wallet';
import { ClobClient, OrderType, Side } from '@polymarket/clob-client';
import type { BetExecutionAdapter, BetExecutionResult } from '../bet-execution';
import type { NormalizedMarket } from './schemas';
import { getLogger } from '../../logger';
import { globalBookCacheRegistry } from './book-cache';
import { polymarketWs } from './websocket';

interface EnvCreds {
  privateKey?: string;
  apiKey?: string;
  apiSecret?: string;
  apiPassphrase?: string;
  builderApiKey?: string;
}

function loadCredsFromEnv(): EnvCreds {
  return {
    privateKey: process.env.POLY_PRIVATE_KEY,
    apiKey: process.env.POLY_API_KEY,
    apiSecret: process.env.POLY_API_SECRET,
    apiPassphrase: process.env.POLY_API_PASSPHRASE,
    builderApiKey: process.env.POLY_BUILDER_API_KEY,
  };
}

export class RealTradingAdapter implements BetExecutionAdapter {
  private readonly log = getLogger('poly-trading');
  private readonly creds = loadCredsFromEnv();
  private readonly client: ClobClient | null;

  constructor() {
    if (!this.creds.privateKey || !this.creds.apiKey || !this.creds.apiSecret || !this.creds.apiPassphrase) {
      this.log.warn('Missing Polymarket credentials; falling back to no-op adapter', 'poly-creds-missing');
      this.client = null;
      return;
    }

    const signer = new Wallet(this.creds.privateKey);
    this.client = new ClobClient(
      'https://clob.polymarket.com',
      137,
      signer,
      {
        key: this.creds.apiKey,
        secret: this.creds.apiSecret,
        passphrase: this.creds.apiPassphrase,
      },
      undefined,
      signer.address,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true, // throwOnError
    );

    this.log.info('Initialized Polymarket CLOB client', 'poly-client-init', { addr: signer.address } as any);
  }

  async executeOrder({ market, budgetUsd, maxPricePerShare, side }: { market: NormalizedMarket; budgetUsd: number; maxPricePerShare: number; side: 'YES' | 'NO'; dryRun: boolean }): Promise<BetExecutionResult> {
    if (!this.client) {
      throw new Error('Polymarket client not configured');
    }

    // Resolve asset/token id
    const assetId = market.clobTokenIds?.[side === 'YES' ? 0 : 1];
    if (!assetId) {
      throw new Error('Missing CLOB token id for selected side');
    }

    // Prime and await orderbook cache
    const cache = globalBookCacheRegistry.get(assetId);
    polymarketWs.subscribe(assetId);

    await new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const poll = () => {
        if (cache.ready) return resolve();
        if (Date.now() - started > 2_000) return reject(new Error('Orderbook cache not ready'));
        setTimeout(poll, 50);
      };
      poll();
    });

    const bestAsk = cache.bestAskPrice();
    if (!bestAsk || bestAsk > maxPricePerShare) {
      throw new Error('Best ask exceeds max price or not available');
    }

    const legs = cache.buildSweepOrders(maxPricePerShare, budgetUsd);
    if (!legs.length) {
      throw new Error('No sweepable liquidity under max price');
    }

    const batches: typeof legs[] = [];
    for (let i = 0; i < legs.length; i += 15) batches.push(legs.slice(i, i + 15));

    const fills: BetExecutionResult['fills'] = [];
    const startedAt = Date.now();

    for (const batch of batches) {
      const signedOrders = await Promise.all(
        batch.map((leg) =>
          this.client!.createOrder(
            {
              tokenID: assetId,
              side: Side.BUY,
              price: Number(leg.price.toFixed(4)),
              size: Number(leg.size.toFixed(4)),
            },
            { tickSize: market.orderPriceMinTickSize ?? '0.0001', negRisk: Boolean(market.enableOrderBook) },
          ),
        ),
      );

      const postOrdersPayload = signedOrders.map((order) => ({ order, orderType: OrderType.FAK, owner: this.creds.apiKey!, postOnly: false }));
      const resp = await this.client.postOrders(postOrdersPayload);
      this.log.info('Posted order batch', 'poly-batch-posted', { size: postOrdersPayload.length, resp } as any);

      // record fills optimistically; Polymarket API does not echo fills here, so approximate with requested size
      for (const leg of batch) {
        fills.push({ price: leg.price, shares: leg.size, subtotal: leg.price * leg.size });
      }
    }

    const completedAt = Date.now();
    const totalSpent = fills.reduce((s, f) => s + f.subtotal, 0);
    const totalShares = fills.reduce((s, f) => s + f.shares, 0);
    const averagePrice = totalShares > 0 ? totalSpent / totalShares : 0;

    return {
      totalShares,
      totalSpent,
      averagePrice,
      fills,
      startedAt,
      completedAt,
    };
  }
}
