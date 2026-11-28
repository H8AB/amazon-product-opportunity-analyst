import * as cheerio from "cheerio";

// This parser never executes JavaScript from a page. Text values are retained
// alongside conservative conversions; absent data remains null or an empty list.
const clean = (value) =>
  String(value ?? "")
    .replace(/\s+/gu, " ")
    .trim();
const asinFrom = (value) =>
  String(value ?? "")
    .match(
      /(?:\/(?:dp|gp\/product|product-reviews)\/|^)([A-Z0-9]{10})(?:[/?#]|$)/i,
    )?.[1]
    ?.toUpperCase() ?? null;
const absolute = (value, base) => {
  if (!value) return null;
  try {
    const u = new URL(value, base);
    return /^https?:$/.test(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
};
const emptyToNull = (value) => (value === "" ? null : value);

export function parseNumber(raw, market) {
  if (raw == null) return null;
  let s = String(raw)
    .replace(/[\s\u00a0\u202f]/gu, "")
    .replace(/[^\d.,+-]/gu, "");
  if (!s || !/\d/.test(s)) return null;
  const code =
    typeof market === "string"
      ? market.toUpperCase()
      : (market?.code ?? "").toUpperCase();
  if (s.includes(",") && s.includes(".")) {
    const decimal = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    s = s.replace(decimal === "," ? /\./g : /,/g, "").replace(decimal, ".");
  } else if (s.includes(",")) {
    s =
      /^(DE|FR|IT|ES|NL|BE|PL|SE)$/.test(code) || /,\d{1,2}$/.test(s)
        ? s.replace(",", ".")
        : s.replace(/,/g, "");
  } else if (/^(DE|IT|ES)$/.test(code) && /\.\d{3}(?:\.|$)/.test(s))
    s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function ratingNumber(raw) {
  if (!raw) return null;
  const m =
    raw.match(/(?:5つ星のうち|5\s*つ星のうち)\s*([\d.,]+)/u) ??
    raw.match(/([\d.,]+)\s*(?:out of|von|sur|su|de|van|av|na|\/)/iu) ??
    raw.match(/([0-4](?:[.,]\d+)?|5(?:[.,]0+)?)/u);
  return m ? Number(m[1].replace(",", ".")) : null;
}

// Extract only a JSON value at a selected key, never eval or VM execution.
function jsonAt(text, start) {
  let i = start;
  while (/\s/.test(text[i] ?? "") && i < text.length) i++;
  const begin = i;
  if (!["{", "[", '"'].includes(text[i])) return null;
  if (text[i] === '"') {
    let escaped = false;
    for (i++; i < text.length; i++) {
      if (escaped) escaped = false;
      else if (text[i] === "\\") escaped = true;
      else if (text[i] === '"') {
        try {
          return JSON.parse(text.slice(begin, i + 1));
        } catch {
          return null;
        }
      }
    }
    return null;
  }
  let depth = 0,
    quote = false,
    escaped = false;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') quote = false;
      continue;
    }
    if (c === '"') quote = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(begin, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function parsePage(
  html,
  { url = "https://www.amazon.com/", market = "US", operation = "page" } = {},
) {
  const $ = cheerio.load(html ?? "");
  const visibleText = (node) => {
    if (!node.find("script, style, noscript").length) return clean(node.text());
    const copy = node.clone();
    copy.find("script, style, noscript").remove();
    return clean(copy.text());
  };
  const text = (root, selectors) => {
    for (const selector of selectors.split(/,\s*/)) {
      const found = root.find(selector).first();
      if (found.length && visibleText(found)) return visibleText(found);
    }
    return null;
  };
  const root = $.root();
  const txt = (selectors) => text(root, selectors);
  const attr = (rootNode, selector, name) =>
    emptyToNull(rootNode.find(selector).first().attr(name) ?? "");
  const link = (node) => ({
    text: visibleText(node),
    url: absolute(node.attr("href"), url),
    title: node.attr("title") ?? null,
    ariaLabel: node.attr("aria-label") ?? null,
  });
  const image = (node) => {
    let dynamicImages = null;
    const dynamicRaw = node.attr("data-a-dynamic-image");
    if (dynamicRaw) {
      try {
        dynamicImages = JSON.parse(dynamicRaw);
      } catch {}
    }
    return {
      url: absolute(
        node.attr("data-old-hires") ||
          node.attr("src") ||
          node.attr("data-src"),
        url,
      ),
      alt: node.attr("alt") ?? null,
      srcset: node.attr("srcset") ?? null,
      dynamicImages,
      width: node.attr("width") ?? null,
      height: node.attr("height") ?? null,
    };
  };
  const currency = (raw, explicit) => {
    if (explicit && /^[A-Z]{3}$/i.test(explicit))
      return { currency: explicit.toUpperCase(), currencySource: "attribute" };
    const c = raw
      ?.match(/\b(USD|CAD|AUD|GBP|EUR|JPY|PLN|SEK)\b/i)?.[1]
      ?.toUpperCase();
    if (c) return { currency: c, currencySource: "display" };
    if (raw?.includes("€"))
      return { currency: "EUR", currencySource: "symbol" };
    if (raw?.includes("£"))
      return { currency: "GBP", currencySource: "symbol" };
    const code =
      typeof market === "string"
        ? market.toUpperCase()
        : (market?.code ?? "").toUpperCase();
    let candidate = null;
    if (/\$/u.test(raw ?? ""))
      candidate = { US: "USD", CA: "CAD", AU: "AUD" }[code] ?? null;
    if (code === "JP" && /[¥￥]/u.test(raw ?? "")) candidate = "JPY";
    if (code === "PL" && /zł/iu.test(raw ?? "")) candidate = "PLN";
    if (code === "SE" && /\bkr\b/iu.test(raw ?? "")) candidate = "SEK";
    if (candidate)
      return {
        currency: candidate,
        currencySource: "market_and_symbol_inference",
      };
    return { currency: null, currencySource: null };
  };
  const price = (
    node,
    selector = '.a-price:not(.a-text-price) .a-offscreen, .a-price .a-offscreen, .a-color-price, [data-testid="grid-item-buy-price"], [itemprop="price"]',
  ) => {
    let raw = text(node, selector);
    let value = parseNumber(raw, market);
    if (!raw) {
      const whole = text(node, ".a-price-whole"),
        fraction = text(node, ".a-price-fraction"),
        symbol = text(node, ".a-price-symbol");
      if (whole) {
        const wholeDigits = whole.replace(/[^\d]/g, "");
        raw = `${symbol ?? ""}${whole}${fraction ?? ""}`;
        value = Number(
          `${wholeDigits}.${fraction?.replace(/[^\d]/g, "") || "0"}`,
        );
      }
    }
    return {
      raw,
      value,
      ...currency(
        raw,
        node
          .find("[data-a-currency-code]")
          .first()
          .attr("data-a-currency-code") ||
          node.find('[itemprop="priceCurrency"]').first().attr("content"),
      ),
    };
  };

  const links = $("a[href]")
    .toArray()
    .map((el) => link($(el)))
    .filter((x) => x.url);
  const images = $("img")
    .toArray()
    .map((el) => image($(el)))
    .filter((x) => x.url || x.dynamicImages);
  const embeddedJson = [],
    parseWarnings = [];
  const variantKeys = [
    "colorImages",
    "dimensionValuesDisplayData",
    "asinVariationValues",
    "variationValues",
    "colorToAsin",
    "sizeToAsin",
    "asinToDimensionIndexMap",
    "variationDisplayLabels",
    "dimensionValuesData",
    "landingAsin",
    "parentAsin",
  ];
  $("script").each((scriptIndex, element) => {
    const node = $(element),
      source = node.html() ?? "",
      type = node.attr("type") ?? "";
    if (/json|a-state/i.test(type) || node.attr("data-a-state")) {
      try {
        embeddedJson.push({
          source: "script",
          scriptIndex,
          type,
          id: node.attr("id") ?? null,
          state: node.attr("data-a-state") ?? null,
          value: JSON.parse(source),
        });
      } catch {
        if (source.trim())
          parseWarnings.push(
            `script[${scriptIndex}] declared JSON but could not be parsed; original HTML retains its text`,
          );
      }
    } else {
      for (const key of variantKeys) {
        const pattern = new RegExp(
          `(?:["']${key}["']|\\b${key})\\s*:\\s*`,
          "g",
        );
        let match;
        while ((match = pattern.exec(source))) {
          const value = jsonAt(source, pattern.lastIndex);
          if (value !== null)
            embeddedJson.push({
              source: "script_json_literal",
              scriptIndex,
              key,
              value,
            });
        }
      }
    }
  });

  let cardSelector = '[data-component-type="s-search-result"][data-asin]';
  if (!$(cardSelector).length) cardSelector = ".zg-grid-general-faceout";
  if (!$(cardSelector).length) cardSelector = ".zg-carousel-general-faceout";
  if (!$(cardSelector).length) cardSelector = ".zg-item-immersion";
  if (!$(cardSelector).length) cardSelector = '[id^="p13n-asin-index-"]';
  if (!$(cardSelector).length)
    cardSelector =
      '[data-testid="discount-asin-grid"] [data-testid="product-card"][data-asin]';
  if (!$(cardSelector).length)
    cardSelector = '.stores-page [data-testid="product-grid-item"]';
  const products = $(cardSelector)
    .toArray()
    .map((el, index) => {
      const node = $(el),
        productLink = node
          .find('a[href*="/dp/"], a[href*="/gp/product/"]')
          .first();
      const ratingRaw = text(
        node,
        '.a-icon-star-small .a-icon-alt, .a-icon-star .a-icon-alt, [data-cy="reviews-block"] .a-icon-alt, [data-testid="icon-rio-stars"] .icon-alt-text',
      );
      return {
        index,
        sourceSelector: cardSelector,
        asin:
          emptyToNull(node.attr("data-asin") ?? "") ||
          asinFrom(productLink.attr("href")),
        title:
          attr(node, '[class*="p13n-sc-truncate"]', "title") ||
          productLink.attr("title") ||
          text(
            node,
            '[data-cy="title-recipe"] h2, h2, [id^="title-"] .a-truncate-full, [data-testid="product-grid-title"], [class*="p13n-sc-truncate"], [class*="p13n-sc-css-line-clamp"]',
          ) ||
          attr(node, "img", "alt"),
        url: absolute(productLink.attr("href"), url),
        image: node.find("img").length ? image(node.find("img").first()) : null,
        price: price(node),
        listPrice: text(node, ".a-text-price .a-offscreen"),
        ratingRaw,
        rating: ratingNumber(ratingRaw),
        ratingCountRaw:
          attr(node, 'a[href*="customerReviews"]', "aria-label") ||
          text(
            node,
            'a[href*="customerReviews"], a[href*="product-reviews"] .a-size-small, [data-cy="reviews-block"] .a-size-small, [data-testid="grid-item-review-count"]',
          ),
        rankRaw: text(node, ".zg-bdg-text, .zg-badge-text, .zg_hrsr_rank"),
        discountRaw: text(
          node,
          '[data-component="dui-badge"] [class*="BadgeLabel"]',
        ),
        dealTypeRaw: text(
          node,
          '[data-component="dui-badge"] [class*="badgeMessage"]',
        ),
        claimedRaw: text(node, '[data-testid="claimed-bar"]'),
        sponsored:
          node.find(
            '[aria-label="Sponsored"], .puis-sponsored-label-text, .s-sponsored-label-info-icon',
          ).length > 0,
        badges: node
          .find(".a-badge-text, .a-badge-label-inner, .a-icon-prime")
          .toArray()
          .map(
            (e) =>
              clean($(e).text()) ||
              $(e).attr("aria-label") ||
              $(e).attr("class"),
          ),
        boughtRecentlyRaw:
          node
            .find(".a-color-secondary")
            .toArray()
            .map((e) => visibleText($(e)))
            .find((t) =>
              /bought in|achetés|acheté|comprados|comprado|gekauft|acquistat|購入され|購入|kocht|köpta|kupion/i.test(
                t,
              ),
            ) ?? null,
        deliveryRaw: text(
          node,
          '[data-cy="delivery-recipe"], [data-cy="delivery-block"], .s-align-children-center',
        ),
        couponRaw: text(node, ".s-coupon-unclipped, .s-coupon-highlight-color"),
        links: node
          .find("a[href]")
          .toArray()
          .map((e) => link($(e)))
          .filter((x) => x.url),
        rawText: visibleText(node),
      };
    });

  const variantSelectors =
    '#twister li, [id^="variation_"] li, .twisterSwatchWrapper';
  const variants = $(variantSelectors)
    .toArray()
    .filter((el) => !$(el).parents(variantSelectors).length)
    .map((el) => {
      const node = $(el);
      return {
        asin:
          node.attr("data-defaultasin") ||
          node.attr("data-asin") ||
          asinFrom(node.find("a[href]").first().attr("href")),
        dimension:
          node
            .closest('[id^="variation_"]')
            .attr("id")
            ?.replace(/^variation_/, "") ?? null,
        label:
          node.attr("title") ||
          node.attr("aria-label") ||
          attr(node, "img", "alt") ||
          visibleText(node),
        selected:
          /selected|swatchselect/i.test(node.attr("class") ?? "") ||
          node.attr("aria-checked") === "true",
        unavailable: /unavailable/.test(node.attr("class") ?? ""),
        url: absolute(
          node.attr("data-dp-url") || node.find("a[href]").first().attr("href"),
          url,
        ),
        image: node.find("img").length ? image(node.find("img").first()) : null,
        rawText: visibleText(node),
      };
    });
  const specifications = $(
    "#productDetails_techSpec_section_1 tr, #productDetails_techSpec_section_2 tr, #productDetails_detailBullets_sections1 tr, #productOverview_feature_div tr, .prodDetTable tr",
  )
    .toArray()
    .filter((el) => !$(el).parents("tr").length)
    .map((el) => {
      const node = $(el);
      return {
        name: text(node, "th") || visibleText(node.children("td").first()),
        value: visibleText(node.children("td").last()),
        rawText: visibleText(node),
      };
    });
  $("#detailBullets_feature_div li").each((_, el) => {
    const node = $(el),
      name = text(node, ".a-text-bold");
    specifications.push({
      name,
      value: visibleText(node)
        .replace(name ?? "", "")
        .replace(/^\s*[:：]\s*/, ""),
      rawText: visibleText(node),
    });
  });
  const variantAsins = variants
    .filter((v) => v.asin)
    .map((v) => ({
      asin: v.asin,
      source: "dom",
      dimension: v.dimension,
      label: v.label,
    }));
  for (const entry of embeddedJson.filter((x) =>
    [
      "dimensionValuesDisplayData",
      "asinVariationValues",
      "asinToDimensionIndexMap",
      "colorToAsin",
      "sizeToAsin",
    ].includes(x.key),
  )) {
    if (!entry.value || typeof entry.value !== "object") continue;
    for (const [key, value] of Object.entries(entry.value)) {
      if (/^[A-Z0-9]{10}$/.test(key))
        variantAsins.push({ asin: key, source: entry.key, dimensions: value });
      else if (typeof value === "string" && /^[A-Z0-9]{10}$/.test(value))
        variantAsins.push({ asin: value, source: entry.key, label: key });
      else if (
        value &&
        typeof value === "object" &&
        /^[A-Z0-9]{10}$/.test(value.asin ?? "")
      )
        variantAsins.push({
          asin: value.asin,
          source: entry.key,
          label: key,
          data: value,
        });
    }
  }
  const productTitle = txt("#productTitle, #title_feature_div h1");
  const ratingRaw = txt(
    "#acrPopover .a-icon-alt, #averageCustomerReviews .a-icon-alt",
  );
  const product = productTitle
    ? {
        asin:
          $("#ASIN").attr("value") ||
          $('input[name="ASIN"]').attr("value") ||
          asinFrom(url),
        title: productTitle,
        brand: txt("#bylineInfo, #brand, .po-brand .po-break-word"),
        brandUrl: absolute($("#bylineInfo").attr("href"), url),
        price: price(
          root,
          "#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen, #corePrice_feature_div .a-price .a-offscreen, #priceblock_ourprice, #priceblock_dealprice, #apex_desktop .a-price .a-offscreen, #price_inside_buybox",
        ),
        listPrice: txt(
          "#corePriceDisplay_desktop_feature_div .a-text-price .a-offscreen, #corePrice_feature_div .a-text-price .a-offscreen",
        ),
        availability: txt("#availability, #outOfStock"),
        bullets: $("#feature-bullets li")
          .toArray()
          .map((el) => clean($(el).text()))
          .filter(Boolean),
        description: txt("#productDescription"),
        aPlus: txt("#aplus, #aplus_feature_div"),
        aPlusImages: $("#aplus img, #aplus_feature_div img")
          .toArray()
          .map((el) => image($(el))),
        specifications,
        bestSellerRank: specifications.filter((x) =>
          /best.*seller|bestseller|classement|clasificación|classifica|売れ筋|ランキング|bestsellerrang|ranking|försäljn/i.test(
            x.rawText,
          ),
        ),
        ratingRaw,
        rating: ratingNumber(ratingRaw),
        ratingCountRaw: txt("#acrCustomerReviewText"),
        images: $(
          "#imgTagWrapperId img, #altImages img, #imageBlock img, #landingImage",
        )
          .toArray()
          .map((el) => image($(el))),
        variants,
        variantAsins,
        variantData: embeddedJson.filter(
          (x) => x.source === "script_json_literal",
        ),
        boughtRecentlyRaw: txt(
          "#social-proofing-faceout-title-tk_bought, #social-proofing-faceout-title, #social-proofing-faceout",
        ),
        ratingHistogram: $(
          "#histogramTable tr, #histogramTable li, #histogramTable [role='row']",
        )
          .toArray()
          .map((el) => ({
            rawText: visibleText($(el)),
            links: $(el)
              .find("a[href]")
              .toArray()
              .map((a) => link($(a))),
          })),
        relatedProducts: $(
          '#purchase-sims-feature a[href*="/dp/"], #sp_detail a[href*="/dp/"], #sims-consolidated-2_feature_div a[href*="/dp/"]',
        )
          .toArray()
          .map((el) => ({
            ...link($(el)),
            asin: asinFrom($(el).attr("href")),
            source: "recommendation_section",
            relationship: "displayed_recommendation_only",
          })),
        seller: txt(
          "#merchantInfoFeature_feature_div, #sellerProfileTriggerId, #tabular-buybox, #merchant-info",
        ),
        sellerEntries: $(
          "#merchantInfoFeature_feature_div, #sellerProfileTriggerId, #merchant-info, #tabular-buybox",
        )
          .toArray()
          .map((el) => ({
            sourceId: $(el).attr("id"),
            rawText: visibleText($(el)),
          })),
        sellerUrl: absolute($("#sellerProfileTriggerId").attr("href"), url),
        shipping: txt(
          "#deliveryBlockMessage, #deliveryMessageMirId, #mir-layout-DELIVERY_BLOCK-slot-PRIMARY_DELIVERY_MESSAGE_LARGE",
        ),
        coupon: txt(
          "#couponTextpctch, #promoPriceBlockMessage_feature_div, #vpcButton, .couponLabel",
        ),
        badges: $(
          "#acBadge_feature_div, #zeitgeistBadge_feature_div, #climatePledgeFriendlyBadge_feature_div",
        )
          .toArray()
          .map((el) => visibleText($(el)))
          .filter(Boolean),
      }
    : null;

  const reviews = $('[data-hook="review"]')
    .toArray()
    .map((el, index) => {
      const node = $(el),
        ratingRaw = text(
          node,
          '[data-hook="review-star-rating"] .a-icon-alt, [data-hook="cmps-review-star-rating"] .a-icon-alt',
        );
      return {
        index,
        id: node.attr("id") ?? null,
        title: text(node, '[data-hook="review-title"], [data-hook="reviewTitle"]'),
        body: text(node, '[data-hook="review-body"], [data-hook="reviewRichContentContainer"]'),
        ratingRaw,
        rating: ratingNumber(ratingRaw),
        dateRaw: text(node, '[data-hook="review-date"]'),
        verifiedPurchase: node.find('[data-hook="avp-badge"]').length > 0,
        verifiedPurchaseRaw: text(node, '[data-hook="avp-badge"]'),
        helpfulRaw: text(node, '[data-hook="helpful-vote-statement"]'),
        variationRaw: text(node, '[data-hook="format-strip"]'),
        vineRaw: text(node, '[data-hook="vine-review-badge"]'),
        url: absolute(
          node.find('[data-hook="review-title"]').attr("href") || node.find('[data-hook="reviewTitle"]').closest("a").attr("href"),
          url,
        ),
        images: node
          .find('[data-hook="review-image-tile"]')
          .toArray()
          .map((el) => image($(el))),
        rawText: visibleText(node),
      };
    });
  const offers = $("#aod-offer, #aod-pinned-offer, .olpOffer")
    .toArray()
    .map((el, index) => {
      const node = $(el);
      return {
        index,
        price: price(node),
        condition: text(node, "#aod-offer-heading, .olpCondition"),
        seller: text(node, "#aod-offer-soldBy, .olpSellerName"),
        shipping: text(node, "#aod-offer-shipsFrom, .olpShippingInfo"),
        delivery: text(
          node,
          "#mir-layout-DELIVERY_BLOCK-slot-PRIMARY_DELIVERY_MESSAGE_LARGE, .aod-delivery-promise",
        ),
        links: node
          .find("a[href]")
          .toArray()
          .map((el) => link($(el)))
          .filter((x) => x.url),
        rawText: visibleText(node),
      };
    });
  const breadcrumbs = $(
    "#wayfinding-breadcrumbs_feature_div a, .a-breadcrumb a, #zg_browseRoot .zg_selected a",
  )
    .toArray()
    .map((el) => link($(el)));
  const facets = $(
    "#s-refinements > div, #s-refinements .a-section.a-spacing-none",
  )
    .toArray()
    .filter(
      (el) =>
        !$(el).parents(
          "#s-refinements > div, #s-refinements .a-section.a-spacing-none",
        ).length,
    )
    .map((el) => {
      const node = $(el);
      return {
        name: text(node, ".a-text-bold, h2, h3"),
        id: node.attr("id") ?? null,
        options: node
          .find("a[href]")
          .toArray()
          .map((e) => ({
            ...link($(e)),
            selected:
              $(e).find("input[checked], .a-checkbox-fancy.a-checkbox-checked")
                .length > 0,
          })),
        rawText: visibleText(node),
      };
    });
  const categories = links.filter((x) =>
    /(?:[?&](?:node|rh)=|\/b\/?\?|\/zgbs\/|\/gp\/bestsellers\/)/.test(x.url),
  );
  const nextNode = $(
    'a.s-pagination-next, li.a-last:not(.a-disabled) a, a[rel="next"]',
  ).first();
  const previousNode = $(
    'a.s-pagination-previous, li.a-first:not(.a-disabled) a, a[rel="prev"]',
  ).first();
  const nextUrl = absolute(nextNode.attr("href"), url);
  const explicitEnd =
    $(
      '.s-pagination-next.s-pagination-disabled, .s-pagination-next[aria-disabled="true"], li.a-last.a-disabled',
    ).length > 0;
  const pagination = {
    nextUrl,
    previousUrl: absolute(previousNode.attr("href"), url),
    hasExplicitEnd: !nextUrl && explicitEnd,
    currentPageRaw: txt(".s-pagination-selected, .a-pagination .a-selected"),
    rawText: txt(".s-pagination-container, .a-pagination"),
    evidence: nextUrl
      ? "next_link"
      : explicitEnd
        ? "disabled_next_control"
        : "no_pagination_evidence",
  };
  const rawTextRoot = $.root().clone();
  rawTextRoot.find("script, style, noscript").remove();
  const rawText = clean(rawTextRoot.text());
  const context = {
    language: $("html").attr("lang") ?? null,
    deliveryLocationRaw: txt("#glow-ingress-line2, #glow-ingress-line1"),
    deliveryContextRaw: txt("#nav-global-location-popover-link"),
    selectedCurrencyRaw: txt(
      "#icp-touch-link-cop, #icp-nav-flyout .icp-currency-symbol",
    ),
    declaredCurrency:
      $("#currencyOfPreference").attr("value") ||
      $('[name="items[0.base][customerVisiblePrice][currencyCode]"]')
        .first()
        .attr("value") ||
      null,
    resultCountRaw: txt(
      '[data-component-type="s-result-info-bar"], .s-desktop-toolbar',
    ),
    title: emptyToNull(
      clean($("head > title").first().text() || $("title").first().text()),
    ),
  };
  const rankText = txt("#zg-right-col");
  const rankEmptyMessage =
    rankText?.match(
      /Sorry,[^.]*?(?:category|available)[^.]*\.(?:\s*Please[^.]*\.)?/i,
    )?.[0] ?? null;
  const pageMarkers = {
    searchCards: $('[data-component-type="s-search-result"][data-asin]').length,
    rankRoot: $("#zg, #zg-right-col").length > 0,
    rankCards: $(
      '.zg-grid-general-faceout, .zg-carousel-general-faceout, .zg-item-immersion, [id^="p13n-asin-index-"]',
    ).length,
    rankEmptyMessage,
    dealsGrid: $('[data-testid="discount-asin-grid"]').length > 0,
    dealCards: $(
      '[data-testid="discount-asin-grid"] [data-testid="product-card"][data-asin]',
    ).length,
    storeRoot: $(".stores-page, .stores-container").length > 0,
    storeNavigation: $('.stores-page [data-testid="navigation"] a[href]')
      .length,
    storeModules: $(
      '.stores-page [data-testid="editorial-row"], .stores-page [data-testid="product-grid-item"]',
    ).length,
    sellerProfile:
      $("#seller-profile-container, #seller-profile").length > 0 &&
      !!txt("#seller-name, #sellerName"),
    homepageContent: $(
      "#desktop-grid .gw-card-layout, #desktop-grid .a-cardui, #gw-layout .a-cardui, #gwm-Deck .gwm-widget[cel_widget_id], #gwm-window-layout [cel_widget_id]",
    ).length,
    categoryNavigation: $(
      '#leftNav a[href*="node="], #s-refinements a[href*="rh="], #zg_browseRoot a[href]',
    ).length,
    checkpoint: $("#checkpointForm").length > 0,
  };
  const rankings = pageMarkers.rankRoot
    ? {
        heading: txt("#zg_banner_text, #zg-header h1"),
        categoryHeading: txt("#zg-right-col h1, #zg-right-col h2"),
        emptyMessage: rankEmptyMessage,
        categoryLinks: $("#zg-left-col a[href], #zg_browseRoot a[href]")
          .toArray()
          .map((e) => link($(e)))
          .filter((x) => x.url),
        rawText: rankText,
        productCount: products.length,
      }
    : null;
  const deals = pageMarkers.dealsGrid
    ? {
        heading: txt(
          '[data-testid="discount-asin-grid"] h1, [data-testid="discount-asin-grid"] h2',
        ),
        productCount: pageMarkers.dealCards,
        filterOptions: $(
          '[data-testid="discount-asin-grid"] [data-testid^="filter-"]',
        )
          .toArray()
          .map((e) => ({
            id: $(e).attr("data-testid"),
            text: visibleText($(e)),
            selected: $(e).attr("aria-checked") ?? null,
            links: $(e)
              .find("a[href]")
              .toArray()
              .map((a) => link($(a)))
              .filter((x) => x.url),
          })),
        dynamicContinuationObserved:
          $(
            '[data-testid="load-more-footer"], [data-testid="load-more-spinner"]',
          ).length > 0,
      }
    : null;
  const store = pageMarkers.storeRoot
    ? {
        name: $('meta[property="og:title"]').attr("content") ?? null,
        description:
          $('meta[property="og:description"]').attr("content") ?? null,
        url: absolute($('meta[property="og:url"]').attr("content"), url) ?? url,
        heroImage: absolute(
          $('meta[property="og:image"]').attr("content"),
          url,
        ),
        navigation: $('.stores-page [data-testid="navigation"] a[href]')
          .toArray()
          .map((e) => link($(e)))
          .filter((x) => x.url),
        modules: $('.stores-page [data-testid="editorial-row"]')
          .toArray()
          .map((e) => ({
            type: $(e).attr("data-testid"),
            heading: text($(e), "h1, h2, h3"),
            rawText: visibleText($(e)),
            links: $(e)
              .find("a[href]")
              .toArray()
              .map((a) => link($(a)))
              .filter((x) => x.url),
            images: $(e)
              .find("img")
              .toArray()
              .map((a) => image($(a))),
          })),
        productCount: $('.stores-page [data-testid="product-grid-item"]')
          .length,
      }
    : null;
  const homeModuleSelector =
    "#desktop-grid .gw-card-layout, #desktop-grid .a-cardui, #gw-layout .a-cardui, #gwm-Deck .gwm-widget[cel_widget_id], #gwm-window-layout [cel_widget_id]";
  const homepage = pageMarkers.homepageContent
    ? {
        modules: $(homeModuleSelector)
          .toArray()
          .filter((e) => !$(e).parents(homeModuleSelector).length)
          .map((e) => ({
            id: $(e).attr("id") ?? null,
            widgetId: $(e).attr("cel_widget_id") ?? null,
            heading: text($(e), "h1, h2, h3"),
            rawText: visibleText($(e)),
            links: $(e)
              .find("a[href]")
              .toArray()
              .map((a) => link($(a)))
              .filter((x) => x.url),
            images: $(e)
              .find("img")
              .toArray()
              .map((a) => image($(a))),
            videos: $(e)
              .find("video")
              .toArray()
              .map((v) => ({
                src: absolute($(v).attr("src"), url),
                poster: absolute($(v).attr("poster"), url),
                sources: $(v)
                  .find("source")
                  .toArray()
                  .map((s) => ({
                    url: absolute($(s).attr("src"), url),
                    type: $(s).attr("type") ?? null,
                  })),
              })),
          })),
        coverage: {
          scope: "currently rendered homepage modules",
          complete: false,
          personalization:
            "May reflect browsing/session context; no claim of a universal homepage.",
        },
      }
    : null;
  let seller = null;
  if (pageMarkers.sellerProfile) {
    const sellerRoot = $("#seller-profile-container, #seller-profile").first();
    const sellerRatingRaw = txt("#seller-info-feedback-summary .a-icon-alt");
    const businessFields = $("#page-section-detail-seller-info .a-row")
      .toArray()
      .filter((e) => $(e).children(".a-text-bold").length)
      .map((e) => ({
        name: visibleText($(e).children(".a-text-bold").first()).replace(
          /[:：]\s*$/,
          "",
        ),
        value: emptyToNull(
          visibleText($(e).children("span:not(.a-text-bold)")),
        ),
        rawText: visibleText($(e)),
      }));
    const addressLines = $("#page-section-detail-seller-info .indent-left")
      .toArray()
      .map((e) => visibleText($(e)))
      .filter(Boolean);
    let nextControl = null;
    const nextControlRaw = $(
      "#feedback-table-paginator [data-spp-feedback-link-next-page]",
    ).attr("data-spp-feedback-link-next-page");
    if (nextControlRaw) {
      try {
        nextControl = JSON.parse(nextControlRaw);
      } catch {}
    }
    seller = {
      sellerId: (() => {
        try {
          return (
            new URL(url).searchParams.get("seller") ||
            new URL(url).searchParams.get("sellerID")
          );
        } catch {
          return null;
        }
      })(),
      name: txt("#seller-name, #sellerName"),
      logo: $("#seller-logo-img").length ? image($("#seller-logo-img")) : null,
      storefrontUrl: absolute(
        $("#seller-info-storefront-link a[href]").attr("href") ||
          $("#seller-info-storefront-link").attr("href"),
        url,
      ),
      ratingRaw: sellerRatingRaw,
      rating: ratingNumber(sellerRatingRaw),
      feedbackSummary: txt("#seller-info-feedback-summary"),
      about: txt(
        "#spp-expander-about-seller .spp-expander-more-content, #spp-expander-about-seller",
      ),
      ratingPeriods: $(
        "#seller-feedback-summary-rating #rating-thirty, #seller-feedback-summary-rating #rating-ninety, #seller-feedback-summary-rating #rating-year, #seller-feedback-summary-rating #rating-lifetime",
      )
        .toArray()
        .map((e) => ({
          sourceId: $(e).attr("id"),
          ratingRaw: text($(e), ".ratings-reviews"),
          rating: parseNumber(text($(e), ".ratings-reviews"), market),
          countRaw: text($(e), ".ratings-reviews-count"),
          count: parseNumber(text($(e), ".ratings-reviews-count"), market),
          rawText: visibleText($(e)),
        })),
      ratingHistogram: $("#ratingHistogram tr")
        .toArray()
        .map((e) => ({
          sourceId: $(e).attr("id") ?? null,
          label: visibleText($(e).find("td").first()),
          percentRaw:
            $(e).find('[role="progressbar"]').attr("aria-label") ?? null,
          percent: parseNumber(
            $(e).find('[role="progressbar"]').attr("aria-valuenow"),
            market,
          ),
          rawText: visibleText($(e)),
        })),
      business: {
        fields: businessFields,
        name:
          businessFields.find((f) => /business name/i.test(f.name))?.value ??
          null,
        addressLines,
        source: "public Detailed Seller Information section",
      },
      contact: {
        phone: txt("#seller-contact-phone"),
        rawText: txt("#seller-phone-number"),
        links: $("#seller-contact-button a[href]")
          .toArray()
          .map((e) => link($(e)))
          .filter((x) => x.url),
      },
      policies: $(
        "#page-section-return-refunds, #page-section-atoz, #page-section-shipping-policies, #page-section-other-policies, #page-section-help",
      )
        .toArray()
        .map((e) => ({
          sourceId: $(e).attr("id"),
          heading: text($(e), "h2, h3"),
          rawText: visibleText($(e)),
          links: $(e)
            .find("a[href]")
            .toArray()
            .map((a) => link($(a)))
            .filter((x) => x.url),
        })),
      feedback: $("#feedback-table .feedback-row")
        .toArray()
        .filter((e) => $(e).attr("id") !== "feedback-row-template")
        .map((e, index) => ({
          index,
          ratingRaw: text($(e), ".feedback-stars .a-icon-alt"),
          rating: ratingNumber(text($(e), ".feedback-stars .a-icon-alt")),
          body: text(
            $(e),
            ".feedback-text .expandable-expanded-text, .feedback-text",
          ),
          dateAndAttributionRaw: text($(e), ".feedback-rater"),
          rawText: visibleText($(e)),
        })),
      feedbackPagination: {
        nextControl,
        nextControlRaw,
        mode: nextControl ? "observed_ajax_control_not_executed" : "unknown",
        complete: false,
      },
      rawText: visibleText(sellerRoot),
    };
  }
  const observedFields = [];
  const visit = (value, prefix) => {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      (Array.isArray(value) && value.length === 0)
    )
      return;
    if (Array.isArray(value)) {
      observedFields.push(prefix);
      value.forEach((v) => visit(v, `${prefix}[]`));
    } else if (typeof value === "object")
      Object.entries(value).forEach(([k, v]) =>
        visit(v, prefix ? `${prefix}.${k}` : k),
      );
    else observedFields.push(prefix);
  };
  const data = {
    title: context.title,
    canonicalUrl: absolute($('link[rel="canonical"]').attr("href"), url),
    products,
    product,
    rankings,
    deals,
    store,
    homepage,
    seller,
    pageMarkers,
    reviews,
    offers,
    breadcrumbs,
    facets,
    categories,
    links,
    images,
    embeddedJson,
    variants,
    variantAsins,
    pagination,
    context,
    rawText,
  };
  visit(data, "");
  const missingSections = [];
  const family = operation.replace(/^(?:amazon_)/, "");
  if (/product|detail/.test(family) && !product)
    missingSections.push("product");
  if (
    /search|bestseller|new_release|mover|most_wished|gift/.test(family) &&
    !products.length
  )
    missingSections.push("products");
  if (/review/.test(family) && !reviews.length) missingSections.push("reviews");
  if (/offer/.test(family) && !offers.length) missingSections.push("offers");
  if (family === "deals" && (!deals || !deals.productCount))
    missingSections.push("deals.products");
  if (family === "store" && (!store || !pageMarkers.storeModules))
    missingSections.push("store");
  if (family === "seller" && !pageMarkers.sellerProfile)
    missingSections.push("seller_profile");
  if (family === "homepage" && !pageMarkers.homepageContent)
    missingSections.push("homepage_modules");
  if (
    family === "category" &&
    !pageMarkers.searchCards &&
    !pageMarkers.categoryNavigation
  )
    missingSections.push("category_content");
  if (product)
    for (const field of [
      "price",
      "description",
      "aPlus",
      "specifications",
      "availability",
      "seller",
    ]) {
      const value = product[field];
      if (
        value === null ||
        (Array.isArray(value) && !value.length) ||
        (field === "price" && value.raw === null)
      )
        missingSections.push(`product.${field}`);
    }
  return {
    ...data,
    coverage: {
      observedFields: [...new Set(observedFields)].sort(),
      missingSections,
      warnings: [
        ...parseWarnings,
        ...(rankEmptyMessage
          ? [
              `Ranking page explicitly reports no records for this category: ${rankEmptyMessage}`,
            ]
          : []),
        ...(deals?.dynamicContinuationObserved
          ? [
              "Deal grid has dynamic continuation controls; only currently rendered cards are captured.",
            ]
          : []),
        "HTML snapshot coverage only; absent elements do not establish that Amazon has no such data.",
        "Embedded JSON includes valid JSON scripts and selected JSON-valued variation literals; arbitrary JavaScript is retained only in the original HTML.",
        ...(pagination.evidence === "no_pagination_evidence"
          ? [
              "No explicit pagination endpoint was observed; collection completeness is unknown.",
            ]
          : []),
      ],
    },
  };
}
