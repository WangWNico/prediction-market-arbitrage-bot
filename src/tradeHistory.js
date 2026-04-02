/**
 * TradeHistory - Accumulates and analyzes simulated/executed trades
 * Tracks: win rate, P&L statistics, strategy effectiveness
 */

export class TradeHistory {
    constructor() {
        this.trades = []; // Array of completed trade records
        this.openPosition = null; // Current open position for correlation
    }

    /**
     * Record a completed trade (entry + exit)
     * @param {object} trade - Trade data: entryTime, exitTime, entryPrice, exitPrice, 
     *                         entryPlatform, exitPlatform, contracts, realizedPnL, 
     *                         strategy, theoreticalMaxProfit, totalFees
     */
    recordTrade(trade) {
        const duration = (trade.exitTime - trade.entryTime) / 1000; // seconds
        
        const recorded = {
            id: this.trades.length + 1,
            entryTime: trade.entryTime,
            exitTime: trade.exitTime,
            durationSeconds: Math.round(duration),
            entryPrice: trade.entryPrice,
            exitPrice: trade.exitPrice,
            contracts: trade.contracts,
            entryNotional: Math.round((trade.entryPrice * trade.contracts) * 100) / 100,
            realizedPnL: Math.round(trade.realizedPnL * 100) / 100,
            totalFees: Math.round(trade.totalFees * 100) / 100,
            strategy: trade.strategy, // e.g., 'STRATEGY_1', 'STRATEGY_2'
            outcome: trade.outcome,
            theoreticalMaxProfit: trade.theoreticalMaxProfit,
            effectiveness: trade.theoreticalMaxProfit > 0 
                ? (trade.realizedPnL / trade.theoreticalMaxProfit)
                : 0,
            percentGain: (trade.entryPrice * trade.contracts) > 0
                ? Math.round(((trade.realizedPnL / (trade.entryPrice * trade.contracts)) * 100) * 100) / 100
                : 0,
            isProfitable: trade.realizedPnL > 0
        };
        
        this.trades.push(recorded);
        return recorded;
    }

    /**
     * Get comprehensive statistics across all trades
     * @returns {object} Stats object with win rates, averages, totals
     */
    getStatistics() {
        if (this.trades.length === 0) {
            return {
                totalTrades: 0,
                profitableTrades: 0,
                losingTrades: 0,
                winRate: 0,
                totalRealizedPnL: 0,
                totalFees: 0,
                netPnL: 0,
                averageWin: 0,
                averageLoss: 0,
                largestWin: 0,
                largestLoss: 0,
                averageDuration: 0,
                averageEffectiveness: 0,
                medianEffectiveness: 0,
                percentGain: 0,
                netPercentGain: 0
            };
        }

        const profitable = this.trades.filter(t => t.isProfitable);
        const losing = this.trades.filter(t => !t.isProfitable);
        const totalPnL = this.trades.reduce((sum, t) => sum + t.realizedPnL, 0);
        const totalFees = this.trades.reduce((sum, t) => sum + t.totalFees, 0);
        const totalEntryNotional = this.trades.reduce((sum, t) => sum + (t.entryNotional || 0), 0);

        const avgWin = profitable.length > 0 
            ? profitable.reduce((sum, t) => sum + t.realizedPnL, 0) / profitable.length
            : 0;
        const avgLoss = losing.length > 0 
            ? losing.reduce((sum, t) => sum + t.realizedPnL, 0) / losing.length
            : 0;

        const effectivenessRatios = this.trades.map(t => t.effectiveness);
        effectivenessRatios.sort((a, b) => a - b);
        const medianIdx = Math.floor(effectivenessRatios.length / 2);
        const medianEffectiveness = effectivenessRatios.length % 2 === 0
            ? (effectivenessRatios[medianIdx - 1] + effectivenessRatios[medianIdx]) / 2
            : effectivenessRatios[medianIdx];

        const avgDuration = this.trades.reduce((sum, t) => sum + t.durationSeconds, 0) / this.trades.length;
        const avgEffectiveness = effectivenessRatios.reduce((a, b) => a + b, 0) / effectivenessRatios.length;

        return {
            totalTrades: this.trades.length,
            profitableTrades: profitable.length,
            losingTrades: losing.length,
            winRate: Math.round((profitable.length / this.trades.length) * 10000) / 100, // percentage
            totalRealizedPnL: Math.round(totalPnL * 100) / 100,
            totalFees: Math.round(totalFees * 100) / 100,
            netPnL: Math.round((totalPnL - totalFees) * 100) / 100,
            percentGain: totalEntryNotional > 0
                ? Math.round(((totalPnL / totalEntryNotional) * 100) * 100) / 100
                : 0,
            netPercentGain: totalEntryNotional > 0
                ? Math.round((((totalPnL - totalFees) / totalEntryNotional) * 100) * 100) / 100
                : 0,
            averageWin: Math.round(avgWin * 100) / 100,
            averageLoss: Math.round(avgLoss * 100) / 100,
            largestWin: Math.round(Math.max(...this.trades.map(t => t.realizedPnL)) * 100) / 100,
            largestLoss: Math.round(Math.min(...this.trades.map(t => t.realizedPnL)) * 100) / 100,
            averageDuration: Math.round(avgDuration),
            averageEffectiveness: Math.round(avgEffectiveness * 10000) / 100, // percentage
            medianEffectiveness: Math.round(medianEffectiveness * 10000) / 100
        };
    }

    /**
     * Export trades and statistics as JSON-serializable object
     * @returns {object} Exportable session data
     */
    exportJSON() {
        return {
            trades: this.trades,
            statistics: this.getStatistics(),
            exportedAt: new Date().toISOString()
        };
    }

    /**
     * Clear history (for new session)
     */
    clear() {
        this.trades = [];
        this.openPosition = null;
    }
}
