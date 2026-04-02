import { matchOutcomes } from './matcher.js';
import { findArbitrageOpportunities, getBestOpportunity } from './arbitrage.js';
import { ExecutionSimulator } from './simulator.js';
import { TradeHistory } from './tradeHistory.js';
import { JsonLogger } from './jsonLogger.js';
import { PolymarketClient } from './clients/polymarketClient.js';
import { KalshiClient } from './clients/kalshiClient.js';

export class ArbitrageBot {
    constructor(config) {
        this.config = config;
        this.polymarket = new PolymarketClient({
            privateKey: config.polymarketPrivateKey,
            baseUrl: config.polymarketApiBaseUrl,
        });
        this.kalshi = new KalshiClient({
            apiKey: config.kalshiApiKey,
            apiSecret: config.kalshiApiSecret,
            baseUrl: config.kalshiApiBaseUrl,
        });
        
        this.currentPosition = null;
        this.simulator = new ExecutionSimulator(config.simulationParams);
        this.tradeHistory = new TradeHistory();
        this.jsonLogger = new JsonLogger(config.dryRunJsonLogPath);
    }

    extractMarketId(url, platform) {
        if (platform === 'polymarket') {
            const cleanUrl = String(url || '').split('#')[0].split('?')[0];
            const match = cleanUrl.match(/event\/([^/?]+)/);
            return match ? match[1] : null;
        } else {
            // Kalshi URLs usually look like /markets/<eventTicker>/<...>/<marketTicker>
            const eventMatch = url.match(/\/markets\/([^/]+)/i);
            if (eventMatch?.[1]) return eventMatch[1].toUpperCase();

            // Fallback: use the final segment if URL format differs.
            const parts = url.split('/').filter(Boolean);
            return parts[parts.length - 1]?.toUpperCase() || null;
        }
    }

    async fetchMarkets() {
        const polymarketId = this.extractMarketId(this.config.polymarketUrl, 'polymarket');
        const kalshiId = this.extractMarketId(this.config.kalshiUrl, 'kalshi');

        const [polymarketMarkets, kalshiMarkets] = await Promise.all([
            this.polymarket.getMarketsBySlug(polymarketId),
            this.kalshi.getMarketsBySlug(kalshiId)
        ]);

        return { polymarketMarkets, kalshiMarkets };
    }

    parseOutcomes(markets, platform) {
        return markets
            .filter(m => m.outcomes && m.outcomes.length >= 2)
            .map(market => {
                // Kalshi uses different labeling: outcomes[0] = team/positive, outcomes[1] = "Not X"/negative
                // Polymarket uses: outcomes with explicit YES/NO labels or side field
                let yesOutcome, noOutcome;
                
                if (platform === 'kalshi') {
                    // For Kalshi: assume outcomes[0] = YES (positive outcome), outcomes[1] = NO (negative outcome)
                    // Kalshi doesn't use "YES"/"NO" labels, it uses team names and "Not X"
                    yesOutcome = market.outcomes[0];
                    noOutcome = market.outcomes[1];
                } else {
                    // For Polymarket: try to match by label or side field
                    yesOutcome = market.outcomes.find(o => o.label.toLowerCase().includes('yes') || o.side?.toLowerCase() === 'yes');
                    noOutcome = market.outcomes.find(o => o.label.toLowerCase().includes('no') || o.side?.toLowerCase() === 'no');
                    
                    // Fallback if not found: use array order
                    if (!yesOutcome) yesOutcome = market.outcomes[0];
                    if (!noOutcome) noOutcome = market.outcomes[1];
                }

                // Use 2 decimal precision for cents (e.g. 44.50) to capture sub-cent arb
                const yesPrice = Number((yesOutcome.price * 100).toFixed(2));
                const noPrice = Number((noOutcome.price * 100).toFixed(2));

                return {
                    title: market.title || yesOutcome.label,
                    marketId: market.id,
                    yesId: yesOutcome.id,
                    noId: noOutcome.id,
                    yesPrice,
                    noPrice,
                    platform,
                    volume: market.volume || 0,
                    // Canonical matching metadata
                    category: market.category,
                    entityType: market.entityType,
                    entityId: market.entityId,
                    metric: market.metric,
                    relation: market.relation,
                    threshold: market.threshold,
                    unit: market.unit,
                    startTime: market.startTime,
                    endTime: market.endTime,
                    resolutionSource: market.resolutionSource,
                    rulesText: market.rulesText,
                    entityHint: market.entityHint,
                    outcomesCanonical: market.outcomesCanonical || ['YES', 'NO'],
                };
            });
    }

