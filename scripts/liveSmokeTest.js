import 'dotenv/config';
import { config } from '../config.js';
import { PolymarketClient } from '../src/clients/polymarketClient.js';
import { KalshiClient } from '../src/clients/kalshiClient.js';
import { ArbitrageBot } from '../src/bot.js';

async function run() {
    const bot = new ArbitrageBot(config);

    const polySlug = bot.extractMarketId(config.polymarketUrl, 'polymarket');
    const kalshiTicker = bot.extractMarketId(config.kalshiUrl, 'kalshi');

    const polyClient = new PolymarketClient({
        baseUrl: config.polymarketApiBaseUrl,
        privateKey: config.polymarketPrivateKey,
    });
    const kalshiClient = new KalshiClient({
        baseUrl: config.kalshiApiBaseUrl,
        apiKey: config.kalshiApiKey,
        apiSecret: config.kalshiApiSecret,
    });

    const polyMarkets = await polyClient.getMarketsBySlug(polySlug);
    const kalshiMarkets = await kalshiClient.getMarketsBySlug(kalshiTicker);

    const polyOutcomes = bot.parseOutcomes(polyMarkets, 'polymarket');
    const kalshiOutcomes = bot.parseOutcomes(kalshiMarkets, 'kalshi');

    console.log('SMOKE TEST OK');
    console.log(`Polymarket slug: ${polySlug} | markets: ${polyMarkets.length} | outcomes: ${polyOutcomes.length}`);
    console.log(`Kalshi ticker: ${kalshiTicker} | markets: ${kalshiMarkets.length} | outcomes: ${kalshiOutcomes.length}`);

    console.log('\n--- Sample Polymarket outcomes ---');
    polyOutcomes.slice(0, 5).forEach((o, i) => {
        console.log(`${i + 1}. ${o.title} | YES ${o.yesPrice}c | NO ${o.noPrice}c`);
    });

    console.log('\n--- Sample Kalshi outcomes ---');
    kalshiOutcomes.slice(0, 5).forEach((o, i) => {
        console.log(`${i + 1}. ${o.title} | YES ${o.yesPrice}c | NO ${o.noPrice}c`);
    });
}

run().catch((error) => {
    console.error('SMOKE TEST FAILED');
    console.error(error.message);
    process.exit(1);
});
