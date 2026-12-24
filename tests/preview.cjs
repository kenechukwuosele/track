// Optional screenshot check. Uses an existing Playwright and Chrome installation.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(process.argv.includes("--combined") ? "dist/native" : "dist/web");
const server = require("node:http").createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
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
    await page.goto("http://127.0.0.1:" + server.address().port);
    const tap = (text) => page.getByText(text, { exact: true }).first().click();
    if (process.argv.includes("--saved-routes")) {
      const show = (text) =>
        page.getByText(text, { exact: true }).first().waitFor();
      const create = async (name, playlist, alternate) => {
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
      fs.mkdirSync("previews", { recursive: true });
      await page.screenshot({ path: "previews/SavedRoute.png" });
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
    await tap("Try a silent sample trip");
    await page.getByText("Fastest").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    fs.mkdirSync("previews", { recursive: true });
    const snap = (name) =>
      page.screenshot({ path: "previews/" + name + ".png" });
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
