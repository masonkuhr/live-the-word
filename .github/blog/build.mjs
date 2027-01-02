// Builds /blog and /blog/{slug} from the HeyCatch API into a copy of the site, just before it goes live.
// Articles are never saved in this repo. Run by .github/workflows/site.yml.
// Every article HeyCatch publishes goes live (Mason, Dec 30: the approval step was removed; fixes go in edits.json).
//   node build.mjs <site folder> <saved-articles.json>
// HEYCATCH_API_KEY comes from the repo's Actions secrets. If HeyCatch can't be reached, the last good articles are used.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sanitizeHtml from "sanitize-html";

const [SITE, SAVED] = process.argv.slice(2);
if (!SITE || !SAVED) throw new Error("usage: node build.mjs <site folder> <saved-articles.json>");
const API = process.env.HEYCATCH_API_BASE || "https://api.heycatch.ai/v1";
const KEY = (process.env.HEYCATCH_API_KEY || "").trim();
const ORIGIN = "https://livethewordapp.com";
const SITE_LANG = "en";
const RTL = new Set(["ar", "he", "fa", "ur"]);

const HERE = path.dirname(new URL(import.meta.url).pathname);
const APPROVED = JSON.parse(fs.readFileSync(process.env.BLOG_APPROVED || path.join(HERE, "approved.json"), "utf8"));
const fingerprint = (a) => createHash("sha256").update(JSON.stringify([a.slug, a.title, a.meta_description, a.language, a.content_html, a.jsonLd ?? {}])).digest("hex").slice(0, 16);
// Fixes Claude applies here because HeyCatch can't edit an article once it is published (Mason, Dec 30).
// Each entry names the exact HeyCatch version it was written for ("from"); if HeyCatch changes the article, the
// fixes stop applying and the new version waits for approval like any other. All fixes must match, or none apply.
let EDITS = {};
try { EDITS = JSON.parse(fs.readFileSync(path.join(HERE, "edits.json"), "utf8")); } catch {}
function withEdits(a) {
  const e = EDITS[a.slug];
  if (!e || e.from !== fingerprint(a)) return a;
  let html = a.content_html || "";
  for (const [from, to] of e.replace || []) {
    if (html.split(from).length !== 2) { console.log(`::warning::${a.slug}: a fix no longer matches, so none were applied`); return a; }
    html = html.replace(from, () => to);
  }
  return { ...a, content_html: html };
}
// Mason, Dec 30: no approval step any more. Every article HeyCatch publishes goes live; fixes go in edits.json after.
const approved = () => true;

const warn = (m) => console.log(`::warning::${m}`);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const file = (...p) => path.join(SITE, ...p);
const has = (...p) => fs.existsSync(file(...p));
const read = (...p) => (has(...p) ? fs.readFileSync(file(...p), "utf8") : "");
const write = (p, body) => { fs.mkdirSync(path.dirname(file(p)), { recursive: true }); fs.writeFileSync(file(p), body); };

