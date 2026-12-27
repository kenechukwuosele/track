// Offline checks only. Never print matched text or pass secrets as command arguments.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";

export function problems(file, bytes, secrets, web = false) {
  const issues = [];
  const name = basename(file);
  if (
    (/^\.env(?:$|[._-]|rc)/i.test(name) && (web || name !== ".env.example")) ||
    /\.(?:jks|keystore|pem|key|p8|p12|db|sqlite3?|mobileprovision)$/i.test(
      name,
    ) ||
    /^(?:credentials|service-account.*)\.json$/i.test(name)
  )
    issues.push("private file");
  if (web && /^(?:server\.mjs|.*\.map)$/i.test(name))
    issues.push("server code or source map");
  if (secrets.some((value) => value && bytes.includes(value)))
    issues.push("configured credential");
  if (
    /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|AIza[\w-]{35}|gh[pousr]_[\w]{36,}/.test(
      bytes.toString("latin1"),
    )
  )
    issues.push("possible embedded key");
  return issues;
}

function check() {
  const names = [
    "GOOGLE_MAPS_API_KEY",
    "TRACK_TEST_MAPS_KEY",
    "TRACK_SESSION_SECRET",
    "GOOGLE_ROUTES_KEY",
    "ROUTE_ACCESS_TOKEN",
    "SPOTIFY_CLIENT_SECRET",
    "GOOGLE_MAPS_ANDROID_KEY",
    "GOOGLE_MAPS_IOS_KEY",
  ];
  const envs = [
    process.env,
    ...readdirSync(".")
      .filter(
        (f) =>
          /^\.env(?:$|\.)/.test(f) &&
          f !== ".env.example" &&
          lstatSync(f).isFile(),
      )
      .map((f) => parseEnv(readFileSync(f, "utf8"))),
  ];
  const secrets = [
    ...new Set(
      envs.flatMap((env) => names.map((name) => env[name])).filter(Boolean),
    ),
  ];
  const git = (...args) =>
    execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
  let count = 0;
  function inspect(file, bytes, web = false) {
    count++;
    const issues = problems(file, bytes, secrets, web);
    if (issues.length) {
      console.error(file, issues.join(", "));
      process.exitCode = 1;
    }
  }
  // The index can contain credentials that have since been edited out on disk.
  const files = git(
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
  )
    .toString()
    .split("\0")
    .filter(Boolean);
  for (const file of files) {
    if (existsSync(file) && lstatSync(file).isFile())
      inspect(file, readFileSync(file));
  }
  for (const file of git(
    "diff",
    "--cached",
    "--name-only",
    "--diff-filter=ACMR",
    "-z",
  )
    .toString()
    .split("\0")
    .filter(Boolean)) {
    inspect(file, git("show", ":" + file));
  }
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) inspect(path, readFileSync(path), true);
      else throw Error("Unexpected link or special file in web export");
    }
  }
  for (const dir of process.argv.slice(2)) {
    if (!existsSync(join(dir, "index.html")))
      throw Error("Expected an exported web directory with index.html");
    visit(dir);
  }
  console.log(
    "Checked",
    count,
    "files offline.",
    process.exitCode ? "Review findings above." : "No matching secrets found.",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  check();
