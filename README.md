# Prediction Market Arbitrage Bot

Educational JavaScript bot for scanning synthetic arbitrage opportunities between Polymarket and Kalshi.

## Disclaimer

Not financial advice. Educational use only.

## Current Status

- Dry-run simulation is fully supported (default mode).
- The bot can fetch and analyze live market data from both exchanges.
- Direct live order placement is not implemented yet in the exchange clients, so live trading is currently not supported out of the box.

## What This Bot Does

The bot looks for synthetic arbitrage where opposite legs across exchanges sum to less than 100 cents.

Example:
- Buy YES on platform A at 42c
- Buy NO on platform B at 57c
- Total cost: 99c
- Theoretical spread: 1c

It continuously:
- fetches market data from both venues,
- matches equivalent outcomes,
- computes candidate arbitrage spreads,
- filters opportunities by configurable constraints,
- simulates execution and exits in dry-run mode.

## Key Features

- Canonical market matching with rule-aware compatibility checks.
- Opportunity ranking by volume and spread.
- Configurable guardrails: min profit, min price threshold, max hold time, stop loss, take profit.
- Realistic dry-run simulation:
   - slippage,
   - fee modeling,
   - volume impact,
   - partial fills.
- Position lifecycle tracking with entry/exit PnL.
- Trade history stats (win rate, average win/loss, total realized PnL).
- JSON logging for full session results.

## Requirements

- Node.js 18+
- npm

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create env file:

```bash
cp .env.example .env
```

PowerShell alternative:

```powershell
Copy-Item .env.example .env
```

3. Edit config in `config.js`.

Dry run does not require credentials, but you can set these for future live integration:

```env
POLYMARKET_PRIVATE_KEY=your_private_key_here
KALSHI_API_KEY=your_api_key_here
KALSHI_API_SECRET=your_api_secret_here
```

## Run

```bash
npm start
```

Watch mode:

```bash
npm run dev
```

Run tests:

```bash
npm test
```

## Utility Scripts

Run a connectivity and parsing smoke test:

```bash
node scripts/liveSmokeTest.js
```

Analyze filter constraints on current quotes:

```bash
node scripts/analyzeConstraints.js
```

## Configuration Reference

Main options in `config.js`:

| Option | Description | Default |
|---|---|---|
| `polymarketUrl` | Polymarket event URL | NCAA tournament example |
| `kalshiUrl` | Kalshi market URL | NCAA tournament example |
| `pollIntervalSeconds` | Poll interval | `5` |
| `minProfitCents` | Minimum profit threshold | `0.01` |
| `tradingMode` | `YOLO` or `CONSERVATIVE` | `YOLO` |
| `tradeAmountCents` | Fixed trade amount in `CONSERVATIVE` mode | `100` |
| `matchingThreshold` | Canonical match threshold (0-1) | `0.7` |
| `dryRun` | Use simulation mode | `true` |
| `topNOpportunities` | Number of opportunities to display | `5` |
| `verboseTerminal` | Show diagnostics | `true` |
| `minPriceThreshold` | Skip outcomes priced at or below this value (cents) | `2` |
| `takeProfitCents` | Exit position when unrealized PnL is above this | `0` (disabled) |
| `stopLossCents` | Exit position when unrealized PnL is below negative of this | `0` (disabled) |
| `maxHoldSeconds` | Time-based exit in seconds | `20` |
| `dryRunJsonLogPath` | Session output JSON path | `./dry-run-results.json` |

Simulation parameters:

| Option | Description | Default |
|---|---|---|
| `simulationParams.slippagePercent` | Fill slippage percent | `0` |
| `simulationParams.feePercent` | Fee percent per side | `0` |
| `simulationParams.volumeImpactFactor` | Impact sensitivity to volume | `0.5` |
| `simulationParams.fillRateRange` | Partial fill range | `[1.0, 1.0]` |

## Dry-Run Output

The bot prints:
- current unrealized and realized PnL,
- scan and filtering diagnostics,
- top opportunities,
- entry/exit execution simulation details,
- cumulative trade stats.

At shutdown, it writes JSON output (default: `dry-run-results.json`) containing:
- session metadata,
- per-trade details,
- final aggregate stats.

## Project Structure

```text
prediction-market-arbitrage-bot/
├── config.js
├── DRY_RUN_ENHANCEMENT.md
├── dry-run-results.json
├── scripts/
│   ├── analyzeConstraints.js
│   └── liveSmokeTest.js
├── src/
│   ├── arbitrage.js
│   ├── bot.js
│   ├── index.js
│   ├── jsonLogger.js
│   ├── marketCanonicalizer.js
│   ├── matcher.js
│   ├── simulator.js
│   ├── tradeHistory.js
│   └── clients/
│       ├── kalshiClient.js
│       └── polymarketClient.js
└── test/
```

## Limitations

- Live order placement methods currently throw not-implemented errors in client adapters.
- Exchange fees, liquidity constraints, and execution latency can materially affect real-world performance.
- This project is for research and education, not production trading.

## License

MIT