// ---------- HeyCatch ----------
async function get(route, params = {}) {
  const url = `${API}${route}?${new URLSearchParams({ key: KEY, ...params })}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (res.status === 429 && attempt === 0) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 5, 120);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    // Never print the address: it holds the key.
    if (!res.ok) throw Object.assign(new Error(`HeyCatch answered ${res.status} for ${route}`), { status: res.status });
    return res.json();
  }
}

const goodSlug = (s) => typeof s === "string" && /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(s);

async function load() {
  let saved = [];
  try { saved = JSON.parse(fs.readFileSync(SAVED, "utf8")).filter(approved); } catch {}
  if (!KEY) { warn("HEYCATCH_API_KEY is not set, so the blog uses the last good articles."); return { articles: saved, waiting: [], ok: false }; }
  try {
    const list = [];
    for (let offset = 0; ; offset += 50) {
      const page = await get("/articles", { limit: "50", offset: String(offset) });
      if (!Array.isArray(page.articles)) throw new Error("HeyCatch sent an unexpected answer");
      list.push(...page.articles);
      if (!page.articles.length || list.length >= Number(page.total)) break;
    }
    const articles = [];
    const waiting = [];
    const seen = new Set();
    for (const item of list) {
      if (!goodSlug(item.slug)) { warn("Skipped an article with an unusable address."); continue; }
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      const old = saved.find((a) => a.slug === item.slug);
      if (old && item.updated_at && old.updated_at === item.updated_at && !EDITS[item.slug]) { articles.push(old); continue; }
      try {
        const { article } = await get(`/articles/${encodeURIComponent(item.slug)}`);
        const { content_markdown, ...rest } = article;
        const raw = { ...item, ...rest, slug: item.slug };
        console.log(`ARTICLE ${raw.slug} ${fingerprint(raw)}`); // HeyCatch's own version, for writing fixes in edits.json
        console.log(`| ${JSON.stringify(raw.content_html || "")}`);
        const fresh = withEdits(raw);
        if (approved(fresh)) { articles.push(fresh); continue; }
        waiting.push(fresh);
        if (old) articles.push(old);
      } catch (e) {
        if (e.status === 404) continue; // unpublished between the two calls
        warn(`${item.slug}: ${e.message}`);
        if (old) articles.push(old);
      }
    }
    return { articles, waiting, ok: true };
  } catch (e) {
    warn(`${e.message}. The blog uses the last good articles.`);
    return { articles: saved, waiting: [], ok: false };
  }
}

// ---------- Pages (same look as /about and /scripture-memory) ----------
const clean = (html) => sanitizeHtml(html || "", {
  allowedTags: ["h2", "h3", "h4", "h5", "h6", "p", "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "a", "blockquote", "strong", "b", "em", "i", "code", "pre", "br", "hr"],
  allowedAttributes: { a: ["href", "title", "rel", "target"], h2: ["id"], ol: ["start"], th: ["colspan", "rowspan", "scope"], td: ["colspan", "rowspan"] },
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: { h1: "h2" }, // the title is the page's only h1
});

const STYLE = `
  :root { --bg: #f6f0e4; --text: #2a2218; --muted: #6b6256; --gold: #8a6420; --card: #fffbf3; --line: #e2d7c2; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 680px; margin: 0 auto; padding: 28px 22px 48px; display: flex; flex-direction: column; gap: 16px; }
  .serif, article h2, article h3 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  nav.site { display: flex; gap: 16px; flex-wrap: wrap; font-size: 14px; } a { color: var(--gold); font-weight: 600; text-decoration: none; }
  h1 { font-size: 34px; line-height: 1.15; margin: 8px 0 0; font-weight: 600; overflow-wrap: anywhere; }
  h2 { font-size: 22px; line-height: 1.25; margin: 16px 0 0; font-weight: 600; }
  h3 { font-size: 18px; line-height: 1.3; margin: 8px 0 0; font-weight: 600; }
  p, li { color: var(--muted); font-size: 16px; line-height: 1.55; margin: 0; }
  ol, ul { margin: 0; padding-inline-start: 22px; display: flex; flex-direction: column; gap: 6px; }
  strong { color: var(--text); }
  .meta { font-size: 14px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; height: 52px; padding: 0 28px; border-radius: 999px; background: var(--gold); color: #fff; font-size: 17px; font-weight: 700; align-self: flex-start; margin-top: 16px; }
  .posts { list-style: none; padding: 0; gap: 12px; }
  .card, .toc { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
  .card h2 { margin: 0; font-size: 20px; overflow-wrap: anywhere; }
  .toc b { font-size: 14px; }
  article { display: flex; flex-direction: column; gap: 16px; min-width: 0; overflow-wrap: anywhere; }
  article h2[id] { scroll-margin-top: 16px; }
  article p a, article li a { text-decoration: underline; text-underline-offset: 3px; }
  article blockquote { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
  article table { display: block; max-width: 100%; overflow-x: auto; border-collapse: collapse; overflow-wrap: normal; }
  article th, article td { border: 1px solid var(--line); padding: 8px 12px; text-align: start; font-size: 15px; line-height: 1.45; vertical-align: top; } article th { background: var(--card); }
  article pre { margin: 0; overflow-x: auto; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
  article code { font-size: 14px; } article hr { width: 100%; border: 0; border-top: 1px solid var(--line); }`;

// Only link to pages this copy of the site really has.
const nav = () => {
  const links = [["/", "Live the Word"]];
  if (has("get", "index.html")) links.push(["/get", "Get the app"]);
  if (read("get", "index.html").includes('id="pricing"')) links.push(["/get#pricing", "Pricing"]);
  if (has("scripture-memory", "index.html")) links.push(["/scripture-memory", "Scripture memory"]);
  links.push(["/blog", "Blog"]);
  if (has("privacy", "index.html")) links.push(["/privacy", "Privacy"]);
  if (has("about", "index.html")) links.push(["/about", "About"]);
  return `<nav class="site" aria-label="Site">${links.map(([u, l]) => `<a href="${u}">${l}</a>`).join("")}</nav>`;
};

const jsonLdTag = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n`;

const page = ({ title, description, url, ogType, ogTitle, jsonLd, body }) => `<!DOCTYPE html>
<html lang="${SITE_LANG}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${ORIGIN}/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="theme-color" content="#f6f0e4">
<link rel="icon" href="/favicon.png">
${jsonLd && Object.keys(jsonLd).length ? jsonLdTag(jsonLd) : ""}<style>${STYLE}
</style>
</head>
<body>
<main>
  ${nav()}
${body}
</main>
</body>
</html>
`;

const day = (a) => String(a.published || a.published_at || "").slice(0, 10);
const meta = (a) => {
  const d = new Date(`${day(a)}T00:00:00Z`);
  const parts = [];
  if (!isNaN(d)) parts.push(`<time datetime="${day(a)}">${d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}</time>`);
  if (Number(a.read_time) > 0) parts.push(`${Math.ceil(Number(a.read_time))} min read`);
  return parts.join(" &middot; ");
};
const langOf = (a) => String(a.language || SITE_LANG).toLowerCase();
const langAttrs = (a) => {
  const base = langOf(a).split("-")[0];
  return `${base === SITE_LANG ? "" : ` lang="${esc(a.language)}"`}${RTL.has(base) ? ' dir="rtl"' : ""}`;
};
const urlOf = (a) => `/blog/${encodeURIComponent(a.slug)}`;

function withToc(html) {
  const items = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)]
    .filter(([, id]) => id !== "faq" && id !== "key-takeaways")
    .map(([, id, inner]) => `<li><a href="#${id}">${inner.replace(/<[^>]+>/g, "")}</a></li>`);
  if (!items.length) return html;
  const toc = `<nav class="toc" aria-label="In this article"><b>In this article</b><ul>${items.join("")}</ul></nav>`;
  const takeaways = html.match(/^\s*<h2(?: id="key-takeaways")?>\s*Key takeaways\s*<\/h2>\s*<ul>[\s\S]*?<\/ul>/i);
  return takeaways ? takeaways[0] + toc + html.slice(takeaways[0].length) : toc + html;
}

function articlePage(a) {
  const url = ORIGIN + urlOf(a);
  const ld = a.jsonLd && typeof a.jsonLd === "object" && Object.keys(a.jsonLd).length
    ? (Array.isArray(a.jsonLd) ? a.jsonLd : { ...a.jsonLd, url: a.jsonLd.url || url, mainEntityOfPage: a.jsonLd.mainEntityOfPage || url })
    : null;
  return page({
    title: a.title, ogTitle: a.title, description: a.meta_description, url, ogType: "article", jsonLd: ld,
    body: `  <article${langAttrs(a)}>
  <h1 class="serif">${esc(a.title)}</h1>
  <p class="meta">${meta(a)}</p>
${withToc(clean(a.content_html))}
  </article>
  <a class="btn" href="/get">Start free</a>
  <p class="meta"><a href="/blog">All articles</a></p>`,
  });
}

function indexPage(articles) {
  const description = "Articles from Live the Word on memorizing Scripture, understanding it and living it out.";
  return page({
    title: "Blog | Live the Word", ogTitle: "Live the Word blog", description, url: `${ORIGIN}/blog`, ogType: "website",
    body: `  <h1 class="serif">Blog</h1>
${articles.length ? `  <ul class="posts">
${articles.map((a) => `    <li class="card"${langAttrs(a)}><h2 class="serif"><a href="${urlOf(a)}">${esc(a.title)}</a></h2><p class="meta">${meta(a)}</p></li>`).join("\n")}
  </ul>` : "  <p>No articles yet.</p>"}`,
  });
}

function sitemap(articles) {
  let xml = read("sitemap.xml");
  if (!xml.includes("</urlset>")) {
    const pages = ["", "get", "privacy", "terms"].filter((p) => !p || has(p, "index.html"));
    xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${ORIGIN}/${p}</loc></url>\n`).join("")}</urlset>\n`;
  }
  const updated = (a) => String(a.updated || a.updated_at || day(a)).slice(0, 10);
  const row = (u, mod) => `  <url><loc>${esc(ORIGIN + u)}</loc>${/^\d{4}-\d\d-\d\d$/.test(mod || "") ? `<lastmod>${mod}</lastmod>` : ""}</url>\n`;
  const rows = row("/blog", articles.map(updated).sort().at(-1)) + articles.map((a) => row(urlOf(a), updated(a))).join("");
  write("sitemap.xml", xml.replace("</urlset>", rows + "</urlset>"));
  const robots = read("robots.txt") || "User-agent: *\nAllow: /\n";
  if (!/^sitemap:/im.test(robots)) write("robots.txt", `${robots.trimEnd()}\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  else if (!has("robots.txt")) write("robots.txt", robots);
}

// The Blog link appears in the menus only once there is something to read.
function linkFromMenus() {
  for (const name of fs.readdirSync(SITE, { withFileTypes: true })) {
    if (!name.isDirectory() || name.name.startsWith(".") || name.name === "blog") continue;
    const html = read(name.name, "index.html");
    const next = html.replace(/(<nav\b[^>]*aria-label="Site"[^>]*>)([\s\S]*?)(<\/nav>)/, (all, open, links, close) =>
      links.includes('href="/blog"') ? all : `${open}${links}<a href="/blog">Blog</a>${close}`);
    if (next !== html) write(`${name.name}/index.html`, next);
  }
}

const { articles, waiting, ok } = await load();
// Articles Claude writes for Mason live in .github/blog/local/<slug>.json (Mason, Jan 2, 2027: HeyCatch can't take
// pasted articles). They are added to the pages only: never to the saved HeyCatch copy, so they can't repeat.
const heycatch = [...articles];
for (const f of (fs.existsSync(path.join(HERE, "local")) ? fs.readdirSync(path.join(HERE, "local")) : []).filter((n) => n.endsWith(".json")).sort()) {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(HERE, "local", f), "utf8"));
    if (!goodSlug(a.slug) || !a.title || !a.content_html) { warn(`local/${f}: missing slug, title or content_html`); continue; }
    if (articles.some((x) => x.slug === a.slug)) { warn(`local/${f}: HeyCatch already has ${a.slug}, so the local one was skipped`); continue; }
    articles.push(a);
  } catch (e) { warn(`local/${f}: ${e.message}`); }
}
articles.sort((a, b) => String(b.published_at || b.published).localeCompare(String(a.published_at || a.published)));
fs.rmSync(file("blog"), { recursive: true, force: true });
write("blog/index.html", indexPage(articles));
write("blog/count.json", JSON.stringify({ total: articles.length })); // read by the home page's menu
for (const a of articles) write(`blog/${a.slug}/index.html`, articlePage(a));
sitemap(articles);
if (articles.length) linkFromMenus();

let before = "";
try { before = fs.readFileSync(SAVED, "utf8"); } catch {}
const after = JSON.stringify(heycatch);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const changed = ok && hash(before) !== hash(after);
if (ok) { fs.mkdirSync(path.dirname(path.resolve(SAVED)), { recursive: true }); fs.writeFileSync(SAVED, after); }
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
console.log(`${articles.length} article(s), ${changed ? "changed since last time" : "no change"}`);

// Waiting articles are written to the run's log so they can be read and checked before Mason approves them.
// Each line starts with "| " so nothing in an article can be mistaken for a GitHub command.
for (const a of waiting) {
  console.log(`WAITING ${a.slug} ${fingerprint(a)}`);
  const text = JSON.stringify({ title: a.title, meta_description: a.meta_description, language: a.language, jsonLd: a.jsonLd, content_html: a.content_html }, null, 1);
  console.log(text.replace(/\\n/g, "\n").split("\n").map((l) => `| ${l}`).join("\n"));
}
console.log(`::notice::Blog: ${articles.length} live, ${waiting.length} waiting for approval`);
