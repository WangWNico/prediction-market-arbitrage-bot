export class PolymarketClient {
    constructor(config = {}) {
        this.baseUrl = config.baseUrl || 'https://gamma-api.polymarket.com';
        this.privateKey = config.privateKey;
    }

    async getMarketsBySlug(slug) {
        const url = `${this.baseUrl}/events?slug=${encodeURIComponent(slug)}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: { Accept: 'application/json' }
        });

        if (!response.ok) {
            throw new Error(`Polymarket API error (${response.status})`);
        }

        const data = await response.json();
        const events = Array.isArray(data) ? data : [data];
        const event = events[0] || {};
        const markets = Array.isArray(event.markets) ? event.markets : [];

        return markets.map(market => {
            const outcomes = this._normalizeOutcomes(market);
            const rulesText = [market.rules, market.description, event.description].filter(Boolean).join(' ');
            return {
                id: market.id || market.condition_id || market.slug,
                title: market.title || market.question || market.description || market.slug || market.id,
                volume: Number(market.volume || market.volume_num || 0),
                outcomes,
                category: market.category || event.category,
                entityHint: market.question || market.subtitle || market.title,
                rulesText,
                resolutionSource: market.resolution_source || event.resolution_source || event.series,
                startTime: market.start_date_iso || market.start_date || event.start_date,
                endTime: market.end_date_iso || market.end_date || market.expiration_time || event.end_date,
                outcomesCanonical: ['YES', 'NO'],
            };
        }).filter(market => market.outcomes.length >= 2);
    }

    async createOrder(order) {
        // Direct Polymarket order placement requires exchange signing and auth headers.
        // Keep this explicit to avoid accidental live-trading misconfiguration.
        throw new Error(`Polymarket direct order API not implemented. Configure dryRun=true or add signed CLOB integration. Order: ${JSON.stringify(order)}`);
    }

    _normalizeOutcomes(market) {
        if (Array.isArray(market.outcomes) && market.outcomes.length > 0 && typeof market.outcomes[0] === 'object') {
            return market.outcomes.map((outcome, i) => ({
                id: outcome.id || `${market.id || market.slug}-${i}`,
                label: outcome.label || outcome.name || outcome.outcome || `Outcome ${i + 1}`,
                side: outcome.side,
                price: this._normalizeProbability(outcome.price ?? outcome.last_price ?? outcome.probability),
            })).filter(o => Number.isFinite(o.price));
        }

        // Gamma often returns outcomes/prices as JSON strings.
        const labels = this._parseArrayLike(market.outcomes);
        const prices = this._parseArrayLike(market.outcomePrices || market.outcome_prices || market.prices);
        const tokenIds = this._parseArrayLike(market.clobTokenIds || market.clob_token_ids || market.tokenIds);
        if (labels.length >= 2 && prices.length >= 2) {
            return labels.map((label, i) => ({
                id: tokenIds[i] || `${market.id || market.slug}-${i}`,
                label: String(label),
                side: undefined,
                price: this._normalizeProbability(prices[i]),
            })).filter(o => Number.isFinite(o.price));
        }

        // Gamma often includes token-level prices in a tokens array.
        const tokens = Array.isArray(market.tokens) ? market.tokens : [];
        if (tokens.length > 0) {
            return tokens.map((token, i) => ({
                id: token.token_id || token.id || `${market.id || market.slug}-${i}`,
                label: token.outcome || token.name || `Outcome ${i + 1}`,
                side: token.side,
                price: this._normalizeProbability(token.price ?? token.last_price ?? token.probability),
            })).filter(o => Number.isFinite(o.price));
        }

        return [];
    }

    _parseArrayLike(value) {
        if (Array.isArray(value)) return value;
        if (typeof value !== 'string') return [];
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    _normalizeProbability(rawValue) {
        const value = Number(rawValue);
        if (!Number.isFinite(value)) return NaN;
        // Handle APIs that return either [0,1] or [0,100]
        return value > 1 ? value / 100 : value;
    }
}
