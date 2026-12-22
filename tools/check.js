// Checks what search engines, answer engines, and link cards read from the
// page against what a person reads on it: node tools/check.js
// - the FAQPage JSON-LD says exactly what the FAQ on the page says;
// - the app's JSON-LD description is the introduction beside the demo;
// - the site's address is the same in every file that names it, and a
//   custom domain's CNAME names its host;
// - nothing loads over plain HTTP, which a .app domain refuses;
// - one h1, and alt text on every picture.
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html");
const guide = read("guide/index.html");
const failures = [];
const fail = (msg) => failures.push(msg);

const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const app = ld.find((d) => d["@type"] === "SoftwareApplication");
const faq = ld.find((d) => d["@type"] === "FAQPage");
if (!app) fail("no SoftwareApplication JSON-LD");
if (!faq) fail("no FAQPage JSON-LD");

const shown = [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)]
  .map((m) => ({ q: text(m[1]), a: text(m[2]) }));
if (!shown.length || shown.length !== (html.match(/<summary>/g) || []).length) fail("Check the FAQ markup");
const told = faq ? faq.mainEntity.map((e) => ({ q: e.name, a: e.acceptedAnswer.text })) : [];
if (shown.length !== told.length) fail(`the page asks ${shown.length} questions, the JSON-LD ${told.length}`);
shown.forEach((s, i) => {
  const t = told[i] || {};
  if (s.q !== t.q) fail(`question ${i + 1}: page "${s.q}", JSON-LD "${t.q}"`);
  if (s.a !== t.a) fail(`answer ${i + 1}: page "${s.a}", JSON-LD "${t.a}"`);
});
const intro = html.match(/<p class="answer">([\s\S]*?)<\/p>/);
if (!intro || app?.description !== text(intro[1])) fail("The SoftwareApplication description differs from the introduction");

const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
if (!canonical) fail("no canonical link");
const addressed = { "index.html": html, "robots.txt": read("robots.txt"), "sitemap.xml": read("sitemap.xml"), "llms.txt": read("llms.txt") };
for (const [file, body] of Object.entries(addressed)) {
  if (!body.includes(canonical)) fail(`${file} doesn't name ${canonical}`);
  for (const url of body.match(/https:\/\/[a-z0-9.-]+\.github\.io\/[^\s"<)]*/g) || []) {
    if (!url.startsWith(canonical)) fail(`${file} names ${url}, outside ${canonical}`);
  }
}
const install = app?.potentialAction?.description;
for (const [file, page] of [["index.html", html], ["guide/index.html", guide]]) {
  const boxes = page.split(/<div\b[^>]*\bdata-copy\b[^>]*>/).slice(1);
  const commands = boxes.map(box => text(box.match(/<code>(.*?)<\/code>/s)?.[1] ?? ""));
  if (!commands.length || commands.some(command => command !== install)) fail(file + " disagrees with the published install command");
}

const pages = ["index.html", "guide/index.html", "overnight/index.html", "themes/index.html"];
for (const file of pages) {
  const page = read(file);
  const url = canonical + file.replace("index.html", "");
  if (!page.includes('rel="canonical" href="' + url + '"')) fail(file + " has the wrong canonical URL");
  if (!addressed["sitemap.xml"].includes("<loc>" + url + "</loc>")) fail(file + " missing from sitemap");
  if ((page.match(/<h1[\s>]/g) || []).length !== 1) fail(file + " needs one h1");
  for (const img of page.match(/<img\b[^>]*>/g) || []) {
    if (!/\balt="/.test(img)) fail(file + " has an image without alt text");
  }
}
const host = canonical ? new URL(canonical).host : "";
const cname = fs.existsSync(path.join(root, "CNAME")) ? read("CNAME").trim() : null;
if (host.endsWith(".github.io")) {
  if (cname !== null) fail(`CNAME names ${cname}, but the address is ${canonical}`);
} else if (cname !== host) fail(`CNAME names ${cname}, not ${host}`);

// An XML namespace is a name, never fetched.
const names = /http:\/\/www\.(w3\.org\/2000\/svg|sitemaps\.org\/schemas\/sitemap\/0\.9)/g;
for (const file of [...pages, "stories.css", "guide/guide.css", "copy.js", "style.css", "cells.js", "market.js", "app.js", "sitemap.xml", "robots.txt", "llms.txt"]) {
  const plain = read(file).replace(names, "").match(/http:\/\/[^\s"'<)]+/g);
  if (plain) fail(`${file} names ${plain.join(", ")} over plain HTTP`);
}

if (failures.length) {
  console.error(failures.map((f) => `FAIL ${f}`).join("\n"));
  process.exit(1);
}
console.log(`ok: ${shown.length} questions match their JSON-LD; one address, ${canonical}`);
