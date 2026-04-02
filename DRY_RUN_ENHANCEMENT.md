# Dry Run Enhancement: Realistic P&L Tracking

## Overview

The arbitrage bot now features realistic dry run execution with comprehensive profit/loss tracking across multiple trades. This allows you to validate strategy effectiveness before deploying with real capital.

## Key Features

### 1. **ExecutionSimulator** (`src/simulator.js`)
Simulates realistic order execution with:
- **Slippage modeling**: Configurable price impact (default 0.2%)
- **Volume-based market impact**: Large orders relative to market volume experience greater slippage
- **Transaction fees**: Configurable fee percentage (default 0.1% per side)
- **Partial fills**: Simulates realistic 95-100% fill rates

### 2. **TradeHistory** (`src/tradeHistory.js`)
Accumulates and analyzes completed trades:
- **Win rate calculation**: Percentage of profitable vs. losing trades
- **Profit/loss statistics**: Average wins, average losses, largest gains/losses
- **Strategy effectiveness**: Realized P&L vs. theoretical maximum profit
- **Trade duration tracking**: Time held for each trade

### 3. **JsonLogger** (`src/jsonLogger.js`)
Persists dry run results for analysis:
- **Per-trade details**: Entry/exit prices, slippage, fees, duration, effectiveness
- **Cumulative statistics**: Overall win rate, total P&L, fee totals
- **Session metadata**: Timestamps and session start/end markers
- **File output**: Outputs to `dry-run-results.json` by default

## Configuration

Add to `config.js`:

```javascript
simulationParams: {
  slippagePercent: 0.2,           // 0.2% slippage on fills
  feePercent: 0.1,                // 0.1% fee per side
  volumeImpactFactor: 0.5,        // Orders up to 50% of volume can move price
  fillRateRange: [0.95, 1.0],     // 95-100% fill rate simulation
},
dryRunJsonLogPath: './dry-run-results.json',
```

## Console Output

Dry run mode now displays comprehensive metrics:

```
[PnL] Unrealized: 5.50¢ | Realized: 25.30¢ | Total: 30.80¢
[STATS] 3/5 profitable (60%) | Avg: +15.75¢/-8.20¢ | Total: 25.30¢
```

**Before**: Only shows current unrealized P&L
**After**: Shows unrealized + realized + cumulative stats with win rate

## How It Works

### Trade Entry
1. Bot identifies arbitrage opportunity
2. `ExecutionSimulator` calculates realistic fill prices with slippage
3. Position tracks actual fill prices (not quoted prices)
4. Entry fees are calculated and stored

### Trade Exit
1. Bot closes position at current market prices
2. Simulator again applies slippage to exit prices
3. Realized P&L calculated: `(exit price - entry price - total fees) × contracts`
4. Trade recorded to `TradeHistory` with:
   - Realized profit/loss
   - Total fees paid
   - Strategy effectiveness ratio
   - Duration held

### Results Export
On bot shutdown:
- Final statistics and all trades written to JSON file
- Summary printed to console
- Sample output:
```json
{
  "sessionStart": "2026-03-24T14:30:00.000Z",
  "trades": [
    {
      "id": 1,
      "strategy": "STRATEGY_1",
      "outcome": "NCAA Championship",
      "realizedPnL": 8.45,
      "totalFees": 2.15,
      "effectiveness": 0.85,
      "durationSeconds": 127
    }
  ],
  "finalStats": {
    "totalTrades": 3,
    "winRate": 66.67,
    "totalRealizedPnL": 25.30,
    "averageWin": 15.75,
    "averageLoss": -8.20
  }
}
```

## Example Workflow

```bash
# 1. Enable dry run in config.js
dryRun: true

# 2. Start bot
npm start

# 3. Watch dry run execute trades
[PnL] Unrealized: 0.00¢ | Realized: 0.00¢ | Total: 0.00¢
[TOP 2 OPPORTUNITIES BY PROFIT...]

[EXECUTE] NCAA Championship: Buy YES...
   [DRY RUN] polymarket BUY 25 contracts @ 40.25¢ (Quote: 40.00¢, Slippage: 62.50bps, Fee: 2.53¢)
   [DRY RUN] kalshi BUY 28 contracts @ 34.92¢ (Quote: 35.00¢, Slippage: -22.86bps, Fee: 0.98¢)

[EXITING] NCAA Championship (held 45s) - Executing SELL orders...
[SOLD] Position closed successfully.

# 4. Check results
cat dry-run-results.json

[DRY RUN RESULTS] Saved to ./dry-run-results.json
Final Stats: 1 trades | 100% win rate | 8.45¢ total P&L
```

## Testing

Comprehensive unit tests included:

```bash
npm test
```

**Test suites:**
- `simulator.test.js` (11 tests): Slippage, fees, volume impact, partial fills
- `tradeHistory.test.js` (10 tests): Trade recording, statistics, P&L calculations
- `bot.test.js`: Integration with position tracking and exit scenarios

## Use Cases

1. **Strategy Validation**: Run 100+ simulated trades to validate profitability
2. **Configuration Tuning**: Adjust `minProfitCents`, `tradingMode`, `matchingThreshold` and observe impact
3. **Market Analysis**: Analyze realized vs. theoretical P&L to find ideal entry/exit timing
4. **Slippage Testing**: Adjust `simulationParams` to model different market conditions

## Advanced: Interpreting Effectiveness

The "effectiveness ratio" measures how much of the theoretical maximum profit you captured:

$$\text{Effectiveness} = \frac{\text{Realized P&L}}{\text{Theoretical Max Profit}}$$

- **100%**: Perfect execution at theoretical best prices
- **50%**: All fees consumed half the potential profit
- **<0%**: Exited at worse prices, realizing loss despite positive arbitrage

This helps identify whether arbitrage opportunities are real or if fees/slippage eliminate profitability.

## Next Steps (Future Enhancements)

- [ ] Order rejection simulation (2-5% failed orders)
- [ ] Cross-exchange timing mismatch modeling
- [ ] Partial fill scenarios and fill priority modeling
- [ ] Volume-weighted average fill price (VWAP) modeling
- [ ] Historical backtesting against market data
