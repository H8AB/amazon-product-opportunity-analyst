export const MARKETS = [
  ["US", "美国", "amazon.com", "en-US", "USD", "ATVPDKIKX0DER"],
  ["CA", "加拿大", "amazon.ca", "en-CA", "CAD", "A2EUQ1WTGCTBG2"],
  ["UK", "英国", "amazon.co.uk", "en-GB", "GBP", "A1F83G8C2ARO7P"],
  ["DE", "德国", "amazon.de", "de-DE", "EUR", "A1PA6795UKMFR9"],
  ["FR", "法国", "amazon.fr", "fr-FR", "EUR", "A13V1IB3VIYZZH"],
  ["IT", "意大利", "amazon.it", "it-IT", "EUR", "APJ6JRA9NG5V4"],
  ["ES", "西班牙", "amazon.es", "es-ES", "EUR", "A1RKKUPIHCS9HS"],
  ["JP", "日本", "amazon.co.jp", "ja-JP", "JPY", "A1VC38T7YXB528"],
  ["AU", "澳大利亚", "amazon.com.au", "en-AU", "AUD", "A39IBJ37TRP1C6"],
].map(([code, name, domain, locale, currency, marketplaceId]) => ({
  code,
  name,
  domain,
  locale,
  currency,
  marketplaceId,
  status: "configured",
  liveVerification: "see docs/live-validation.json",
}));
export function marketOf(code) {
  const market = MARKETS.find(
    (m) => m.code === String(code).toUpperCase().replace(/^GB$/, "UK"),
  );
  if (!market)
    throw Object.assign(
      new Error(
        code === "KR"
          ? "Amazon 官方列表没有韩国独立商城；请明确选择 US 或 JP 等来源站点并在浏览器设置配送地。"
          : "Unsupported market",
      ),
      { statusCode: 400, code: "unsupported_market" },
    );
  return market;
}
export const OPERATIONS = {
  homepage: "首页模块、类目入口和链接",
  search: "关键词、类目、筛选、排序、搜索商品卡",
  product: "商品详情、价格、库存文案、规格、A+、图片、变体、BSR、卖家",
  reviews: "评论列表和实际下一页；可能需要用户登录",
  offers: "其他卖家报价；可能被重定向或需要登录",
  bestsellers: "畅销榜",
  new_releases: "新品榜",
  movers_and_shakers: "飙升榜",
  most_wished_for: "心愿榜",
  most_gifted: "礼物榜",
  category: "类目页面和子类目",
  deals: "促销页，动态加载可能只返回部分数据",
  seller: "卖家公开信息",
  store: "品牌旗舰店公开页面",
  page: "指定本站公开页面",
  product_deep: "商品详情加有界评论、报价与变体子页面",
};
const ranks = {
  bestsellers: "bestsellers",
  new_releases: "new-releases",
  movers_and_shakers: "movers-and-shakers",
  most_wished_for: "most-wished-for",
  most_gifted: "most-gifted",
};
const publicPaths =
  /^(?:\/$|\/s(?:\/|$)|\/(?:[^/]+\/)?dp\/[A-Z0-9]{10}(?:\/|$)|\/gp\/product\/[A-Z0-9]{10}(?:\/|$)|\/product-reviews\/[A-Z0-9]{10}(?:\/|$)|\/gp\/(?:bestsellers|new-releases|movers-and-shakers|most-wished-for|most-gifted|offer-listing|goldbox|aag)(?:\/|$)|\/[^/]+\/zgbs(?:\/|$)|\/(?:zgbs|zgbs-internal|b|stores|sp|deals)(?:\/|$)|\/hz\/reviews-render\/listing(?:\/|$))/i;
export function validateUrl(value, market) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    ![market.domain, `www.${market.domain}`].includes(u.hostname)
  )
    throw Object.assign(
      new Error("URL must use HTTPS on the exact requested Amazon marketplace"),
      { statusCode: 400 },
    );
  const pathname = decodeURIComponent(u.pathname).replace(
    /^\/-\/[a-z]{2}(?:[-_][a-z]{2})?(?=\/)/i,
    "",
  );
  if (!publicPaths.test(pathname) && !/^\/[^/]+\/b(?:\/|$)/i.test(pathname))
    throw Object.assign(
      new Error(
        "Only public catalog page routes are supported; account/cart/checkout/sign-in routes are excluded",
      ),
      { statusCode: 400 },
    );
  u.hash = "";
  return u.href;
}
export function buildUrl(operation, market, params = {}) {
  if (!Object.hasOwn(OPERATIONS, operation))
    throw Object.assign(new Error("Unknown operation"), { statusCode: 400 });
  if (params.url) return validateUrl(params.url, market);
  const root = `https://www.${market.domain}`;
  let u;
  const asin = () => {
    if (!/^[A-Z0-9]{10}$/i.test(params.asin || ""))
      throw Object.assign(new Error("asin must contain 10 letters/digits"), {
        statusCode: 400,
      });
    return params.asin.toUpperCase();
  };
  if (operation === "homepage") u = new URL(root);
  else if (operation === "search") {
    u = new URL(root + "/s");
    if (params.keyword) u.searchParams.set("k", params.keyword);
    if (params.node) u.searchParams.set("rh", `n:${params.node}`);
  } else if (["product", "product_deep"].includes(operation))
    u = new URL(root + "/dp/" + asin());
  else if (operation === "reviews")
    u = new URL(root + "/product-reviews/" + asin());
  else if (operation === "offers")
    u = new URL(root + "/gp/offer-listing/" + asin());
  else if (ranks[operation])
    u = new URL(
      root +
        "/gp/" +
        ranks[operation] +
        (params.node
          ? "/" +
            String(params.node).split("/").map(encodeURIComponent).join("/")
          : ""),
    );
  else if (operation === "category") {
    u = new URL(root + "/b");
    if (!params.node)
      throw Object.assign(new Error("category requires node or observed url"), {
        statusCode: 400,
      });
    u.searchParams.set("node", params.node);
  } else if (operation === "deals") u = new URL(root + "/gp/goldbox");
  else if (operation === "seller") {
    u = new URL(root + "/gp/aag/main");
    if (!params.sellerId)
      throw Object.assign(new Error("seller requires sellerId"), {
        statusCode: 400,
      });
    u.searchParams.set("seller", params.sellerId);
  } else
    throw Object.assign(
      new Error(operation + " requires params.url from observed page links"),
      { statusCode: 400 },
    );
  const allowed = [
    "k",
    "i",
    "rh",
    "s",
    "page",
    "pageNumber",
    "sortBy",
    "filterByStar",
    "reviewerType",
    "formatType",
    "filterByKeyword",
    "language",
    "currency",
    "condition",
    "m",
    "me",
    "node",
    "pg",
  ];
  for (const key of allowed)
    if (params[key] !== undefined && !(ranks[operation] && key === "node"))
      u.searchParams.set(key, String(params[key]));
  if (params.sort) u.searchParams.set("s", params.sort);
  if (params.filters) u.searchParams.set("rh", params.filters);
  return validateUrl(u.href, market);
}
