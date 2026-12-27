const { chromium, webkit } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

const sizes = [
  [320, 568],
  [568, 320],
  [375, 667],
  [667, 375],
  [430, 932],
  [932, 430],
];

async function checkLayout(p) {
  const result = await p.evaluate(() => {
    const root = document.getElementById("root");
    const scroll =
      document.getElementById("track-scroll") ||
      document.getElementById("route-options");
    const overflow = [document.documentElement, root, scroll]
      .filter(Boolean)
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.id || el.nodeName);
    const small = Array.from(
      document.querySelectorAll('[aria-label],[role="radio"],[role="button"]'),
    )
      .filter(
        (el) => el.clientWidth && (el.offsetWidth < 44 || el.offsetHeight < 44),
      )
      .map(
        (el) => el.getAttribute("aria-label") || el.textContent.slice(0, 30),
      );
    return { overflow, small };
  });
  assert.deepEqual(result, { overflow: [], small: [] });
}

async function visible(p, locator) {
  const box = await locator.boundingBox();
  assert(box, "Missing element");
  const { width, height } = p.viewportSize();
  assert(
    box.x >= -1 &&
      box.y >= -1 &&
      box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1,
    JSON.stringify(box),
  );
  assert(
    await locator.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        b.left + b.width / 2,
        b.top + b.height / 2,
      );
      return el.contains(top) || top?.contains(el);
    }),
    "Covered control",
  );
}

async function run(browser, url, width, height, engine) {
  const p = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const text = (s) => p.getByText(s, { exact: true }).first();
  const label = (s) => p.getByLabel(s, { exact: true }).first();
  const tap = (s) => text(s).tap();
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(true)),
          ),
        ),
    );
  const snap = (state) =>
    p.screenshot({
      path: "dist/" + engine + "-" + width + "-" + state + ".png",
    });
  try {
    await p.route("https://vector.openstreetmap.org/**",r=>r.fulfill({status:204,headers:{"access-control-allow-origin":"*"}}));await p.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    await p.goto(url);
    await text("Skip").waitFor();
    await checkLayout(p);
    await snap("welcome");
    await tap("Skip");
    await text("Demo").waitFor();
    // Mock the usable area. The emulated browser does not have a real iOS notch.
    if (width === 430 || width === 932) {
      await p.addStyleTag({
        content:
          "@media (orientation:portrait){#root{padding:59px 0 34px}} @media (orientation:landscape){#root{padding:0 59px 21px}}",
      });
    }
    assert.match(
      await p.locator("meta[name=viewport]").getAttribute("content"),
      /viewport-fit=cover/,
    );
    await p.evaluate(() => document.fonts.ready);
    await checkLayout(p);
    await frame();
    const map = await label("OpenStreetMap").boundingBox();
    assert(
      map.width >= width - (width === 932 ? 118 : 1) &&
        map.height >= height - (width === 430 ? 94 : width === 932 ? 22 : 1),
    );
    await visible(p, text("Use my location"));
    await visible(p, text("Play"));
    await snap("plan");
    await p.route("https://photon.komoot.io/**", (r) =>
      r.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          features: Array.from({ length: 5 }, (_, i) => ({
            geometry: { coordinates: [-0.12, 51.51] },
            properties: {
              name: "Station " + i,
              city: "London",
              country: "United Kingdom",
            },
          })),
        },
      }),
    );
    const search = label("Search destination");
    await search.tap();
    await search.fill("Station");
    const option = p.getByRole("option").last();
    await option.waitFor();
    await checkLayout(p);
    await option.tap();
    assert.equal(await search.inputValue(), "Station 4");
    await label("Clear destination").tap();
    assert.equal(await search.inputValue(), "");

    await tap(width > height ? "Drive" : "Walk");
    await tap("Demo");
    await tap("Try a silent sample trip");
    await text("Fastest").waitFor();
    await frame();
    await checkLayout(p);
    await visible(p, text("Start"));
    await visible(p, label("Save route"));
    await snap("preview");
    await tap("The long way");
    assert.equal(
      await p.getByRole("radio").last().getAttribute("aria-checked"),
      "true",
    );
    await text(width > height ? "15 min, 2.2 mi" : "24 min, 1.2 mi").waitFor();
    await visible(p, text("Start"));
    // Resize while staying on the same selected route, including a shorter visible height.
    await p.setViewportSize({ width, height: height - 60 });
    await frame();
    const panel = await p.locator("#route-options").evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return { max: el.scrollHeight - el.clientHeight, top: el.scrollTop };
    });
    if (panel.max > 1) assert(panel.top > 0, "Options panel cannot scroll");
    await visible(p, text("Start"));
    await p.setViewportSize({ width: height, height: width });
    await frame();
    await checkLayout(p);
    await visible(p, text("Start"));
    await p.setViewportSize({ width, height });
    await frame();
    await tap("Start");
    await text("Exit").waitFor();
    await label("Pause").waitFor();
    await checkLayout(p);
    await visible(p, text("Exit"));
    await visible(p, label("Next track"));
    if (width === 932 || width === 430) {
      const exit = await text("Exit").boundingBox();
      assert(exit.y + exit.height <= height - (width === 430 ? 34 : 21));
      assert(exit.x + exit.width <= width - (width === 932 ? 59 : 0));
    }
    await snap("live");
    await label("Pause").tap();
    await label("Play").tap();
    await label("Pause").waitFor();
    await label("Next track").tap();
    await text("Light Years").waitFor();
    await tap("Exit");
    await text("Along the way").waitFor();
    await tap("Light Years");
    p.once("dialog", (d) => d.dismiss());
    await tap("Delete trip");
    await checkLayout(p);
    await tap("History");
    await tap("Plan");
    await text("Demo").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      engine,
      width,
      height,
      "layout, rotation, alternate, playback, exit and history passed",
    );
  } catch (e) {
    await snap("failure");
    throw e;
  } finally {
    await p.close();
  }
}

