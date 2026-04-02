/**
 * Unit tests for TradeHistory
 */

import { TradeHistory } from '../src/tradeHistory.js';

describe('TradeHistory', () => {
    let history;

    beforeEach(() => {
        history = new TradeHistory();
    });

    describe('recordTrade', () => {
        test('should record a profitable trade', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 5000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 100,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test Outcome',
                theoreticalMaxProfit: 150
            };

            const recorded = history.recordTrade(trade);

            expect(recorded.id).toBe(1);
            expect(recorded.durationSeconds).toBe(4);
            expect(recorded.realizedPnL).toBe(100);
            expect(recorded.isProfitable).toBe(true);
            expect(recorded.effectiveness).toBe(100 / 150);
            expect(recorded.percentGain).toBeCloseTo(25, 2); // 100 / (40*10) * 100
        });

        test('should record a losing trade', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 6000,
                entryPrice: 50,
                exitPrice: 45,
                contracts: 20,
                realizedPnL: -50,
                totalFees: 2,
                strategy: 'STRATEGY_2',
                outcome: 'Test Outcome 2',
                theoreticalMaxProfit: 100
            };

            const recorded = history.recordTrade(trade);

            expect(recorded.isProfitable).toBe(false);
            expect(recorded.realizedPnL).toBe(-50);
        });

        test('should increment trade ID sequentially', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 2000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 100,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test',
                theoreticalMaxProfit: 150
            };

            const record1 = history.recordTrade(trade);
            const record2 = history.recordTrade(trade);
            const record3 = history.recordTrade(trade);

            expect(record1.id).toBe(1);
            expect(record2.id).toBe(2);
            expect(record3.id).toBe(3);
        });

        test('should calculate effectiveness ratio correctly', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 2000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 75,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test',
                theoreticalMaxProfit: 150
            };

            const recorded = history.recordTrade(trade);

            expect(recorded.effectiveness).toBeCloseTo(75 / 150, 4);
        });
    });

    describe('getStatistics', () => {
        test('should return zero stats for empty history', () => {
            const stats = history.getStatistics();

            expect(stats.totalTrades).toBe(0);
            expect(stats.profitableTrades).toBe(0);
            expect(stats.losingTrades).toBe(0);
            expect(stats.winRate).toBe(0);
            expect(stats.totalRealizedPnL).toBe(0);
            expect(stats.percentGain).toBe(0);
            expect(stats.netPercentGain).toBe(0);
        });

        test('should calculate win rate correctly', () => {
            const profitableTrade = {
                entryTime: 1000,
                exitTime: 2000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 100,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test 1',
                theoreticalMaxProfit: 150
            };

            const losingTrade = {
                entryTime: 2000,
                exitTime: 3000,
                entryPrice: 50,
                exitPrice: 45,
                contracts: 10,
                realizedPnL: -50,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test 2',
                theoreticalMaxProfit: 100
            };

            history.recordTrade(profitableTrade);
            history.recordTrade(losingTrade);

            const stats = history.getStatistics();

            expect(stats.totalTrades).toBe(2);
            expect(stats.profitableTrades).toBe(1);
            expect(stats.losingTrades).toBe(1);
            expect(stats.winRate).toBeCloseTo(50, 1);
        });

        test('should calculate average win and loss correctly', () => {
            const trades = [
                {
                    entryTime: 1000,
                    exitTime: 2000,
                    entryPrice: 40,
                    exitPrice: 50,
                    contracts: 10,
                    realizedPnL: 100,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 1',
                    theoreticalMaxProfit: 150
                },
                {
                    entryTime: 2000,
                    exitTime: 3000,
                    entryPrice: 50,
                    exitPrice: 60,
                    contracts: 10,
                    realizedPnL: 50,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 2',
                    theoreticalMaxProfit: 100
                },
                {
                    entryTime: 3000,
                    exitTime: 4000,
                    entryPrice: 50,
                    exitPrice: 40,
                    contracts: 10,
                    realizedPnL: -30,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 3',
                    theoreticalMaxProfit: 100
                }
            ];

            trades.forEach(t => history.recordTrade(t));

            const stats = history.getStatistics();

            expect(stats.averageWin).toBeCloseTo((100 + 50) / 2, 2);
            expect(stats.averageLoss).toBeCloseTo(-30, 2);
        });

        test('should calculate largest win and loss', () => {
            const trades = [
                {
                    entryTime: 1000,
                    exitTime: 2000,
                    entryPrice: 40,
                    exitPrice: 50,
                    contracts: 10,
                    realizedPnL: 200,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 1',
                    theoreticalMaxProfit: 250
                },
                {
                    entryTime: 2000,
                    exitTime: 3000,
                    entryPrice: 50,
                    exitPrice: 40,
                    contracts: 10,
                    realizedPnL: -100,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 2',
                    theoreticalMaxProfit: 100
                }
            ];

            trades.forEach(t => history.recordTrade(t));

            const stats = history.getStatistics();

            expect(stats.largestWin).toBe(200);
            expect(stats.largestLoss).toBe(-100);
        });

        test('should calculate total realized P&L and fees', () => {
            const trades = [
                {
                    entryTime: 1000,
                    exitTime: 2000,
                    entryPrice: 40,
                    exitPrice: 50,
                    contracts: 10,
                    realizedPnL: 100,
                    totalFees: 10,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 1',
                    theoreticalMaxProfit: 150
                },
                {
                    entryTime: 2000,
                    exitTime: 3000,
                    entryPrice: 50,
                    exitPrice: 55,
                    contracts: 10,
                    realizedPnL: 50,
                    totalFees: 5,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 2',
                    theoreticalMaxProfit: 100
                }
            ];

            trades.forEach(t => history.recordTrade(t));

            const stats = history.getStatistics();

            expect(stats.totalRealizedPnL).toBe(150);
            expect(stats.totalFees).toBe(15);
            expect(stats.netPnL).toBe(135);
            expect(stats.percentGain).toBeCloseTo(16.67, 2); // 150 / (400+500) * 100
            expect(stats.netPercentGain).toBeCloseTo(15, 2); // 135 / 900 * 100
        });

        test('should calculate average duration', () => {
            const trades = [
                {
                    entryTime: 1000,
                    exitTime: 11000, // 10 seconds
                    entryPrice: 40,
                    exitPrice: 50,
                    contracts: 10,
                    realizedPnL: 100,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 1',
                    theoreticalMaxProfit: 150
                },
                {
                    entryTime: 2000,
                    exitTime: 22000, // 20 seconds
                    entryPrice: 50,
                    exitPrice: 55,
                    contracts: 10,
                    realizedPnL: 50,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 2',
                    theoreticalMaxProfit: 100
                }
            ];

            trades.forEach(t => history.recordTrade(t));

            const stats = history.getStatistics();

            expect(stats.averageDuration).toBe(15); // Average of 10 and 20
        });

        test('should calculate average and median effectiveness', () => {
            const trades = [
                {
                    entryTime: 1000,
                    exitTime: 2000,
                    entryPrice: 40,
                    exitPrice: 50,
                    contracts: 10,
                    realizedPnL: 100,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 1',
                    theoreticalMaxProfit: 100 // 100% effectiveness
                },
                {
                    entryTime: 2000,
                    exitTime: 3000,
                    entryPrice: 50,
                    exitPrice: 55,
                    contracts: 10,
                    realizedPnL: 50,
                    totalFees: 0,
                    strategy: 'STRATEGY_1',
                    outcome: 'Test 2',
                    theoreticalMaxProfit: 100 // 50% effectiveness
                }
            ];

            trades.forEach(t => history.recordTrade(t));

            const stats = history.getStatistics();

            expect(stats.averageEffectiveness).toBeCloseTo(75, 2);
            expect(stats.medianEffectiveness).toBeCloseTo(75, 2);
        });
    });

    describe('exportJSON', () => {
        test('should export trades and statistics as JSON', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 2000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 100,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test',
                theoreticalMaxProfit: 150
            };

            history.recordTrade(trade);

            const exported = history.exportJSON();

            expect(exported).toHaveProperty('trades');
            expect(exported).toHaveProperty('statistics');
            expect(exported).toHaveProperty('exportedAt');
            expect(exported.trades.length).toBe(1);
            expect(exported.statistics.totalTrades).toBe(1);
        });
    });

    describe('clear', () => {
        test('should clear all trades', () => {
            const trade = {
                entryTime: 1000,
                exitTime: 2000,
                entryPrice: 40,
                exitPrice: 50,
                contracts: 10,
                realizedPnL: 100,
                totalFees: 5,
                strategy: 'STRATEGY_1',
                outcome: 'Test',
                theoreticalMaxProfit: 150
            };

            history.recordTrade(trade);
            expect(history.trades.length).toBe(1);

            history.clear();
            expect(history.trades.length).toBe(0);

            const stats = history.getStatistics();
            expect(stats.totalTrades).toBe(0);
        });
    });
});
