import { createHash } from 'node:crypto';

function normalizeWhitespace(value) {
    return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const TEAM_ALIASES = {
    magic: 'orlando',
    cavaliers: 'cleveland',
    knicks: 'new york',
    hornets: 'charlotte',
    pelicans: 'new orleans',
    pistons: 'detroit',
    kings: 'sacramento',
    spurs: 'san antonio',
    rockets: 'houston',
    bulls: 'chicago',
    bucks: 'milwaukee',
    heat: 'miami',
    celtics: 'boston',
    lakers: 'los angeles lakers',
    clippers: 'los angeles clippers',
    warriors: 'golden state',
    suns: 'phoenix',
    nuggets: 'denver',
    jazz: 'utah',
    thunder: 'oklahoma city',
    timberwolves: 'minnesota',
    pacers: 'indiana',
    hawks: 'atlanta',
    nets: 'brooklyn',
    raptors: 'toronto',
    sixers: 'philadelphia',
    wizards: 'washington',
    grizzlies: 'memphis',
    mavericks: 'dallas',
    'trail blazers': 'portland',
};

function canonicalTeamName(name) {
    const n = normalizeText(name)
        .replace(/\b(winner|spread|moneyline|over under|o u|ou)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return TEAM_ALIASES[n] || n;
}

function normalizeText(value) {
    return normalizeWhitespace(
        String(value || '')
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/&/g, ' and ')
            .replace(/[\u2019']/g, '')
            .replace(/\bst\.?\b/g, 'saint')
            .replace(/\buniv\.?\b/g, 'university')
            .replace(/(?<!\d)\.(?!\d)/g, ' ')
            .replace(/[^a-zA-Z0-9.%\-\s]/g, ' ')
            .replace(/\bu\.?s\.?\b/g, ' united states ')
            .replace(/\bfed\b/g, ' federal reserve ')
            .replace(/\bdemocratic party\b/g, ' democrats ')
            .replace(/\bdonald\s+j\.?\s+trump\b/g, ' trump ')
            .replace(/\bjoe\s+biden\b/g, ' biden ')
    );
}

function topicFromText(text) {
    const s = normalizeText(text);
    if (/(election|president|senate|governor|vote|campaign)/.test(s)) return 'elections';
    if (/(federal reserve|interest rate|cpi|inflation|gdp|jobs report)/.test(s)) return 'macro';
    if (/(btc|bitcoin|eth|ethereum|crypto|solana|doge)/.test(s)) return 'crypto';
    if (/(nba|nfl|nhl|mlb|ncaa|tournament|playoff|championship|winner|spread|o\/u|over under)/.test(s)) return 'sports';
    return 'other';
}

function inferEntity(text) {
    const s = normalizeText(text);

    const vsMatch = s.match(/(.+?)\s+vs\.?\s+(.+?)(:|\?|$)/);
    if (vsMatch) {
        const home = canonicalTeamName(vsMatch[1]);
        const away = canonicalTeamName(vsMatch[2]);
        const pair = [home, away].filter(Boolean).sort();
        if (pair.length === 2) {
            return { entityType: 'matchup', entityId: `${pair[0]}|${pair[1]}` };
        }
    }

    const atMatch = s.match(/(.+?)\s+at\s+(.+?)(winner|spread|moneyline|\?|$)/);
    if (atMatch) {
        const away = canonicalTeamName(atMatch[1]);
        const home = canonicalTeamName(atMatch[2]);
        const pair = [home, away].filter(Boolean).sort();
        if (pair.length === 2) {
            return { entityType: 'matchup', entityId: `${pair[0]}|${pair[1]}` };
        }
    }

    const coinMatch = s.match(/\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge)\b/);
    if (coinMatch) {
        const map = {
            bitcoin: 'BTC',
            btc: 'BTC',
            ethereum: 'ETH',
            eth: 'ETH',
            solana: 'SOL',
            sol: 'SOL',
            dogecoin: 'DOGE',
            doge: 'DOGE',
        };
        return { entityType: 'ticker', entityId: map[coinMatch[1]] };
    }

    const willWin = s.match(/will\s+(.+?)\s+win\b/);
    if (willWin?.[1]) {
        const team = willWin[1]
            .replace(/\bst\b/g, 'saint')
            .replace(/\b(the|a|an)\b/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (team) return { entityType: 'team', entityId: team };
    }

    const candidate = s.match(/\b(trump|biden|desantis|haley|kennedy|newsom)\b/);
    if (candidate?.[1]) return { entityType: 'person', entityId: candidate[1] };

    return { entityType: 'unknown', entityId: null };
}

function inferMetricAndThreshold(text) {
    const s = normalizeText(text);

    if (/\b(win|winner|moneyline)\b/.test(s)) return { metric: 'win', relation: null, threshold: null, unit: null };
    if (/\b(over|above|greater than|exceed|exceeds|>|>=|at least)\b/.test(s)) {
        const num = s.match(/([0-9]+(?:\.[0-9]+)?)(k|m|b|%|bp)?/);
        return {
            metric: 'level',
            relation: '>',
            threshold: normalizeThreshold(num?.[1], num?.[2]),
            unit: normalizeUnit(num?.[2]),
        };
    }
    if (/\b(under|below|less than|<|<=|no more than|at most)\b/.test(s)) {
        const num = s.match(/([0-9]+(?:\.[0-9]+)?)(k|m|b|%|bp)?/);
        return {
            metric: 'level',
            relation: '<',
            threshold: normalizeThreshold(num?.[1], num?.[2]),
            unit: normalizeUnit(num?.[2]),
        };
    }

    return { metric: 'binary_event', relation: null, threshold: null, unit: null };
}

function normalizeUnit(unit) {
    if (!unit) return null;
    if (unit === '%') return 'percent';
    if (unit === 'bp') return 'bp';
    return 'count';
}

function normalizeThreshold(raw, suffix) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    if (suffix === 'k') return n * 1000;
    if (suffix === 'm') return n * 1000000;
    if (suffix === 'b') return n * 1000000000;
    return n;
}

function normalizeDateTime(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeRulesText(text) {
    return normalizeText(text)
        .replace(/\b(on|by|before|after)\b\s+[a-z]{3,9}\s+[0-9]{1,2}(,\s*[0-9]{4})?/g, ' DATE_TOKEN ')
        .replace(/\s+/g, ' ')
        .trim();
}

function rulesHash(text) {
    if (!text) return null;
    return createHash('sha256').update(text).digest('hex');
}

function timeCompatibility(a, b) {
    if (!a?.timeWindow?.end || !b?.timeWindow?.end) return 0.5;
    const ms = Math.abs(new Date(a.timeWindow.end).getTime() - new Date(b.timeWindow.end).getTime());
    const hours = ms / (1000 * 60 * 60);
    if (hours <= 6) return 1;
    if (hours <= 24) return 0.8;
    if (hours <= 48) return 0.5;
    return 0;
}

function thresholdCompatibility(a, b) {
    if (a.threshold == null || b.threshold == null) return 0.5;
    const max = Math.max(Math.abs(a.threshold), Math.abs(b.threshold), 1);
    const pct = Math.abs(a.threshold - b.threshold) / max;
    if (pct <= 0.005) return 1;
    if (pct <= 0.02) return 0.7;
    return 0;
}

function textJaccard(str1, str2) {
    const stopwords = new Set(['the', 'a', 'an', 'will', 'in', 'on', 'by', 'of', 'for', 'to', 'and']);
    const set1 = new Set(normalizeText(str1).split(/\s+/).filter(Boolean).filter(t => !stopwords.has(t)));
    const set2 = new Set(normalizeText(str2).split(/\s+/).filter(Boolean).filter(t => !stopwords.has(t)));
    if (!set1.size || !set2.size) return 0;
    const intersection = [...set1].filter(x => set2.has(x)).length;
    const union = new Set([...set1, ...set2]).size;
    return intersection / union;
}

export function canonicalizeMarket(market) {
    const title = market.title || '';
    const rulesRaw = market.rulesText || '';
    const normalizedRules = normalizeRulesText(rulesRaw);
    const entity = inferEntity(`${title} ${market.entityHint || ''}`);
    const metric = inferMetricAndThreshold(`${title} ${rulesRaw}`);

    return {
        platform: market.platform,
        platformMarketId: market.marketId,
        category: market.category || topicFromText(`${title} ${rulesRaw}`),
        entityType: market.entityType || entity.entityType,
        entityId: market.entityId || entity.entityId,
        metric: market.metric || metric.metric,
        relation: market.relation || metric.relation,
        threshold: market.threshold ?? metric.threshold,
        unit: market.unit || metric.unit,
        timeWindow: {
            start: normalizeDateTime(market.startTime),
            end: normalizeDateTime(market.endTime),
        },
        resolutionSource: normalizeText(market.resolutionSource || ''),
        outcomes: Array.isArray(market.outcomesCanonical) ? market.outcomesCanonical : ['YES', 'NO'],
        rulesTextHash: rulesHash(normalizedRules),
        normalizedTitle: normalizeText(title),
        normalizedRules,
    };
}

export function isRuleCompatible(a, b) {
    // Hard disallow if both relation are known and conflict.
    if (a.relation && b.relation && a.relation !== b.relation) return false;
    // Hard disallow for incompatible outcome shapes.
    if (a.outcomes.length !== b.outcomes.length) return false;
    return true;
}

export function scoreCanonicalPair(a, b) {
    if (!isRuleCompatible(a, b)) return 0;

    if (a.normalizedTitle && b.normalizedTitle && a.normalizedTitle === b.normalizedTitle) {
        return 1;
    }

    const entityExact = a.entityId && b.entityId && a.entityId === b.entityId ? 1 : 0;
    const metricExact = a.metric && b.metric && a.metric === b.metric ? 1 : 0;
    const timeScore = timeCompatibility(a, b);
    const thresholdScore = thresholdCompatibility(a, b);
    const titleScore = textJaccard(a.normalizedTitle, b.normalizedTitle);

    let rulesScore = 0.5;
    if (a.rulesTextHash && b.rulesTextHash) {
        rulesScore = a.rulesTextHash === b.rulesTextHash
            ? 1
            : textJaccard(a.normalizedRules, b.normalizedRules);
    }

    // Adaptive weighted score: keep target weights, but only over available signals.
    const components = [];
    if (a.entityId && b.entityId) components.push({ value: entityExact, weight: 0.5 });
    if (a.metric && b.metric) components.push({ value: metricExact, weight: 0.2 });
    if (a.timeWindow.end && b.timeWindow.end) components.push({ value: timeScore, weight: 0.1 });
    if (a.threshold != null && b.threshold != null) components.push({ value: thresholdScore, weight: 0.1 });

    // Title is always available and acts as the principal fallback signal.
    components.push({ value: titleScore, weight: 0.05 });

    if (a.rulesTextHash || b.rulesTextHash || a.normalizedRules || b.normalizedRules) {
        components.push({ value: rulesScore, weight: 0.05 });
    }

    const totalWeight = components.reduce((sum, c) => sum + c.weight, 0);
    if (totalWeight === 0) return 0;

    const weighted = components.reduce((sum, c) => sum + (c.value * c.weight), 0);
    return weighted / totalWeight;
}

export function isCandidatePair(a, b) {
    if (a.category !== b.category && a.category !== 'other' && b.category !== 'other') return false;
    if (a.entityType !== 'unknown' && b.entityType !== 'unknown' && a.entityType !== b.entityType) return false;
    if (a.outcomes.length !== b.outcomes.length) return false;

    // If both have end time, require reasonably close windows.
    if (a.timeWindow.end && b.timeWindow.end) {
        const ms = Math.abs(new Date(a.timeWindow.end).getTime() - new Date(b.timeWindow.end).getTime());
        if (ms > 1000 * 60 * 60 * 48) return false; // >48h apart
    }

    return true;
}
