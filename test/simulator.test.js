/**
 * Unit tests for ExecutionSimulator
 */

import { ExecutionSimulator } from '../src/simulator.js';

describe('ExecutionSimulator', () => {
    let simulator;

    beforeEach(() => {
        simulator = new ExecutionSimulator({
            slippagePercent: 0.2,
            feePercent: 0.1,
            volumeImpactFactor: 0.5,
            fillRateRange: [0.95, 1.0]
        });
    });

    describe('simulateOrderFill', () => {
        test('should apply positive slippage on buy orders', () => {
            // Large order relative to volume should show slippage
            const result = simulator.simulateOrderFill('polymarket', 50, 1000, 'buy', 10000);
            
            expect(result.filledPrice).toBeGreaterThan(50); // Price should increase on buy
            expect(result.filledAmount).toBeLessThanOrEqual(1000);
            expect(result.filledAmount).toBeGreaterThanOrEqual(950);
            expect(result.success).not.toBeDefined(); // No success field
        });

        test('should apply negative slippage on sell orders', () => {
            // Large order relative to volume should show slippage
            const result = simulator.simulateOrderFill('polymarket', 50, 1000, 'sell', 10000);
            
            expect(result.filledPrice).toBeLessThan(50); // Price should decrease on sell
            expect(result.filledAmount).toBeLessThanOrEqual(1000);
        });

        test('should calculate fees correctly', () => {
            const result = simulator.simulateOrderFill('polymarket', 100, 50, 'buy', 0);
            
            // Fee = (filledPrice * filledAmount) * (feePercent / 100)
            const expectedBaseCost = result.filledPrice * result.filledAmount;
            const expectedFee = expectedBaseCost * 0.001; // 0.1%
            
            expect(result.fee).toBeCloseTo(expectedFee, 0);
            expect(result.totalCost).toBeCloseTo(expectedBaseCost + result.fee, 0);
        });

        test('should model volume impact correctly', () => {
            // Large order relative to volume should have more slippage
            const smallOrder = simulator.simulateOrderFill('polymarket', 50, 10, 'buy', 100000);
            const largeOrder = simulator.simulateOrderFill('polymarket', 50, 5000, 'buy', 100000);
            
            expect(Math.abs(largeOrder.filledPrice - 50)).toBeGreaterThan(
                Math.abs(smallOrder.filledPrice - 50)
            );
        });

        test('should simulate partial fills within configured range', () => {
            const results = [];
            for (let i = 0; i < 10; i++) {
                const result = simulator.simulateOrderFill('polymarket', 50, 100, 'buy', 100000);
                results.push(result.filledAmount);
            }
            
            const minFill = Math.min(...results);
            const maxFill = Math.max(...results);
            
            expect(minFill).toBeGreaterThanOrEqual(95); // 95% fill rate minimum
            expect(maxFill).toBeLessThanOrEqual(100); // 100% fill rate maximum
        });

        test('should return properly formatted result object', () => {
            const result = simulator.simulateOrderFill('kalshi', 75, 200, 'buy', 500000);
            
            expect(result).toHaveProperty('filledAmount');
            expect(result).toHaveProperty('filledPrice');
            expect(result).toHaveProperty('baseCost');
            expect(result).toHaveProperty('fee');
            expect(result).toHaveProperty('totalCost');
            expect(result).toHaveProperty('slippage');
            expect(result).toHaveProperty('slippageInCents');
            expect(result).toHaveProperty('fillRate');
            expect(result).toHaveProperty('platform');
            expect(result).toHaveProperty('side');
            expect(result).toHaveProperty('quotePrice');
        });

        test('should handle zero volume edge case', () => {
            const result = simulator.simulateOrderFill('polymarket', 50, 100, 'buy', 0);
            
            // With zero volume, should still apply base slippage
            expect(result.filledPrice).not.toBe(50);
            expect(result.fee).toBeGreaterThan(0);
        });

        test('should calculate slippage in basis points correctly', () => {
            const result = simulator.simulateOrderFill('polymarket', 100, 50, 'buy', 1000000);
            
            // Slippage should be in basis points * 100 (so 0.2 = 0.002%)
            expect(result.slippage).toBeLessThan(20); // Less than 0.2% for this small order
            expect(result.slippage).toBeGreaterThanOrEqual(0);
        });
    });

    describe('configuration', () => {
        test('should use custom slippage percent', () => {
            const customSim = new ExecutionSimulator({ slippagePercent: 1.0 });
            const result = customSim.simulateOrderFill('polymarket', 50, 100, 'buy', 0);
            
            expect(result.slippage).toBeGreaterThan(0);
        });

        test('should use custom fee percent', () => {
            const customSim = new ExecutionSimulator({ feePercent: 0.5 });
            const result = customSim.simulateOrderFill('polymarket', 100, 100, 'buy', 0);
            
            // Higher fee should result in higher totalCost
            expect(result.fee).toBeGreaterThan(0.5); // At least 0.5% of base cost
        });

        test('should use custom fill rate range', () => {
            const customSim = new ExecutionSimulator({ fillRateRange: [0.5, 0.6] });
            const results = [];
            for (let i = 0; i < 20; i++) {
                const result = customSim.simulateOrderFill('polymarket', 50, 100, 'buy', 0);
                results.push(result.filledAmount);
            }
            
            const minFill = Math.min(...results);
            const maxFill = Math.max(...results);
            
            expect(minFill).toBeGreaterThanOrEqual(50);
            expect(maxFill).toBeLessThanOrEqual(60);
        });
    });
});
