// Configuration for the arbitrage bot
export const config = {
  // Market URLs to monitor
  polymarketUrl: 'https://polymarket.com/event/2026-ncaa-tournament-winner',
  kalshiUrl: 'https://kalshi.com/markets/kxmarmad/college-basketball-champion/kxmarmad-26',

  // Polling interval in seconds
  pollIntervalSeconds: 5,

  // Minimum profit margin in cents to execute trade
  minProfitCents: 0.01,

  // Trading mode: 'YOLO' (all-in) or 'CONSERVATIVE' (fixed amount)
  tradingMode: 'YOLO',

  // If CONSERVATIVE mode, amount to trade per opportunity (in cents)
  tradeAmountCents: 100,

  // API credentials (set via environment variables)
  polymarketPrivateKey: process.env.POLYMARKET_PRIVATE_KEY,
  kalshiApiKey: process.env.KALSHI_API_KEY,
  kalshiApiSecret: process.env.KALSHI_API_SECRET,

  // Direct API base URLs (override via env for sandbox/staging)
  polymarketApiBaseUrl: process.env.POLYMARKET_API_BASE_URL || 'https://gamma-api.polymarket.com',
  kalshiApiBaseUrl: process.env.KALSHI_API_BASE_URL || 'https://api.elections.kalshi.com/trade-api/v2',

  // Fuzzy matching threshold (0-1, higher = stricter matching)
  matchingThreshold: 0.7,

  // Enable dry run mode (no actual trades)
  dryRun: true,

  // Number of top opportunities to show
  topNOpportunities: 5,

  // Show verbose scan diagnostics in terminal output
  verboseTerminal: true,

  // Minimum price threshold - skip markets where YES or NO is <= this value (in cents)
  minPriceThreshold: 2,

  // Exit controls (cents)
  // If unrealized PnL reaches this value, close the position and realize gains.
  takeProfitCents: 0,

  // If unrealized PnL drops below negative of this value, close to limit losses.
  stopLossCents: 0,

  // Safety timeout for stale positions (seconds). 0 disables time-based exit.
  maxHoldSeconds: 20,

  // Simulation parameters for dry run execution realism
  simulationParams: {
    // Slippage percentage when executing trades (0.2 = 0.2% slippage)
    slippagePercent: 0,

    // Fee percentage per trade (0.1 = 0.1% fee, charged per side)
    feePercent: 0,

    // Volume impact factor (0.5 = orders up to 50% of daily volume can move price)
    volumeImpactFactor: 0.5,

    // Range of order fill rate (simulate partial fills)
    // Orders fill between min and max percentage of requested amount
    fillRateRange: [1.0, 1.0],
  },

  // Path to save dry run results JSON log
  dryRunJsonLogPath: './dry-run-results.json',
};
