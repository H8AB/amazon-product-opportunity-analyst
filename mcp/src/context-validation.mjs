export function validateContext({
  market,
  source,
  data,
  expectedCurrency = market.currency,
}) {
  const prices = [
    data?.product?.price,
    ...(data?.products || []).map((x) => x.price),
  ].filter(Boolean);
  const observed = [...new Set(prices.map((p) => p.currency).filter(Boolean))];
  const selector = data?.context?.selectedCurrencyRaw || "";
  const declared = data?.context?.declaredCurrency;
  const preference = source.currencyPreference;
  const recentPreference =
    preference?.verified &&
    Date.parse(source.capturedAt) - Date.parse(preference.checkedAt) >= 0 &&
    Date.parse(source.capturedAt) - Date.parse(preference.checkedAt) < 86400000
      ? preference.observedCurrency
      : null;
  const selected =
    declared ||
    selector.match(/\b(USD|CAD|AUD|GBP|EUR|JPY)\b/)?.[1] ||
    recentPreference ||
    null;
  const conflicting = observed.filter((c) => c !== expectedCurrency);
  const strong = prices.some(
    (p) =>
      p.currency === expectedCurrency &&
      ["attribute", "display", "symbol"].includes(p.currencySource),
  );
  const currencyStatus =
    conflicting.length || (selected && selected !== expectedCurrency)
      ? "mismatch"
      : selected === expectedCurrency || strong
        ? "verified"
        : observed.includes(expectedCurrency)
          ? "inferred_only"
          : "unobserved";
  const sameMarket = source.observedMarket === market.code;
  const deliveryVerified = source.location?.verified === true;
  const reasons = [];
  if (!sameMarket) reasons.push("market_mismatch");
  if (!deliveryVerified) reasons.push("delivery_unverified");
  if (currencyStatus !== "verified") reasons.push("currency_" + currencyStatus);
  return {
    market: sameMarket ? "verified" : "mismatch",
    delivery: deliveryVerified ? "verified" : "unverified",
    currency: {
      expected: expectedCurrency,
      selected,
      observed,
      status: currencyStatus,
    },
    eligibleForLocalComparison: reasons.length === 0,
    reasons,
    checkedAt: source.capturedAt,
  };
}
