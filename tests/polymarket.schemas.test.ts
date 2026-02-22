import { describe, it, expect } from 'vitest';
import { normalizeMarketList, normalizeEvent } from '../src/services/polymarket/schemas';

describe('polymarket normalizers', () => {
  it('normalizes market numeric strings and json arrays', () => {
    const raw = [
      {
        id: '1',
        question: 'Test market',
        conditionId: '0xabc',
        slug: 'test-market',
        outcomes: '["Yes","No"]',
        outcomePrices: '["0.42","0.58"]',
        clobTokenIds: '["tokenA","tokenB"]',
        umaResolutionStatuses: '[]',
        volume: '123.45',
        active: true,
        closed: false,
        bestAsk: '0.44',
        bestBid: '0.43',
        enableOrderBook: true,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-02T00:00:00Z',
      },
    ];

    const [normalized] = normalizeMarketList(raw);

    expect(normalized.outcomes).toEqual(['Yes', 'No']);
    expect(normalized.outcomePrices).toEqual([0.42, 0.58]);
    expect(normalized.volume).toBeCloseTo(123.45);
    expect(normalized.bestAsk).toBeCloseTo(0.44);
    expect(normalized.enableOrderBook).toBe(true);
  });

  it('normalizes nested event and markets', () => {
    const rawEvent = {
      id: 'evt1',
      ticker: 'ticker-1',
      slug: 'event-slug',
      title: 'Sample Event',
      description: 'desc',
      resolutionSource: '',
      startDate: '2025-01-01T00:00:00Z',
      creationDate: '2025-01-01T00:00:00Z',
      endDate: '2025-12-31T00:00:00Z',
      liquidity: '1000',
      volume: '2000.5',
      openInterest: 5,
      updatedAt: '2025-02-01T00:00:00Z',
      markets: [
        {
          id: '1',
          question: 'Test market',
          conditionId: '0xabc',
          slug: 'test-market',
          outcomes: ['Yes', 'No'],
          outcomePrices: ['0.1', 0.9],
          volume: '10',
          active: true,
          closed: false,
          enableOrderBook: true,
          createdAt: '2025-01-01T00:00:00Z',
          updatedAt: '2025-01-02T00:00:00Z',
        },
      ],
    };

    const normalized = normalizeEvent(rawEvent);

    expect(normalized.markets[0].outcomePrices).toEqual([0.1, 0.9]);
    expect(normalized.liquidity).toBe(1000);
    expect(normalized.volume).toBeCloseTo(2000.5);
    expect(normalized.openInterest).toBe(5);
  });
});
