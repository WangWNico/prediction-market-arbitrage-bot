/**
 * ExecutionSimulator - Simulates realistic order execution for dry runs
 * Models: slippage, fees, market impact, partial fills
 */

export class ExecutionSimulator {
    constructor(config = {}) {
        this.slippagePercent = Number.isFinite(config.slippagePercent) ? config.slippagePercent : 0.2; // 0.2% default
        this.feePercent = Number.isFinite(config.feePercent) ? config.feePercent : 0.1; // 0.1% per side
        this.volumeImpactFactor = Number.isFinite(config.volumeImpactFactor) ? config.volumeImpactFactor : 0.5; // orders up to 50% of volume move price
        this.fillRateRange = Array.isArray(config.fillRateRange) ? config.fillRateRange : [0.95, 1.0]; // 95-100% fill rate
    }

    /**
     * Calculate slippage based on order size relative to market volume
     * Larger orders relative to volume = higher slippage
     * @param {number} orderAmount - Amount in cents
     * @param {number} dailyVolume - Daily volume in cents (0 if unknown)
     * @returns {number} Slippage percentage (e.g., 0.002 = 0.2%)
     */
    _calculateSlippage(orderAmount, dailyVolume) {
        if (dailyVolume === 0) return this.slippagePercent / 100;
        
        const volumeRatio = orderAmount / dailyVolume;
        // Impact scales with ratio: if order is 1% of volume, impact is 1% of max slippage
        const volumeImpact = Math.min(volumeRatio * this.volumeImpactFactor, 1) * (this.slippagePercent / 100);
        
        return volumeImpact;
    }

    /**
     * Calculate total fees (both sides if applicable)
     * @param {number} filledPrice - Price in cents
     * @param {number} filledAmount - Contracts filled
     * @param {string} side - 'buy' or 'sell'
     * @returns {number} Fee in cents
     */
    _calculateFee(filledPrice, filledAmount, side) {
        const totalSpent = filledPrice * filledAmount;
        const fee = (totalSpent * (this.feePercent / 100));
        return fee;
    }

    /**
     * Generate fill rate for simulating partial fills
     * @returns {number} Percentage of order filled (0.95 - 1.0)
     */
    _generateFillRate() {
        const [min, max] = this.fillRateRange;
        return min + Math.random() * (max - min);
    }

    /**
     * Simulate a realistic order fill
     * @param {string} platform - 'polymarket' or 'kalshi'
     * @param {number} quotePrice - Quoted price in cents
     * @param {number} contracts - Number of contracts
     * @param {string} side - 'buy' or 'sell'
     * @param {number} dailyVolume - Daily volume in cents (optional)
     * @returns {object} { filledAmount, filledPrice, totalCost, slippage, fee, impact }
     */
    simulateOrderFill(platform, quotePrice, contracts, side, dailyVolume = 0) {
        // Calculate slippage impact
        const orderSizeInCents = quotePrice * contracts;
        const slippagePercent = this._calculateSlippage(orderSizeInCents, dailyVolume);
        
        // Apply slippage direction: buy moves price up, sell moves price down
        const priceDirection = side === 'buy' ? 1 : -1;
        const filledPrice = quotePrice * (1 + priceDirection * slippagePercent);
        
        // Simulate partial fill
        const fillRate = this._generateFillRate();
        const filledAmount = Math.floor(contracts * fillRate);
        
        // Calculate actual cost with fees
        const baseCost = filledPrice * filledAmount;
        const fee = this._calculateFee(filledPrice, filledAmount, side);
        const totalCost = baseCost + fee;
        
        return {
            filledAmount,
            filledPrice: Math.round(filledPrice * 100) / 100, // 2 decimal places
            baseCost: Math.round(baseCost * 100) / 100,
            fee: Math.round(fee * 100) / 100,
            totalCost: Math.round(totalCost * 100) / 100,
            slippage: Math.round(slippagePercent * 10000) / 100, // In basis points * 100
            slippageInCents: Math.round((filledPrice - quotePrice) * filledAmount * 100) / 100,
            fillRate: Math.round(fillRate * 10000) / 100, // Percentage
            platform,
            side,
            quotePrice
        };
    }
}
