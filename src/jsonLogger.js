/**
 * JsonLogger - Persists dry run trades and snapshots to JSON file
 * Maintains in-memory buffer and writes on demand or exit
 */

import fs from 'fs';
import path from 'path';

export class JsonLogger {
    constructor(filePath = './dry-run-results.json') {
        this.filePath = filePath;
        this.buffer = {
            sessionStart: new Date().toISOString(),
            trades: [],
            snapshots: [],
            finalStats: null
        };
    }

    /**
     * Record a trade entry
     * @param {object} tradeData - Trade record from TradeHistory
     */
    logTrade(tradeData) {
        this.buffer.trades.push({
            ...tradeData,
            loggedAt: new Date().toISOString()
        });
    }

    /**
     * Record a snapshot of current state (unrealized P&L, time, etc.)
     * @param {object} snapshot - { timestamp, unrealizedPnL, currentPrice, outcome, etc. }
     */
    logSnapshot(snapshot) {
        this.buffer.snapshots.push({
            timestamp: new Date().toISOString(),
            ...snapshot
        });
    }

    /**
     * Set final statistics before export
     * @param {object} stats - Statistics object from TradeHistory.getStatistics()
     */
    setFinalStats(stats) {
        this.buffer.finalStats = {
            ...stats,
            sessionEnd: new Date().toISOString()
        };
    }

    /**
     * Write buffer to JSON file (creates parent directories if needed)
     * @returns {boolean} Success status
     */
    writeFile() {
        try {
            const dir = path.dirname(this.filePath);
            
            // Create directory if it doesn't exist
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            fs.writeFileSync(
                this.filePath,
                JSON.stringify(this.buffer, null, 2),
                'utf-8'
            );

            return true;
        } catch (error) {
            console.error(`[ERROR] Failed to write JSON log to ${this.filePath}:`, error.message);
            return false;
        }
    }

    /**
     * Read existing log file (for appending across runs)
     * @returns {object|null} Parsed JSON or null if file doesn't exist
     */
    readFile() {
        try {
            if (fs.existsSync(this.filePath)) {
                const content = fs.readFileSync(this.filePath, 'utf-8');
                return JSON.parse(content);
            }
        } catch (error) {
            console.error(`[ERROR] Failed to read JSON log from ${this.filePath}:`, error.message);
        }
        return null;
    }

    /**
     * Append to existing log file instead of overwriting
     * Merges current buffer with existing data
     * @returns {boolean} Success status
     */
    appendToFile() {
        try {
            const existing = this.readFile();
            
            if (existing && existing.trades) {
                // Merge trades, update session metadata
                const merged = {
                    sessionStart: existing.sessionStart,
                    trades: [...existing.trades, ...this.buffer.trades],
                    snapshots: [...existing.snapshots, ...this.buffer.snapshots],
                    finalStats: this.buffer.finalStats
                };

                fs.writeFileSync(
                    this.filePath,
                    JSON.stringify(merged, null, 2),
                    'utf-8'
                );
            } else {
                return this.writeFile();
            }

            return true;
        } catch (error) {
            console.error(`[ERROR] Failed to append to JSON log:`, error.message);
            return false;
        }
    }

    /**
     * Clear buffer (for new session)
     */
    clear() {
        this.buffer = {
            sessionStart: new Date().toISOString(),
            trades: [],
            snapshots: [],
            finalStats: null
        };
    }
}
