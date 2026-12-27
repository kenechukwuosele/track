// Optional screenshot check. Uses an existing Playwright and Chrome installation.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path");
const pilot = process.argv.includes("--pilot");
const root = path.resolve(
  process.argv.includes("--onboarding") ? "dist/onboarding" : process.argv.includes("--map")
    ? "dist/map-first"
    : process.argv.includes("--site")
      ? "dist/pages-site"
      : pilot
        ? "dist/pilot/track"
        : process.argv.includes("--combined")
          ? "dist/native"
          : "dist/web",
);
const output = process.argv.includes("--local")
  ? "dist/test-previews"
  : "previews";
const server = require("node:http").createServer((req, res) => {
  let url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (pilot && url.startsWith("/track/")) url = url.slice(6);
  else if (pilot && url !== "/favicon.ico") {
    res.writeHead(404);
    res.end();
    return;
  }
  if (url === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const file = path.resolve(root, "." + (url === "/" ? "/index.html" : url));
  if (
    !file.startsWith(root + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    { ".js": "text/javascript", ".html": "text/html", ".ttf": "font/ttf" }[
      path.extname(file)
    ] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
server.listen(0, "127.0.0.1", async () => {
  let browser;
  try {
    const base =
      "http://127.0.0.1:" + server.address().port + (pilot ? "/track/" : "/");
    if (process.argv.includes("--spotify"))
      return await require("./spotify-preview.cjs")(base);
    if (process.argv.includes("--mobile")) {
      await require("./mobile.cjs")(base);
      return;
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.log(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    if (process.argv.includes("--visual")) {
      await page.goto(base);
      await page.getByLabel("Search destination").fill("Tower Bridge London");
      await page.getByRole("option").first().waitFor({ timeout: 12000 });
      await page.screenshot({ path: "dist/search.png" });
      await page.getByRole("option").first().tap();
      await page.getByLabel("Clear destination").waitFor();
      await page.waitForTimeout(1300);
      console.log(await page.locator("body").innerText());
      await page.screenshot({ path: "dist/map.png" });
      return;
    }
    await page.route("https://vector.openstreetmap.org/**",r=>r.fulfill({status:204,headers:{"access-control-allow-origin":"*"}}));await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    await page.goto(base);
    const tap = (text) => page.getByText(text, { exact: true }).first().click();
    if (process.argv.includes("--onboarding")) {
      await page.getByText(/22 min .*7 songs away/).waitFor();
      await page.screenshot({path:"dist/welcome.png"});
      await tap("Drive");
      await page.getByText(/13 min .*4 songs away/).waitFor();
      await tap("Try a silent trip");
      await page.getByText("Fastest").waitFor();
      await page.reload();
      await page.getByLabel("Settings").click();
      await tap("How Track works");
      await tap("Skip");
      await page.reload();
      await page.getByText("Demo", {exact:true}).waitFor();
      console.log("Welcome, mode estimates, demo, replay and dismissal passed");
      return;
    }
    await tap("Skip");
    if (process.argv.includes("--saved-routes")) {
      const show = (text) =>
        page.getByText(text, { exact: true }).first().waitFor();
      const create = async (name, playlist, alternate) => {
        await tap("Demo");
        await tap("Try a silent sample trip");
        if (alternate) await tap("The long way");
        await page.getByLabel("Save route").click();
        await page.getByLabel("Route name").fill(name);
        await tap("Change playlist");
        await tap(playlist);
        await page
          .getByRole("button", { name: "Save route", exact: true })
          .click();
        await show(name);
      };
      const reopen = async (name) => {
        await page.reload();
        await tap("Saved routes");
        await tap(name);
      };
      await create("Park loop", "Morning Run", false);
      await tap("Back");
      await create("River loop", "Easy Miles", true);
      await reopen("Park loop");
      await show("Morning Run");
      fs.mkdirSync(output, { recursive: true });
      await page.screenshot({ path: path.join(output, "SavedRoute.png") });
      await tap("Use route");
      await show("Morning Run · Silent sample");
      await tap("Start");
      await show("Evergreen");
      await tap("Exit");
      await show("Along the way");
      await reopen("Park loop");
      await tap("Change playlist");
      await tap("Riverside");
      await reopen("Park loop");
      await show("Riverside");
      await tap("Clear playlist");
      await show("Choose playlist");
      await reopen("Park loop");
      await show("Choose playlist");
      await reopen("River loop");
      await show("Easy Miles");
      await tap("Use route");
      await show("Easy Miles · Silent sample");
      await tap("Start");
      await show("Slow Motion");
      await page.waitForTimeout(1500);
      await tap("Exit");
      await tap("Save as route");
      await page.getByLabel("Route name").fill("Recorded path");
      await tap("Choose playlist");
      await tap("Morning Run");
      await page
        .getByRole("button", { name: "Save route", exact: true })
        .click();
      await show("Recorded path");
      await reopen("Recorded path");
      await show("Morning Run");
      page.once("dialog", (dialog) => dialog.accept());
      await tap("Remove saved route");
      await show("Saved routes");
      if (await page.getByText("Recorded path", { exact: true }).count())
        throw Error("Route removal failed");
      console.log(
        "Saved route recall, per-route playback, change, clear and isolation passed across reloads",
      );
      return;
    }
    await tap("Drive");
    await tap("Demo");
    await tap("Try a silent sample trip");
    await page.getByText("Fastest").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    fs.mkdirSync(output, { recursive: true });
    const snap = (name) =>
      page.screenshot({ path: path.join(output, name + ".png") });
    await snap("Drive");
    await tap("The long way");
    await snap("Alternative");
    await tap("Start");
    await page.getByText("Exit").waitFor();
    await page.waitForTimeout(900);
    await snap("Navigation");
    await page.getByLabel("Pause", { exact: true }).click();
    await page.getByLabel("Play", { exact: true }).click();
    await page.getByLabel("Next track").click();
    await page.getByText("Light Years", { exact: true }).waitFor();
    await tap("Exit");
    await page.getByText("Along the way").waitFor();
    await tap("History");
    await tap("Plan");
    await tap("Walk");
    await tap("Demo");
    await tap("Try a silent sample trip");
    await page.getByText("Fastest").waitFor();
    await snap("Walk");
    await tap("Start");
    await page.getByText("Along the way").waitFor({ timeout: 100000 });
    await tap("Evergreen");
    await snap("History");
    console.log(
      "Drive, alternate route, Exit, walk, arrival and history selection passed",
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
