// Shared helpers for the Insights (blog) section.
// Reads content/blog/*.md (written by Decap CMS at /admin) and turns them into data
// for scripts/build-blog.mjs and scripts/build-seo.mjs. Uses only Node built-ins.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SITE = "https://newhome.mt";
export const NAME = "NewHome Developments";
export const DEFAULT_IMAGE = "images/home-hero.jpg";

export const CATEGORIES = [
  "Buying Property",
  "Property Development",
  "Property Investment",
  "Property Advice",
  "EPCs & Engineering",
  "Malta Property Market",
  "Projects & Case Studies",
];

export const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const imgSrc = (p) => (!p ? DEFAULT_IMAGE : /^https?:\/\//.test(p) ? p : p.replace(/^\/+/, ""));
export const absUrl = (p) => (/^https?:\/\//.test(p) ? p : `${SITE}/${p.replace(/^\/+/, "")}`);

// ---- Front matter: the small YAML subset Decap CMS writes -------------------
const unescapeDouble = (s) => s.replace(/\\(["\\nt])/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));

function parseScalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return unescapeDouble(s.slice(1, -1));
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  if (s === "true") return true;
  if (s === "false") return false;
  return s;
}

const KEY = /^([A-Za-z_][\w-]*):\s*(.*)$/;

function parseBlock(lines) {
  const items = [];
  let current = null;
  for (const line of lines) {
    if (!line.trim()) continue;
    const item = line.match(/^\s*-\s+(.*)$/);
    if (item) {
      const kv = item[1].match(KEY);
      if (kv) {
        current = { [kv[1]]: parseScalar(kv[2]) };
        items.push(current);
      } else {
        current = null;
        items.push(parseScalar(item[1]));
      }
      continue;
    }
    const kv = line.trim().match(KEY);
    if (kv && current) current[kv[1]] = parseScalar(kv[2]);
  }
  return items;
}

function parseYaml(src) {
  const lines = src.split(/\r?\n/);
  const data = {};
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const kv = line.match(KEY);
    if (!kv || line.trim().startsWith("#")) {
      i++;
      continue;
    }
    if (kv[2].trim() === "") {
      const block = [];
      i++;
      while (i < lines.length && (lines[i].trim() === "" || /^\s/.test(lines[i]))) block.push(lines[i++]);
      data[kv[1]] = parseBlock(block);
    } else {
      data[kv[1]] = parseScalar(kv[2]);
      i++;
    }
  }
  return data;
}

export function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  return { data: parseYaml(m[1]), body: m[2] };
}

// ---- Markdown: headings, paragraphs, lists, images, bold/italic and links ----
const slugify = (t) =>
  t
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const external = /^https?:\/\//.test(url) && !url.startsWith(SITE);
    return `<a href="${url}"${external ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
  });
  // Bare web addresses become links; URLs already inside an href or a tag are left alone.
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)"]+)/g, (_, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return s;
}

// Markdown headings: "#" and "##" become <h2>, deeper levels become <h3>, so each page keeps a single <h1>.
export function renderMarkdown(md) {
  const out = [];
  const headings = [];
  const used = new Set();
  let para = [];
  let list = null;

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${inline(para.join(" "))}</p>`);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      out.push(`<${list.type}>${list.items.map((x) => `<li>${inline(x)}</li>`).join("")}</${list.type}>`);
      list = null;
    }
  };
  const flush = () => {
    flushPara();
    flushList();
  };

  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flush();
      const text = m[2].replace(/\s+#+\s*$/, "").trim();
      const base = slugify(text) || "section";
      let id = base;
      let k = 2;
      while (used.has(id)) id = `${base}-${k++}`;
      used.add(id);
      const level = m[1].length <= 2 ? 2 : 3;
      if (level === 2) headings.push({ id, text });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
    } else if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
      flush();
      const src = /^https?:\/\//.test(m[2]) ? m[2] : `/${m[2].replace(/^\/+/, "")}`;
      out.push(`<figure class="post-figure"><img src="${esc(src)}" alt="${esc(m[1])}" loading="lazy"></figure>`);
    } else if ((m = line.match(/^[-*]\s+(.*)$/))) {
      flushPara();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(m[1]);
    } else if ((m = line.match(/^\d+\.\s+(.*)$/))) {
      flushPara();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(line);
    }
  }
  flush();
  return { html: out.join("\n"), headings };
}

// ---- Dates and reading time ------------------------------------------------
const isoDate = (v) => (v ? String(v).slice(0, 10) : "");
export const displayDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// ---- Load published articles -----------------------------------------------
export function loadArticles({ dir = path.join(ROOT, "content/blog"), warn = console.warn } = {}) {
  if (!fs.existsSync(dir)) return [];
  const articles = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const { data, body } = parseFrontmatter(fs.readFileSync(path.join(dir, file), "utf8"));
    if (data.draft === true) continue;

    const slug = String(data.slug || file.replace(/\.md$/, ""));
    const problems = [];
    if (!/^[a-z0-9-]+$/.test(slug)) problems.push("slug must use lowercase letters, numbers and hyphens");
    if (!data.title) problems.push("title is missing");
    if (!data.description) problems.push("short description is missing");
    if (!CATEGORIES.includes(data.category)) problems.push(`category must be one of: ${CATEGORIES.join(", ")}`);
    if (!isoDate(data.publishDate)) problems.push("publication date is missing");
    if (problems.length) {
      warn(`Skipped content/blog/${file}: ${problems.join("; ")}`);
      continue;
    }

    const { html, headings } = renderMarkdown(body);
    const words = (body + " " + (Array.isArray(data.faqs) ? data.faqs.map((f) => `${f.question} ${f.answer}`).join(" ") : ""))
      .replace(/[#*_>\[\]()!-]/g, " ")
      .split(/\s+/)
      .filter(Boolean).length;

    articles.push({
      slug,
      title: String(data.title),
      seoTitle: data.seoTitle ? String(data.seoTitle) : "",
      metaDescription: String(data.metaDescription || data.description),
      description: String(data.description),
      category: data.category,
      author: String(data.author || NAME),
      publishDate: isoDate(data.publishDate),
      updatedDate: isoDate(data.updatedDate) || isoDate(data.publishDate),
      featured: data.featured === true,
      image: imgSrc(data.image),
      imageAlt: String(data.imageAlt || data.title),
      ctaText: data.ctaText ? String(data.ctaText) : "",
      ctaLink: data.ctaLink ? String(data.ctaLink) : "/contact",
      faqs: (Array.isArray(data.faqs) ? data.faqs : []).filter((f) => f && f.question && f.answer),
      html,
      headings,
      readingMinutes: Math.max(1, Math.round(words / 200)),
    });
  }
  articles.sort((a, b) => b.publishDate.localeCompare(a.publishDate) || a.title.localeCompare(b.title));
  return articles;
}
