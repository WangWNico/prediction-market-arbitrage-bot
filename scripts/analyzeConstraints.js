import 'dotenv/config';
import { config } from '../config.js';
import { ArbitrageBot } from '../src/bot.js';
import { matchOutcomes } from '../src/matcher.js';
import { calculateArbitrage } from '../src/arbitrage.js';

async function run() {
    const bot = new ArbitrageBot(config);
    const { polymarketMarkets, kalshiMarkets } = await bot.fetchMarkets();

    const poly = bot.parseOutcomes(polymarketMarkets, 'polymarket');
    const kalshi = bot.parseOutcomes(kalshiMarkets, 'kalshi');
    const matches = matchOutcomes(poly, kalshi, config.matchingThreshold);

    const allSpreads = matches
        .map(match => calculateArbitrage(match))
        .filter(Boolean)
        .sort((a, b) => b.profit - a.profit);

    const aboveMinProfit = allSpreads.filter(o => o.profit >= config.minProfitCents);
    const aboveMinPrice = aboveMinProfit.filter(o => {
        const polyYes = o.polymarketOutcome.yesPrice;
        const polyNo = o.polymarketOutcome.noPrice;
        const kalshiYes = o.kalshiOutcome.yesPrice;
        const kalshiNo = o.kalshiOutcome.noPrice;
        return polyYes > config.minPriceThreshold && polyNo > config.minPriceThreshold && kalshiYes > config.minPriceThreshold && kalshiNo > config.minPriceThreshold;
    });

    console.log('Constraint Analysis');
    console.log(`Matches: ${matches.length}`);
    console.log(`Positive spreads: ${allSpreads.length}`);
    console.log(`Above minProfit (${config.minProfitCents}c): ${aboveMinProfit.length}`);
    console.log(`Tradable after minPrice (${config.minPriceThreshold}c): ${aboveMinPrice.length}`);

    if (allSpreads.length > 0) {
        const best = allSpreads[0];
        console.log(`Best spread: ${best.profit.toFixed(2)}c | ${best.description}`);
    } else {
        console.log('No positive spreads found from current live quotes.');
    }
}

run().catch((e) => {
    console.error('Constraint analysis failed:', e.message);
    process.exit(1);
});
