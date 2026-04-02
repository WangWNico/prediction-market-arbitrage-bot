import { jest } from '@jest/globals';
import { PolymarketClient } from '../src/clients/polymarketClient.js';
import { KalshiClient } from '../src/clients/kalshiClient.js';

describe('Direct API clients', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    test('PolymarketClient fetches prices and normalizes JSON-encoded outcomes/prices', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ([
                {
                    markets: [
                        {
                            id: 'poly-market-1',
                            volume: 12345,
                            outcomes: '["YES","NO"]',
                            outcomePrices: '["0.42","0.58"]',
                            clobTokenIds: '["yes-token","no-token"]'
                        }
                    ]
                }
            ])
        });

        const client = new PolymarketClient({ baseUrl: 'https://gamma-api.polymarket.com' });
        const markets = await client.getMarketsBySlug('test-event');

        expect(global.fetch).toHaveBeenCalledWith(
            'https://gamma-api.polymarket.com/events?slug=test-event',
            expect.objectContaining({ method: 'GET' })
        );
        expect(markets).toHaveLength(1);
        expect(markets[0].outcomes).toHaveLength(2);
        expect(markets[0].outcomes[0]).toMatchObject({
            id: 'yes-token',
            label: 'YES',
            price: 0.42,
        });
        expect(markets[0].outcomes[1]).toMatchObject({
            id: 'no-token',
            label: 'NO',
            price: 0.58,
        });
    });

    test('KalshiClient fetches prices using query fallbacks and normalizes cents', async () => {
        global.fetch = jest.fn()
            // /events/{ticker}
            .mockResolvedValueOnce({ ok: false, status: 404 })
            // /markets?event_ticker={ticker}
            .mockResolvedValueOnce({ ok: true, json: async () => ({ markets: [] }) })
            // /markets?series_ticker={ticker}
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    markets: [
                        {
                            ticker: 'KXTEST-1',
                            title: 'Candidate A',
                            yes_ask: 47,
                            no_ask: 53,
                            volume: 1000,
                        }
                    ]
                })
            });

        const client = new KalshiClient({ baseUrl: 'https://api.elections.kalshi.com/trade-api/v2' });
        const markets = await client.getMarketsBySlug('KXTEST');

        expect(global.fetch).toHaveBeenCalledTimes(3);
        expect(global.fetch).toHaveBeenNthCalledWith(
            1,
            'https://api.elections.kalshi.com/trade-api/v2/events/KXTEST',
            expect.objectContaining({ method: 'GET' })
        );
        expect(global.fetch).toHaveBeenNthCalledWith(
            2,
            'https://api.elections.kalshi.com/trade-api/v2/markets?event_ticker=KXTEST&limit=200',
            expect.objectContaining({ method: 'GET' })
        );
        expect(global.fetch).toHaveBeenNthCalledWith(
            3,
            'https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=KXTEST&limit=200',
            expect.objectContaining({ method: 'GET' })
        );

        expect(markets).toHaveLength(1);
        expect(markets[0].outcomes).toHaveLength(2);
        expect(markets[0].outcomes[0]).toMatchObject({
            label: 'Candidate A',
            side: 'YES',
            price: 0.47,
        });
        expect(markets[0].outcomes[1]).toMatchObject({
            label: 'Not Candidate A',
            side: 'NO',
            price: 0.53,
        });
    });
});
