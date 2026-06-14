// Pricing engine: pure functions, no DB or network. Easy to unit-test.
// Computes stats from a price history and produces a rule-based recommendation.

export interface PricePoint {
  price: number;
  timestamp: Date | string;
}

export type RecommendationStatus = "buy" | "wait" | "monitor" | "neutral";

export interface PriceStats {
  current: number;
  lowest: number;
  highest: number;
  average: number;
  lowest30: number;
  highest30: number;
  // % difference of current vs all-time lowest (0 = at the lowest).
  percentAboveLowest: number;
  // Negative = trending down recently, positive = trending up.
  trendPercent: number;
  points: number;
}

export interface Recommendation {
  status: RecommendationStatus;
  label: string;
  reason: string;
}

const DAY = 24 * 60 * 60 * 1000;

export function computeStats(history: PricePoint[]): PriceStats | null {
  if (!history.length) return null;

  const sorted = [...history].sort(
    (a, b) => +new Date(a.timestamp) - +new Date(b.timestamp)
  );
  const prices = sorted.map((p) => p.price);
  const current = prices[prices.length - 1];
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const average = prices.reduce((s, p) => s + p, 0) / prices.length;

  const cutoff = Date.now() - 30 * DAY;
  const last30 = sorted.filter((p) => +new Date(p.timestamp) >= cutoff);
  const prices30 = (last30.length ? last30 : sorted).map((p) => p.price);
  const lowest30 = Math.min(...prices30);
  const highest30 = Math.max(...prices30);

  const percentAboveLowest =
    lowest > 0 ? ((current - lowest) / lowest) * 100 : 0;

  // Trend: compare current to the price ~7 days ago (or the oldest point).
  const weekAgoCutoff = Date.now() - 7 * DAY;
  const reference =
    [...sorted].reverse().find((p) => +new Date(p.timestamp) <= weekAgoCutoff) ??
    sorted[0];
  const trendPercent =
    reference.price > 0
      ? ((current - reference.price) / reference.price) * 100
      : 0;

  return {
    current,
    lowest,
    highest,
    average,
    lowest30,
    highest30,
    percentAboveLowest,
    trendPercent,
    points: prices.length,
  };
}

/**
 * Rule-based recommendation. No ML — deliberately simple and explainable.
 *   - Within 10% of the all-time low      -> "Good time to buy"
 *   - At/near the 30-day high             -> "Price is high — wait"
 *   - Falling trend (>3% down this week)  -> "Price dropping — monitor"
 *   - Otherwise                            -> neutral
 */
export function recommend(stats: PriceStats | null): Recommendation {
  if (!stats) {
    return {
      status: "neutral",
      label: "Not enough data",
      reason: "We need more price points to make a recommendation.",
    };
  }

  if (stats.percentAboveLowest <= 10) {
    return {
      status: "buy",
      label: "Good time to buy",
      reason:
        stats.percentAboveLowest <= 1
          ? "This is the lowest price we've ever recorded."
          : `Only ${stats.percentAboveLowest.toFixed(
              1
            )}% above the all-time low.`,
    };
  }

  // Highest in the last 30 days (with a small tolerance).
  if (stats.current >= stats.highest30 * 0.99) {
    return {
      status: "wait",
      label: "Price is high — wait",
      reason: "Current price is at or near its 30-day high.",
    };
  }

  if (stats.trendPercent <= -3) {
    return {
      status: "monitor",
      label: "Price dropping — monitor",
      reason: `Down ${Math.abs(stats.trendPercent).toFixed(
        1
      )}% over the last week. It may keep falling.`,
    };
  }

  return {
    status: "neutral",
    label: "Fair price",
    reason: `Currently ${stats.percentAboveLowest.toFixed(
      0
    )}% above the all-time low.`,
  };
}

/** Decide whether an alert's condition is satisfied at the current price. */
export function alertShouldTrigger(
  current: number,
  alert: {
    targetPrice: number | null;
    dropPercent: number | null;
    basePrice: number | null;
  }
): boolean {
  if (alert.targetPrice != null && current <= alert.targetPrice) return true;
  if (alert.dropPercent != null && alert.basePrice && alert.basePrice > 0) {
    const drop = ((alert.basePrice - current) / alert.basePrice) * 100;
    if (drop >= alert.dropPercent) return true;
  }
  return false;
}