    async executeTrade(platform, marketId, outcomeId, side, contracts, quotePrice = 0, dailyVolume = 0) {
        if (this.config.dryRun) {
            // Use simulator for realistic execution
            const fill = this.simulator.simulateOrderFill(platform, quotePrice, contracts, side, dailyVolume);
            console.log(`   [DRY RUN] ${platform} ${side.toUpperCase()} ${fill.filledAmount} contracts @ ${fill.filledPrice.toFixed(2)}¢ (Quote: ${quotePrice.toFixed(2)}¢, Slippage: ${fill.slippage.toFixed(2)}bps, Fee: ${fill.fee.toFixed(2)}¢)`);
            return { 
                success: true, 
                orderId: 'dry-run-' + Date.now(),
                fill: fill
            };
        }

        const client = platform === 'polymarket' ? this.polymarket : this.kalshi;
        try {
            const order = await client.createOrder({
                marketId,
                outcomeId,
                side: side.toLowerCase(), // 'buy' or 'sell'
                amount: contracts,
                type: 'market'
            });
            return { success: true, orderId: order.id };
        } catch (error) {
            console.error(`   [ERROR] ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    async executeArbitrage(opportunity) {
        console.log(`\n[EXECUTE] ${opportunity.outcome}: ${opportunity.description} | Profit: ${opportunity.profit.toFixed(2)}¢`);

        const tradeAmountCents = this.config.tradingMode === 'YOLO' ? 1000 : this.config.tradeAmountCents;

        // Calculate contract amount based on price (contracts = tradeAmountCents / priceInCents)
        const polyPrice = opportunity.polymarketSide === 'YES' ? opportunity.polymarketOutcome.yesPrice : opportunity.polymarketOutcome.noPrice;
        const kalshiPrice = opportunity.kalshiSide === 'YES' ? opportunity.kalshiOutcome.yesPrice : opportunity.kalshiOutcome.noPrice;

        const polyContracts = Math.floor(tradeAmountCents / (polyPrice || 1));
        const kalshiContracts = Math.floor(tradeAmountCents / (kalshiPrice || 1));

        const polyOutcomeId = opportunity.polymarketSide === 'YES' ? opportunity.polymarketOutcome.yesId : opportunity.polymarketOutcome.noId;
        const kalshiOutcomeId = opportunity.kalshiSide === 'YES' ? opportunity.kalshiOutcome.yesId : opportunity.kalshiOutcome.noId;

        const [polyTrade, kalshiTrade] = await Promise.all([
            this.executeTrade('polymarket', opportunity.polymarketOutcome.marketId, polyOutcomeId, 'buy', polyContracts, polyPrice, opportunity.polymarketOutcome.volume),
            this.executeTrade('kalshi', opportunity.kalshiOutcome.marketId, kalshiOutcomeId, 'buy', kalshiContracts, kalshiPrice, opportunity.kalshiOutcome.volume)
        ]);


        if (polyTrade.success && kalshiTrade.success) {
            // Get actual fill data (with slippage for dry run)
            const polyFill = this.config.dryRun ? polyTrade.fill : null;
            const kalshiFill = this.config.dryRun ? kalshiTrade.fill : null;
            const hedgedContracts = this.config.dryRun
                ? Math.min(polyFill.filledAmount, kalshiFill.filledAmount)
                : Math.min(polyContracts, kalshiContracts);
            const lockedResolutionPnL = hedgedContracts * opportunity.profit;

            // Track the position with entry details and shares
            this.currentPosition = {
                opportunity,
                polymarketOrderId: polyTrade.orderId,
                kalshiOrderId: kalshiTrade.orderId,
                shares: {
                    polymarket: this.config.dryRun ? polyFill.filledAmount : polyContracts,
                    kalshi: this.config.dryRun ? kalshiFill.filledAmount : kalshiContracts
                },
                outcomeIds: {
                    polymarket: polyOutcomeId,
                    kalshi: kalshiOutcomeId
                },
                entryPrices: {
                    polymarket: polyPrice,
                    kalshi: kalshiPrice
                },
                actualEntryPrices: this.config.dryRun ? {
                    polymarket: polyFill.filledPrice,
                    kalshi: kalshiFill.filledPrice
                } : {
                    polymarket: polyPrice,
                    kalshi: kalshiPrice
                },
                hedgedContracts,
                lockedResolutionPnL,
                totalEntryFees: this.config.dryRun ? 
                    (polyFill.fee + kalshiFill.fee) : 0,
                entryTime: Date.now()
            };

            console.log(`[POSITION] Hedged contracts: ${hedgedContracts} | Locked @ resolution: ${lockedResolutionPnL.toFixed(2)}¢`);

            return true;
        }
        console.log('[ERROR] Trade execution failed\n');
        return false;
    }

    calculateCurrentPnL(polymarketOutcomes, kalshiOutcomes) {
        if (!this.currentPosition) return 0;

        // Find current prices for the position
        const polyNow = polymarketOutcomes.find(o => o.marketId === this.currentPosition.opportunity.polymarketOutcome.marketId);
        const kalshiNow = kalshiOutcomes.find(o => o.marketId === this.currentPosition.opportunity.kalshiOutcome.marketId);

        if (!polyNow || !kalshiNow) return 0;

        // Identify which price we need (YES or NO)
        const polySide = this.currentPosition.opportunity.polymarketSide;
        const kalshiSide = this.currentPosition.opportunity.kalshiSide;

        const polyCurrentPrice = polySide === 'YES' ? polyNow.yesPrice : polyNow.noPrice;
        const kalshiCurrentPrice = kalshiSide === 'YES' ? kalshiNow.yesPrice : kalshiNow.noPrice;

        // Value = Shares * Current Price
        const polyValue = this.currentPosition.shares.polymarket * polyCurrentPrice;
        const kalshiValue = this.currentPosition.shares.kalshi * kalshiCurrentPrice;

        // Cost = Shares * Entry Price
        const polyCost = this.currentPosition.shares.polymarket * this.currentPosition.entryPrices.polymarket;
        const kalshiCost = this.currentPosition.shares.kalshi * this.currentPosition.entryPrices.kalshi;

        return (polyValue + kalshiValue) - (polyCost + kalshiCost);
    }

    shouldExitPosition(opportunities, currentUnrealizedPnL = 0) {
        if (!this.currentPosition) return false;

        const heldSeconds = Math.round((Date.now() - this.currentPosition.entryTime) / 1000);

        if ((this.config.takeProfitCents || 0) > 0 && currentUnrealizedPnL >= this.config.takeProfitCents) {
            console.log(`[TAKE PROFIT] Unrealized PnL ${currentUnrealizedPnL.toFixed(2)}¢ >= ${this.config.takeProfitCents.toFixed(2)}¢`);
            return true;
        }

        if ((this.config.stopLossCents || 0) > 0 && currentUnrealizedPnL <= -this.config.stopLossCents) {
            console.log(`[STOP LOSS] Unrealized PnL ${currentUnrealizedPnL.toFixed(2)}¢ <= -${this.config.stopLossCents.toFixed(2)}¢`);
            return true;
        }

        if ((this.config.maxHoldSeconds || 0) > 0 && heldSeconds >= this.config.maxHoldSeconds) {
            console.log(`[TIME EXIT] Held ${heldSeconds}s >= maxHoldSeconds ${this.config.maxHoldSeconds}s`);
            return true;
        }

        // Exit if current opportunity is gone or unprofitable
        const currentOpp = opportunities.find(opp => opp.outcome === this.currentPosition.opportunity.outcome);
        if (!currentOpp || currentOpp.profit < this.config.minProfitCents) return true;

        // Exit if a BETTER opportunity exists (Rotation)
        const bestOpp = getBestOpportunity(opportunities);
        if (bestOpp && bestOpp.profit > currentOpp.profit) {
            console.log(`[ROTATION] Found better opportunity: ${bestOpp.outcome} (${bestOpp.profit.toFixed(2)}¢) > ${currentOpp.outcome} (${currentOpp.profit.toFixed(2)}¢)`);
            return true;
        }

        return false;
    }

    async exitPosition(polymarketOutcomes = [], kalshiOutcomes = []) {
        if (!this.currentPosition) return;
        const heldTime = Math.round((Date.now() - this.currentPosition.entryTime) / 1000);
        console.log(`\n[EXITING] ${this.currentPosition.opportunity.outcome} (held ${heldTime}s) - Executing SELL orders...`);

        const { outcomeIds, shares, opportunity } = this.currentPosition;

        // Use freshest prices at exit time; fallback to entry snapshot if unavailable.
        const polyNow = polymarketOutcomes.find(o => o.marketId === opportunity.polymarketOutcome.marketId);
        const kalshiNow = kalshiOutcomes.find(o => o.marketId === opportunity.kalshiOutcome.marketId);
        const polyCurrentPrice = this.currentPosition.opportunity.polymarketSide === 'YES'
            ? (polyNow?.yesPrice ?? opportunity.polymarketOutcome.yesPrice)
            : (polyNow?.noPrice ?? opportunity.polymarketOutcome.noPrice);
        const kalshiCurrentPrice = this.currentPosition.opportunity.kalshiSide === 'YES'
            ? (kalshiNow?.yesPrice ?? opportunity.kalshiOutcome.yesPrice)
            : (kalshiNow?.noPrice ?? opportunity.kalshiOutcome.noPrice);

        const [polyExit, kalshiExit] = await Promise.all([
            this.executeTrade('polymarket', opportunity.polymarketOutcome.marketId, outcomeIds.polymarket, 'sell', shares.polymarket, polyCurrentPrice, opportunity.polymarketOutcome.volume),
            this.executeTrade('kalshi', opportunity.kalshiOutcome.marketId, outcomeIds.kalshi, 'sell', shares.kalshi, kalshiCurrentPrice, opportunity.kalshiOutcome.volume)
        ]);

        if (polyExit.success && kalshiExit.success) {
            // Record trade if in dry run mode
            if (this.config.dryRun) {
                const polyExitFill = polyExit.fill;
                const kalshiExitFill = kalshiExit.fill;
                
                const totalExitFees = polyExitFill.fee + kalshiExitFill.fee;
                const polyRealizedPnL = (polyExitFill.filledPrice - this.currentPosition.actualEntryPrices.polymarket) * shares.polymarket;
                const kalshiRealizedPnL = (kalshiExitFill.filledPrice - this.currentPosition.actualEntryPrices.kalshi) * shares.kalshi;
                const realizedPnL = polyRealizedPnL + kalshiRealizedPnL - this.currentPosition.totalEntryFees - totalExitFees;

                const theoreticalMaxProfit = this.currentPosition.opportunity.profit * (shares.polymarket + shares.kalshi) / 2;

                this.tradeHistory.recordTrade({
                    entryTime: this.currentPosition.entryTime,
                    exitTime: Date.now(),
                    entryPrice: (this.currentPosition.actualEntryPrices.polymarket + this.currentPosition.actualEntryPrices.kalshi) / 2,
                    exitPrice: (polyExitFill.filledPrice + kalshiExitFill.filledPrice) / 2,
                    contracts: shares.polymarket + shares.kalshi,
                    realizedPnL: realizedPnL,
                    totalFees: this.currentPosition.totalEntryFees + totalExitFees,
                    strategy: this.currentPosition.opportunity.type,
                    outcome: this.currentPosition.opportunity.outcome,
                    theoreticalMaxProfit: theoreticalMaxProfit
                });
            }

            console.log(`[SOLD] Position closed successfully.\n`);
            this.currentPosition = null;
        } else {
            console.log(`[ERROR] Failed to close position fully. Check logs.\n`);
            // Force clear for now, but in production we'd need manual intervention
            this.currentPosition = null;
        }
    }

    _getStatsLine() {
        const stats = this.tradeHistory.getStatistics();
        if (stats.totalTrades === 0) return '';
        return `[STATS] ${stats.profitableTrades}/${stats.totalTrades} profitable (${stats.winRate.toFixed(1)}%) | Avg: +${stats.averageWin.toFixed(2)}¢/-${Math.abs(stats.averageLoss).toFixed(2)}¢ | Total: ${stats.totalRealizedPnL.toFixed(2)}¢ (${stats.percentGain.toFixed(2)}%)`;
    }

    async poll() {
        try {
            const { polymarketMarkets, kalshiMarkets } = await this.fetchMarkets();
            const polymarketOutcomes = this.parseOutcomes(polymarketMarkets, 'polymarket');
            const kalshiOutcomes = this.parseOutcomes(kalshiMarkets, 'kalshi');
            const matches = matchOutcomes(polymarketOutcomes, kalshiOutcomes, this.config.matchingThreshold);

            const candidateOpportunities = findArbitrageOpportunities(matches, 0)
                .map(opp => ({
                    ...opp,
                    totalVolume: (opp.polymarketOutcome.volume || 0) + (opp.kalshiOutcome.volume || 0)
                }))
                .sort((a, b) => b.totalVolume - a.totalVolume);

            const minProfitOpportunities = candidateOpportunities
                .filter(opp => opp.profit >= this.config.minProfitCents);

            const allOpportunities = minProfitOpportunities
                .filter(opp => {
                    // Skip markets where either side has a price at or below the threshold
                    const polyYes = opp.polymarketOutcome.yesPrice;
                    const polyNo = opp.polymarketOutcome.noPrice;
                    const kalshiYes = opp.kalshiOutcome.yesPrice;
                    const kalshiNo = opp.kalshiOutcome.noPrice;

                    return polyYes > this.config.minPriceThreshold &&
                        polyNo > this.config.minPriceThreshold &&
                        kalshiYes > this.config.minPriceThreshold &&
                        kalshiNo > this.config.minPriceThreshold;
                })
                .sort((a, b) => b.totalVolume - a.totalVolume); // First rank by volume

            // Then take top N and re-sort by profit
            const topOpportunities = allOpportunities
                .slice(0, this.config.topNOpportunities)
                .sort((a, b) => b.profit - a.profit);

            // Calculate current unrealized PnL
            const currentPnL = this.calculateCurrentPnL(polymarketOutcomes, kalshiOutcomes);
            const realizedPnL = this.tradeHistory.getStatistics().totalRealizedPnL;
            console.log(`[PnL] Unrealized: ${currentPnL.toFixed(2)}¢ | Realized: ${realizedPnL.toFixed(2)}¢ | Total: ${(currentPnL + realizedPnL).toFixed(2)}¢`);
            if (this.currentPosition?.hedgedContracts > 0) {
                console.log(`[PnL @ RESOLUTION] Hedged: ${this.currentPosition.hedgedContracts} contracts | Locked spread: ${this.currentPosition.lockedResolutionPnL.toFixed(2)}¢`);
            }

            if (this.config.verboseTerminal) {
                console.log(`[SCAN] Markets: Poly ${polymarketMarkets.length}, Kalshi ${kalshiMarkets.length} | Outcomes: Poly ${polymarketOutcomes.length}, Kalshi ${kalshiOutcomes.length} | Matches: ${matches.length}`);
                console.log(`[FILTER] Positive spreads: ${candidateOpportunities.length} | Above minProfit(${this.config.minProfitCents}¢): ${minProfitOpportunities.length} | Tradable after minPrice(${this.config.minPriceThreshold}¢): ${allOpportunities.length}`);

                if (candidateOpportunities.length > 0) {
                    const topCandidates = candidateOpportunities
                        .slice(0, this.config.topNOpportunities)
                        .sort((a, b) => b.profit - a.profit);

                    console.log(`[TOP ${topCandidates.length} CANDIDATE TRADES (BEFORE FILTERS)]`);
                    topCandidates.forEach((opp, i) => {
                        console.log(`  ${i + 1}. ${opp.outcome}: ${opp.description} | Profit: ${opp.profit.toFixed(2)}¢ | Vol: $${(opp.totalVolume || 0).toLocaleString()}`);
                    });
                }
            }
            
            const statsLine = this._getStatsLine();
            if (statsLine) console.log(statsLine);

            if (topOpportunities.length > 0) {
                console.log(`[TOP ${topOpportunities.length} OPPORTUNITIES BY PROFIT (FROM TOP VOLUME MARKETS)]`);
                topOpportunities.forEach((opp, i) => {
                    console.log(`  ${i + 1}. ${opp.outcome}: ${opp.description} | Profit: ${opp.profit.toFixed(2)}¢ | Vol: $${(opp.totalVolume || 0).toLocaleString()}`);
                });
                console.log('');
            }

            if (this.shouldExitPosition(topOpportunities, currentPnL)) {
                await this.exitPosition(polymarketOutcomes, kalshiOutcomes);
            }
            if (!this.currentPosition && topOpportunities.length > 0) {
                await this.executeArbitrage(getBestOpportunity(topOpportunities));
            }
        } catch (error) {
            console.error('[ERROR]', error.message);
            console.error(error.stack);
        }
    }

    async start() {
        console.log(`[BOT STARTED] Polling every ${this.config.pollIntervalSeconds}s | Min profit: ${this.config.minProfitCents}¢ | Mode: ${this.config.tradingMode} | Dry run: ${this.config.dryRun ? 'YES' : 'NO'}\n`);
        await this.poll();
        this.pollInterval = setInterval(async () => {
            console.log(`[${new Date().toLocaleTimeString()}]`);
            await this.poll();
        }, this.config.pollIntervalSeconds * 1000);
    }

    stop() {
        if (this.pollInterval) clearInterval(this.pollInterval);
        
        // Save dry run results if applicable
        if (this.config.dryRun) {
            const stats = this.tradeHistory.getStatistics();
            this.jsonLogger.setFinalStats(stats);
            this.jsonLogger.writeFile();
            console.log(`\n[DRY RUN RESULTS] Saved to ${this.config.dryRunJsonLogPath}`);
            console.log(`Final Stats: ${stats.totalTrades} trades | ${stats.winRate.toFixed(1)}% win rate | ${stats.totalRealizedPnL.toFixed(2)}¢ total P&L`);
        }
        
        console.log('\n[BOT STOPPED]');
    }
}
