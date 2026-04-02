export class KalshiClient {
    constructor(config = {}) {
        this.baseUrl = config.baseUrl || 'https://api.elections.kalshi.com/trade-api/v2';
        this.apiKey = config.apiKey;
        this.apiSecret = config.apiSecret;
    }

    async getMarketsBySlug(eventTicker) {
        const markets = await this._fetchMarketsByEventTicker(eventTicker);
        const tradableMarkets = markets.filter(market => this._isTradableMarket(market));
        return tradableMarkets.map(market => this._normalizeMarket(market)).filter(m => m.outcomes.length >= 2);
    }

    async createOrder(order) {
        // Direct Kalshi order placement requires signed headers (timestamp + HMAC signature).
        throw new Error(`Kalshi direct order API not implemented. Configure dryRun=true or add signed trading API integration. Order: ${JSON.stringify(order)}`);
    }

    async _fetchMarketsByEventTicker(eventTicker) {
        const baseUrls = this._getCandidateBaseUrls();
        const errors = [];

        for (const baseUrl of baseUrls) {
            const eventUrl = `${baseUrl}/events/${encodeURIComponent(eventTicker)}`;
            const eventResponse = await fetch(eventUrl, {
                method: 'GET',
                headers: { Accept: 'application/json' }
            });

            if (eventResponse.ok) {
                const eventData = await eventResponse.json();
                const markets = eventData?.event?.markets || eventData?.markets;
                if (Array.isArray(markets) && markets.length > 0) return markets;
            } else {
                errors.push(`${baseUrl}/events -> ${eventResponse.status}`);
            }

            // Fallback query variants used across Kalshi API versions.
            const queryKeys = ['event_ticker', 'series_ticker', 'ticker'];
            for (const key of queryKeys) {
                const marketsUrl = `${baseUrl}/markets?${key}=${encodeURIComponent(eventTicker)}&limit=200`;
                const marketsResponse = await fetch(marketsUrl, {
                    method: 'GET',
                    headers: { Accept: 'application/json' }
                });

                if (marketsResponse.ok) {
                    const marketData = await marketsResponse.json();
                    const markets = marketData?.markets || [];
                    if (Array.isArray(markets) && markets.length > 0) return markets;
                } else {
                    errors.push(`${baseUrl}/markets?${key}= -> ${marketsResponse.status}`);
                }
            }

            // If caller passed a market ticker (often contains a dash), fetch it directly.
            const directMarketUrl = `${baseUrl}/markets/${encodeURIComponent(eventTicker)}`;
            const directMarketResponse = await fetch(directMarketUrl, {
                method: 'GET',
                headers: { Accept: 'application/json' }
            });

            if (directMarketResponse.ok) {
                const directMarketData = await directMarketResponse.json();
                const market = directMarketData?.market || directMarketData;
                if (market && (market.id || market.ticker)) return [market];
            } else {
                errors.push(`${baseUrl}/markets/{ticker} -> ${directMarketResponse.status}`);
            }
        }

        const details = errors.length > 0 ? ` Tried: ${errors.join(', ')}` : '';
        throw new Error(`Kalshi API error (unable to fetch market data).${details}`);
    }

    _getCandidateBaseUrls() {
        const preferred = this.baseUrl?.replace(/\/+$/, '');
        const fallbacks = [
            'https://api.elections.kalshi.com/trade-api/v2',
            'https://trading-api.kalshi.com/trade-api/v2'
        ];

        return [preferred, ...fallbacks].filter((url, index, all) => url && all.indexOf(url) === index);
    }

    _isTradableMarket(market) {
        // If status is provided, skip obviously non-tradable markets.
        if (typeof market?.status === 'string') {
            const status = market.status.toLowerCase();
            if (['finalized', 'settled', 'closed', 'expired'].includes(status)) return false;
        }

        // Preserve market when status is missing/unknown to avoid over-filtering.
        return true;
    }

    _normalizeMarket(market) {
        const yesPrice = this._normalizeCents(
            market.yes_ask ??
            market.yes_bid ??
            market.yes_price ??
            market.yes_ask_dollars ??
            market.yes_bid_dollars ??
            market.last_price ??
            market.last_price_dollars
        );
        let noPrice = this._normalizeCents(
            market.no_ask ??
            market.no_bid ??
            market.no_price ??
            market.no_ask_dollars ??
            market.no_bid_dollars
        );

        if (!Number.isFinite(noPrice) && Number.isFinite(yesPrice)) {
            noPrice = 1 - yesPrice;
        }

        const title = market.title || market.subtitle || market.ticker || 'Outcome';
        const ticker = market.ticker || market.id;
        const rulesText = [market.rules_primary, market.rules_secondary, market.early_close_condition].filter(Boolean).join(' ');

        return {
            id: market.id || ticker,
            title,
            volume: Number(market.volume || market.volume_fp || market.dollar_volume || 0),
            category: market.category,
            entityHint: market.yes_sub_title || market.subtitle || title,
            rulesText,
            resolutionSource: market.settlement_source || market.expiration_value,
            startTime: market.open_time,
            endTime: market.expiration_time || market.close_time,
            outcomesCanonical: ['YES', 'NO'],
            outcomes: [
                {
                    id: `${ticker}-YES`,
                    label: title,
                    side: 'YES',
                    price: yesPrice,
                },
                {
                    id: `${ticker}-NO`,
                    label: `Not ${title}`,
                    side: 'NO',
                    price: noPrice,
                }
            ].filter(o => Number.isFinite(o.price))
        };
    }

    _normalizeCents(rawValue) {
        const value = Number(rawValue);
        if (!Number.isFinite(value)) return NaN;
        if (value > 1) return value / 100;
        return value;
    }
}
