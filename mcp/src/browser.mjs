import {
  scheduler,
  sessionDir,
  readSettings,
  writeSettings,
} from "./sessions.mjs";
import { chromium } from "playwright-core";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MARKETS, marketOf, validateUrl } from "./markets.mjs";
export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const DATA = path.resolve(
  process.env.AMAZON_DATA_DIR || path.join(ROOT, "var"),
);
const EXECUTABLE = process.env.AMAZON_CHROME_PATH;
const sessions = new Map();
export const exclusive = (market, fn) =>
  scheduler.run(marketOf(market).code, fn);
export async function browserContext(market, headed = false) {
  const m = marketOf(market),
    code = m.code;
  let session = sessions.get(code);
  if (session && headed && !session.visible) {
    await session.context.close();
    sessions.delete(code);
    session = null;
  }
  if (!session) {
    const dir = sessionDir(DATA, code);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const context = await chromium.launchPersistentContext(
      path.join(dir, "browser-profile"),
      {
        ...(EXECUTABLE ? { executablePath: EXECUTABLE } : { channel: "chrome" }),
        headless: !headed,
        locale: m.locale,
        timezoneId: "UTC",
        viewport: { width: 1440, height: 1000 },
        serviceWorkers: "block",
        acceptDownloads: false,
        args: ["--disable-background-networking"],
      },
    );
    context.setDefaultTimeout(10000);
    context.setDefaultNavigationTimeout(45000);
    session = {
      context,
      visible: headed,
      lastRequest: 0,
      lastUsed: Date.now(),
    };
    sessions.set(code, session);
    context.on("close", () => {
      if (sessions.get(code) === session) sessions.delete(code);
    });
  }
  session.lastUsed = Date.now();
  return session.context;
}
export async function browserStatus() {
  const markets = await Promise.all(
    MARKETS.map(async (m) => ({
      market: m.code,
      profilePath: path.join(sessionDir(DATA, m.code), "browser-profile"),
      browserRunning: sessions.has(m.code),
      visible: sessions.get(m.code)?.visible || false,
      settings: await readSettings(DATA, m.code),
    })),
  );
  return {
    sessionIsolation: "one persistent profile and queue per marketplace",
    queue: scheduler.status(),
    markets,
    browserRunning: sessions.size > 0,
    rateLimitMs: 2500,
    legacyProfile: "preserved, not copied into independent market sessions",
  };
}
export async function closeMarket(market) {
  return exclusive(market, async () => {
    await sessions.get(marketOf(market).code)?.context.close();
  });
}
export async function shutdownBrowser() {
  await Promise.all([...sessions.values()].map((s) => s.context.close()));
}
const idleTimer = setInterval(() => {
  for (const [code, s] of sessions)
    if (
      !s.visible &&
      Date.now() - s.lastUsed > 120000 &&
      !scheduler.status().markets.includes(code)
    )
      void closeMarket(code);
}, 30000);
idleTimer.unref();
export async function openSession(input) {
  return exclusive(input.market, async () => {
    const m = marketOf(input.market);
    const url = validateUrl(input.url || `https://www.${m.domain}/`, m);
    const c = await browserContext(m.code, true);
    const p = await c.newPage();
    await p
      .goto(url, { waitUntil: "domcontentloaded", timeout: 45000 })
      .catch(() => {});
    await p.bringToFront();
    return {
      status: "user_action_available",
      market: m.code,
      url: redactUrl(p.url()),
      instructions:
        "独立浏览器已打开。可手动设置收货地或登录，然后重新 query(refresh:true)。不要向聊天发送密码、Cookie 或验证码。",
      ...(await browserStatus()),
    };
  });
}
export function classifyPage({ url, status, html }) {
  // Amazon's ordinary 404 page includes an API notice in an HTML comment.
  // Hidden commentary is not an interactive access challenge.
  html = String(html || "").replace(/<!--[\s\S]*?-->/g, "");
  if (/\/(?:ap\/signin|ap\/cvf|ax\/claim|a\/c\/r)/i.test(url))
    return "login_required";
  if (
    /\/checkpoint(?:\/|$)/i.test(url) ||
    /checkpointForm|Check the box to continue|I am human/i.test(html || "")
  )
    return "challenge";
  if (status === 429) return "rate_limited";
  if (
    /validateCaptcha|captchacharacters|robot check|not a robot|automated access|Enter the characters you see below|输入您在下方看到的字符/i.test(
      html,
    )
  )
    return "challenge";
  if (status >= 400) return "http_error";
  if (!html || html.length < 500) return "empty";
  return "ok";
}
export function classifyCapture(observation, market) {
  const state = classifyPage(observation);
  if (["login_required", "challenge"].includes(state)) return state;
  try {
    validateUrl(observation.url, market);
  } catch {
    return "redirect_out_of_scope";
  }
  return state;
}
// Credentials are not returned or persisted in data artifacts. Browser profile is local only.
export function redactHtml(html) {
  return html
    .replace(/<input\b[^>]*>/gi, (tag) => {
      if (
        !/(?:name|id)\s*=\s*["']?[^\s"'>]*(?:token|csrf|password|session|secret)/i.test(
          tag,
        )
      )
        return tag;
      return tag.replace(
        /(\bvalue\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/i,
        '$1"[REDACTED]"',
      );
    })
    .replace(
      /((?:["'])(?:[^"']*(?:csrf|token|password|secret)[^"']*)(?:["'])\s*:\s*["'])[^"']*/gi,
      "$1[REDACTED]",
    )
    .replace(
      /([?&](?:amp;)?(?:token|sessionToken|access_token|authToken|signature)=)[^&"\'\s<>]+/gi,
      "$1[REDACTED]",
    );
}

export async function capture(url, market, { operation } = {}) {
  return exclusive(market.code, async () => {
    const c = await browserContext(market.code);
    const session = sessions.get(market.code);
    const wait = Math.max(0, 2500 - (Date.now() - session.lastRequest));
    if (wait) await new Promise((r) => setTimeout(r, wait));
    session.lastRequest = Date.now();
    const p = await c.newPage();
    await p.setExtraHTTPHeaders({ "Accept-Language": market.locale });
    const network = [];
    const pending = [];
    let totalBytes = 0,
      omitted = 0,
      blockedUrl = null;
    const maxBody = 2 * 1024 * 1024,
      maxTotal = 12 * 1024 * 1024;
    await p.route("**/*", async (route) => {
      const req = route.request();
      if (req.isNavigationRequest() && req.frame() === p.mainFrame()) {
        try {
          validateUrl(req.url(), market);
        } catch {
          blockedUrl = req.url();
          return route.abort("blockedbyclient");
        }
      }
      return route.continue();
    });
    p.on("response", (response) => {
      const req = response.request();
      let u;
      try {
        u = new URL(response.url());
      } catch {
        return;
      }
      if (
        ![market.domain, `www.${market.domain}`].includes(u.hostname) ||
        !["document", "xhr", "fetch"].includes(req.resourceType())
      )
        return;
      if (/\/(?:ap|cart|checkout|gp\/buy|hz\/contact-us)/i.test(u.pathname))
        return;
      const entry = {
        url: redactUrl(u.href),
        method: req.method(),
        status: response.status(),
        resourceType: req.resourceType(),
        contentType: response.headers()["content-type"] || "",
        bodyState: "not_requested",
      };
      if (network.length >= 300) {
        omitted++;
        return;
      }
      network.push(entry);
      if (
        !entry.contentType.includes("json") &&
        !/^\/gp\/product\/ajax\/aodAjax/.test(u.pathname)
      )
        return;
      pending.push(
        (async () => {
          try {
            const len = Number(response.headers()["content-length"] || 0);
            if (len > maxBody || totalBytes >= maxTotal) {
              entry.bodyState = "budget_exceeded";
              omitted++;
              return;
            }
            const body = await response.body();
            if (body.length > maxBody || totalBytes + body.length > maxTotal) {
              entry.bodyState = "budget_exceeded";
              omitted++;
              return;
            }
            totalBytes += body.length;
            entry.bodyState = "captured";
            entry.bodyText = redactHtml(body.toString("utf8"));
            try {
              entry.json = JSON.parse(entry.bodyText);
            } catch {
              entry.bodyState = "captured_non_json";
            }
          } catch {
            entry.bodyState = "unavailable";
            omitted++;
          }
        })(),
      );
    });
    let response = null,
      error = null;
    const actions = [];
    try {
      response = await p.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await p.waitForTimeout(1800);
      if (operation === "offers" && !blockedUrl) {
        const ingress = p.locator("#aod-ingress-link");
        if (await ingress.count()) {
          try {
            await ingress.first().click({ timeout: 8000 });
            await p.waitForTimeout(1200);
            actions.push({
              action: "open_other_seller_offers",
              status: "completed",
            });
          } catch (e) {
            actions.push({
              action: "open_other_seller_offers",
              status: "failed",
              message: e.message.split("\n")[0],
            });
          }
        }
      } // bounded settling, no infinite-scroll completeness claim
    } catch (e) {
      error = e.message.split("\n")[0];
    }
    const finalUrl = blockedUrl || p.url();
    try {
      validateUrl(finalUrl, market);
    } catch {
      blockedUrl = finalUrl;
    }
    let html = "";
    try {
      if (!blockedUrl) html = redactHtml(await p.content());
    } catch {}
    const state = classifyCapture(
      { url: finalUrl, status: response?.status(), html },
      market,
    );
    await Promise.race([
      Promise.allSettled(pending),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
    const configuredLocation = await readSettings(DATA, market.code);
    let deliveryHeader = null;
    try {
      deliveryHeader = await p
        .locator("#nav-global-location-popover-link")
        .innerText({ timeout: 1500 });
    } catch {}
    const location = {
      requestedPostalCode: configuredLocation?.requestedPostalCode || null,
      observedHeader: deliveryHeader,
      verified:
        !!configuredLocation?.requestedPostalCode &&
        postalMatches(deliveryHeader, configuredLocation.requestedPostalCode),
    };
    await writeSettings(DATA, market.code, {
      lastObservedHeader: deliveryHeader,
      lastVerifiedAt: new Date().toISOString(),
      verified: location.verified,
    });
    const result = {
      currencyPreference: configuredLocation.currencyPreference || null,
      location,
      requestedUrl: redactUrl(url),
      url: redactUrl(finalUrl),
      httpStatus: response?.status() || null,
      status: state,
      error,
      actions,
      html,
      network: structuredClone(network),
      networkCoverage: {
        maxTransactions: 300,
        maxBodyBytes: maxBody,
        maxTotalBodyBytes: maxTotal,
        omissions: omitted,
        selectedTypes: ["document", "xhr", "fetch"],
        bodySelection:
          "same-market JSON and observed AOD HTML, excludes account/cart; not a full HAR",
        complete: false,
      },
      capturedAt: new Date().toISOString(),
    };
    await p.close();
    return result;
  });
}

export const DEFAULT_LOCATIONS = {
  US: { city: "New York", postalCode: "10001" },
  CA: { city: "Toronto", postalCode: "M5V 2T6" },
  UK: { city: "London", postalCode: "SW1A 1AA" },
  DE: { city: "Berlin", postalCode: "10115" },
  FR: { city: "Paris", postalCode: "75001" },
  IT: { city: "Roma", postalCode: "00187" },
  ES: { city: "Madrid", postalCode: "28001" },
  JP: { city: "Tokyo", postalCode: "100-0001" },
  AU: { city: "Sydney", postalCode: "2000" },
};
const compactPostal = (s) =>
  String(s || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
export async function setLocation({ market, postalCode, city }) {
  return exclusive(market, async () => {
    const m = marketOf(market);
    if (
      typeof postalCode !== "string" ||
      !/^[A-Za-z0-9 -]{1,20}$/.test(postalCode)
    )
      throw Object.assign(
        new Error(
          "postalCode must be 1..20 letters, numbers, spaces or hyphens",
        ),
        { statusCode: 400 },
      );
    validatePostal(m.code, postalCode);
    const c = await browserContext(m.code);
    const p = await c.newPage();
    await p.setExtraHTTPHeaders({ "Accept-Language": m.locale });
    let result = {
      market: m.code,
      requestedPostalCode: postalCode,
      verified: false,
      source: "Amazon delivery-location dialog",
      checkedAt: new Date().toISOString(),
    };
    try {
      const response = await p.goto(
        `https://www.${m.domain}/s?k=coffee&currency=${m.currency}`,
        {
          waitUntil: "load",
          timeout: 45000,
        },
      );
      await p.waitForTimeout(1700);
      const state = classifyPage({
        url: redactUrl(p.url()),
        status: response?.status(),
        html: await p.content().catch(async () => {
          await p.waitForTimeout(700);
          return p.content();
        }),
      });
      if (state !== "ok") {
        result.status = state;
        return result;
      }
      try {
        validateUrl(p.url(), m);
      } catch {
        result.status = "redirect_out_of_scope";
        result.finalUrl = redactUrl(p.url());
        return result;
      }
      const before = await p
        .locator("#nav-global-location-popover-link")
        .innerText();
      result.before = before;
      if (
        postalMatches(before, postalCode) &&
        (m.code !== "AU" ||
          !city ||
          before.toLowerCase().includes(city.toLowerCase()))
      ) {
        result.observedHeader = before;
        result.verified = true;
        result.status = "applied";
        return result;
      }
      await p
        .locator("#nav-global-location-popover-link")
        .click({ timeout: 10000 });
      const code = compactPostal(postalCode);
      if (m.code === "AU") {
        const input = p.locator("#GLUXPostalCodeWithCity_PostalCodeInput");
        await input.waitFor({ timeout: 12000 });
        await input.fill("");
        await input.pressSequentially(postalCode, { delay: 90 });
        const dropdown = p.locator("#GLUXPostalCodeWithCity_DropdownList");
        await p.waitForFunction(
          () =>
            document.querySelectorAll(
              "#GLUXPostalCodeWithCity_DropdownList option",
            ).length > 1,
          {},
          { timeout: 10000 },
        );
        const choices = await dropdown
          .locator("option")
          .evaluateAll((es) =>
            es
              .map((e) => ({ value: e.value, label: e.textContent.trim() }))
              .filter((x) => !x.label.toLowerCase().includes("select")),
          );
        const desired =
          city ||
          (code === compactPostal(DEFAULT_LOCATIONS.AU.postalCode)
            ? DEFAULT_LOCATIONS.AU.city
            : null);
        const choice =
          choices.find(
            (x) => desired && x.label.toLowerCase() === desired.toLowerCase(),
          ) || (choices.length === 1 ? choices[0] : null);
        if (!choice) {
          result.status = "city_required";
          result.cityChoices = choices;
          return result;
        }
        result.city = choice.label;
        await dropdown.selectOption(choice.value);
        await p
          .locator("#GLUXPostalCodeWithCityApplyButton input")
          .click({ timeout: 10000 });
      } else {
        const inputs = p.locator('input[id^="GLUXZipUpdateInput"]:visible');
        await inputs.first().waitFor({ timeout: 12000 });
        const count = await inputs.count();
        if (count === 1) await inputs.first().fill(postalCode);
        else if (count === 2) {
          await inputs.nth(0).fill(code.slice(0, 3));
          await inputs.nth(1).fill(code.slice(3));
        } else throw new Error("Unsupported delivery dialog input shape");
        await p
          .locator('input[aria-labelledby="GLUXZipUpdate-announce"]')
          .click({ timeout: 10000 });
      }
      await p.waitForTimeout(1200);
      const confirm = p.locator("#GLUXConfirmClose:visible");
      if (await confirm.count()) {
        await confirm.click({ timeout: 2500 }).catch(() => {});
        await p.waitForTimeout(800);
      }
      const done = p.locator(".a-popover-footer button:visible");
      if (await done.count()) {
        await done
          .first()
          .click({ timeout: 2500 })
          .catch(() => {});
        await p.waitForTimeout(400);
      }
      await p.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
      await p.waitForTimeout(1000);
      result.observedHeader = (
        await p.locator("#nav-global-location-popover-link").innerText()
      )
        .replace(/\s+/g, " ")
        .trim();
      result.verified = postalMatches(result.observedHeader, postalCode);
      result.status = result.verified ? "applied" : "unverified";
      if (!result.verified)
        result.warning =
          "Postal code is not fully visible in the refreshed delivery header; verify manually before treating data as local.";
      await c.storageState({
        path: path.join(sessionDir(DATA, m.code), "session-state.json"),
      });
      await fs.chmod(
        path.join(sessionDir(DATA, m.code), "session-state.json"),
        0o600,
      );
    } catch (e) {
      result.status = "unavailable";
      result.error = e.message.split("\n")[0];
      try {
        result.observedHeader = await p
          .locator("#nav-global-location-popover-link")
          .innerText({ timeout: 1500 });
        result.verified = postalMatches(result.observedHeader, postalCode);
        if (result.verified) result.status = "applied";
      } catch {}
    } finally {
      try {
        await c.storageState({
          path: path.join(sessionDir(DATA, m.code), "session-state.json"),
        });
        await fs.chmod(
          path.join(sessionDir(DATA, m.code), "session-state.json"),
          0o600,
        );
      } catch {}
      await p.close();
      await writeSettings(DATA, m.code, result);
    }
    return result;
  });
}

export function redactUrl(value) {
  try {
    const u = new URL(value);
    u.username = "";
    u.password = "";
    for (const k of [...u.searchParams.keys()])
      if (/token|password|secret|session|auth|signature|credential/i.test(k))
        u.searchParams.set(k, "[REDACTED]");
    return u.href;
  } catch {
    return value;
  }
}
export function validatePostal(market, postalCode) {
  const code = compactPostal(postalCode);
  const patterns = {
    US: /^\d{5}(?:\d{4})?$/,
    CA: /^[A-Z]\d[A-Z]\d[A-Z]\d$/,
    UK: /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/,
    DE: /^\d{5}$/,
    FR: /^\d{5}$/,
    IT: /^\d{5}$/,
    ES: /^\d{5}$/,
    JP: /^\d{7}$/,
    AU: /^\d{4}$/,
  };
  if (!patterns[market]?.test(code))
    throw Object.assign(new Error("Invalid postal code format for " + market), {
      statusCode: 400,
    });
  return code;
}
export function postalMatches(header, postalCode) {
  const code = compactPostal(postalCode);
  if (!code) return false;
  const pattern = new RegExp(
    "(^|[^A-Z0-9])" + code.split("").join("[\\s-]*") + "(?![A-Z0-9])",
    "i",
  );
  return pattern.test(
    String(header || "").replace(/[\u200b-\u200f\ufeff]/g, ""),
  );
}

export async function setCurrency({ market, currency }) {
  const m = marketOf(market);
  if (!/^(USD|CAD|AUD|GBP|EUR|JPY)$/.test(currency))
    throw Object.assign(new Error("Unsupported display currency"), {
      statusCode: 400,
    });
  return exclusive(m.code, async () => {
    const c = await browserContext(m.code),
      p = await c.newPage();
    const result = {
      market: m.code,
      requestedCurrency: currency,
      verified: false,
      checkedAt: new Date().toISOString(),
      method: "Amazon public display-preference form",
    };
    try {
      const response = await p.goto(
        `https://www.${m.domain}/customer-preferences/edit?ref_=footer_cop&preferencesReturnUrl=%2F`,
        { waitUntil: "domcontentloaded", timeout: 45000 },
      );
      await p.waitForTimeout(800);
      result.url = redactUrl(p.url());
      const state = classifyPage({
        url: p.url(),
        status: response?.status(),
        html: await p.content(),
      });
      if (state !== "ok") {
        result.status = state;
        return result;
      }
      if (new URL(p.url()).hostname !== `www.${m.domain}`) {
        result.status = "redirect_out_of_scope";
        return result;
      }
      const form = p.locator("#international-customer-select-preferences-form");
      const radio = form.locator(`input[name="cop"][value="${currency}"]`),
        dropdown = form.locator("#icp-currency-dropdown");
      if (await radio.count()) await radio.check({ force: true });
      else if (await dropdown.count()) await dropdown.selectOption(currency);
      else {
        result.status = "no_currency_control";
        return result;
      }
      await p
        .locator('#icp-save-button input[type="submit"]')
        .click({ timeout: 10000 });
      await p.waitForTimeout(1000);
      const verifyResponse = await p.goto(
        `https://www.${m.domain}/customer-preferences/edit?ref_=footer_cop&preferencesReturnUrl=%2F`,
        { waitUntil: "domcontentloaded" },
      );
      const verifiedState = classifyPage({
        url: p.url(),
        status: verifyResponse?.status(),
        html: await p.content(),
      });
      if (verifiedState !== "ok") {
        result.status = verifiedState;
        return result;
      }
      if (new URL(p.url()).hostname !== `www.${m.domain}`) {
        result.status = "redirect_out_of_scope";
        return result;
      }
      result.observedCurrency = await p
        .locator('input[name="cop"]:checked')
        .first()
        .getAttribute("value")
        .catch(() => null);
      if (!result.observedCurrency)
        result.observedCurrency = await p
          .locator("#icp-currency-dropdown")
          .inputValue()
          .catch(() => null);
      result.verified = result.observedCurrency === currency;
      result.status = result.verified ? "applied" : "unverified";
    } catch (e) {
      result.status = "unavailable";
      result.error = e.message.split("\n")[0];
    } finally {
      await p.close();
      await writeSettings(DATA, m.code, {
        expectedCurrency: currency,
        currencyPreference: result,
      });
    }
    return result;
  });
}
