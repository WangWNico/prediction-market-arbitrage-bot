import {
    canonicalizeMarket,
    isCandidatePair,
    isRuleCompatible,
    scoreCanonicalPair,
} from './marketCanonicalizer.js';

export function matchOutcomes(polymarketOutcomes, kalshiOutcomes, threshold = 0.7) {
    const canonicalPoly = polymarketOutcomes.map(outcome => ({
        original: outcome,
        canonical: canonicalizeMarket(outcome),
    }));
    const canonicalKalshi = kalshiOutcomes.map(outcome => ({
        original: outcome,
        canonical: canonicalizeMarket(outcome),
    }));

    const matches = [];
    const usedKalshiIndices = new Set();

    for (const polyItem of canonicalPoly) {
        let bestMatch = null;
        let bestScore = 0;
        let bestIndex = -1;

        for (let i = 0; i < canonicalKalshi.length; i++) {
            if (usedKalshiIndices.has(i)) continue;

            const kalshiItem = canonicalKalshi[i];
            if (!isCandidatePair(polyItem.canonical, kalshiItem.canonical)) continue;
            if (!isRuleCompatible(polyItem.canonical, kalshiItem.canonical)) continue;

            const score = scoreCanonicalPair(polyItem.canonical, kalshiItem.canonical);
            if (score > bestScore && score >= threshold) {
                bestScore = score;
                bestMatch = kalshiItem;
                bestIndex = i;
            }
        }

        if (bestMatch) {
            matches.push({
                polymarket: polyItem.original,
                kalshi: bestMatch.original,
                similarity: bestScore,
                matchDetails: {
                    polymarketCanonical: polyItem.canonical,
                    kalshiCanonical: bestMatch.canonical,
                }
            });
            usedKalshiIndices.add(bestIndex);
        }
    }

    return matches;
}