async function fallbacks(browser, url, engine) {
  const p = await browser.newPage({
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  const tap = (s) => p.getByText(s, { exact: true }).first().tap();
  const input = p.getByLabel("Sample destination name");
  try {
    await p.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
      Object.defineProperty(window.crypto, "randomUUID", { value: undefined });
      Object.defineProperty(navigator, "wakeLock", { value: undefined });
    });
    await p.route("https://vector.openstreetmap.org/**",r=>r.fulfill({status:204,headers:{"access-control-allow-origin":"*"}}));await p.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    await p.goto(url);
    await tap("Skip");
    await tap("Demo");
    await input.tap();
    await input.fill("A".repeat(100));
    assert(
      Number.parseFloat(
        await input.evaluate((el) => getComputedStyle(el).fontSize),
      ) >= 16,
    );
    // Synthetic visual viewport geometry, not an iOS keyboard.
    await p.evaluate(() => {
      const v = window.visualViewport;
      Object.defineProperty(v, "height", { value: 260, configurable: true });
      Object.defineProperty(v, "pageTop", { value: 30, configurable: true });
      v.dispatchEvent(new Event("resize"));
    });
    await p.waitForFunction(
      () => document.getElementById("root").offsetHeight === 260,
    );
    const box = await input.boundingBox();
    assert(box.y >= 30 && box.y + box.height <= 290, JSON.stringify(box));
    await p.evaluate(() => {
      const v = window.visualViewport;
      delete v.height;
      delete v.pageTop;
      v.dispatchEvent(new Event("resize"));
    });
    await input.press("Enter");
    await p.getByText("Fastest").waitFor();
    await checkLayout(p);
    await p.getByLabel("Save route").tap();
    const name = p.getByLabel("Route name");
    await name.tap();
    await name.fill("Keyboard test");
    await name.press("Enter");
    await p.waitForFunction(() => document.activeElement.tagName !== "INPUT");
    await p.getByRole("button", { name: "Save route", exact: true }).tap();
    await p.getByText(/Storage unavailable/).waitFor();
    await tap("Keyboard test");
    await tap("Use route");
    await tap("Start");
    await p.getByLabel("Pause").waitFor();
    await tap("Exit");
    await p.getByText("Along the way").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      engine,
      "visual viewport shrink and pan, form submission, blocked storage, missing UUID and no wake lock passed",
    );
  } finally {
    await p.close();
  }
}
module.exports = async (url) => {
  const engines = [["chrome", chromium, { channel: "chrome", headless: true }]];
  if (fs.existsSync(webkit.executablePath()))
    engines.push(["webkit", webkit, { headless: true }]);
  else console.log("WebKit binary unavailable, skipped");
  for (const [name, engine, options] of engines) {
    const browser = await engine.launch(options);
    try {
      for (const [width, height] of sizes)
        await run(browser, url, width, height, name);
      await fallbacks(browser, url, name);
    } finally {
      await browser.close();
    }
  }
};
