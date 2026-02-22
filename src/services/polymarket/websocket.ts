import WebSocket from 'ws';
import { getLogger } from '../../logger';
import { BookCache, globalBookCacheRegistry } from './book-cache';

const WS_URL = 'wss://ws-subscriptions-clob.polymarket.com/ws/';
const HEARTBEAT_MS = 15_000;
const MAX_BACKOFF_MS = 10_000;

type SnapshotMessage = {
  type: 'market';
  asks: Array<{ price: string; size: string }>;
  bids: Array<{ price: string; size: string }>;
};

type PriceChangeMessage = {
  type: 'price_changes';
  price_changes: Array<{ asset_id: string; price: string; size: string; side: 'SELL' | 'BUY'; best_ask?: string | null; best_bid?: string | null }>;
};

export class PolymarketWs {
  private ws: WebSocket | null = null;
  private backoffMs = 250;
  private readonly log = getLogger('poly-ws');
  private readonly assets = new Set<string>();
  private heartbeat?: NodeJS.Timeout;

  subscribe(assetId: string) {
    this.assets.add(assetId);
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.connect();
      return;
    }
    this.sendSubscribe(assetId);
  }

  private connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    this.ws = new WebSocket(WS_URL);

    this.ws.on('open', () => {
      this.log.info('WebSocket connected', 'poly-ws-open', { assets: [...this.assets] } as any);
      this.backoffMs = 250;
      this.assets.forEach((a) => this.sendSubscribe(a));
      this.startHeartbeat();
    });

    this.ws.on('message', (data) => {
      this.handleMessage(data.toString());
    });

    this.ws.on('close', () => {
      this.log.warn('WebSocket closed, will reconnect', 'poly-ws-close', { backoffMs: this.backoffMs } as any);
      this.stopHeartbeat();
      setTimeout(() => this.connect(), this.backoffMs);
      this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
    });

    this.ws.on('error', (err) => {
      this.log.error('WebSocket error', 'poly-ws-error', {
        error: err,
        sendDiscordWebhook: true,
        comment: 'WebSocket connection error - check network and Polymarket API status',
        meta: { wsUrl: WS_URL },
      } as any);
    });
  }

  private sendSubscribe(assetId: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const payload = { type: 'market', assets_ids: [assetId] } as any;
    this.ws.send(JSON.stringify(payload));
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        try {
          this.ws.ping();
        } catch (err) {
          this.log.warn('WebSocket ping failed', 'poly-ws-ping', { error: err } as any);
        }
      }
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = undefined;
  }

  private handleMessage(raw: string) {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      this.log.warn('Failed to parse WS message', 'poly-ws-parse', { raw } as any);
      return;
    }

    if (msg.type === 'market') {
      this.handleSnapshot(msg as SnapshotMessage);
    } else if (msg.type === 'price_changes') {
      this.handlePriceChanges(msg as PriceChangeMessage);
    }
  }

  private handleSnapshot(msg: SnapshotMessage) {
    for (const assetId of this.assets) {
      const cache = globalBookCacheRegistry.get(assetId);
      cache.applyBookSnapshot({ asks: msg.asks, bids: msg.bids });
    }
  }

  private handlePriceChanges(msg: PriceChangeMessage) {
    for (const assetId of this.assets) {
      const cache = globalBookCacheRegistry.get(assetId);
      cache.applyPriceChanges(msg);
    }
  }
}

export const polymarketWs = new PolymarketWs();
