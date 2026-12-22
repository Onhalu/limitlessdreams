#!/usr/bin/env node
/**
 * Zero-dependency Markdown → HTML blog build for Limitless Dreams.
 * Node 20+ built-ins only. Run: node scripts/build-blog.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE_ORIGIN = 'https://www.limitlessdreams.cz';
export const DEFAULT_AUTHOR = 'Ondřej Haluza';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/hero-user-tight.jpg`;
export const TOPICS = [
  'AI',
  'Investice',
  'Marketing',
  'Digitální produkty',
  'Zákulisí projektů',
];
export const WORDS_PER_MINUTE = 200;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LIST_START = '<!-- BLOG_LIST_START -->';
const LIST_END = '<!-- BLOG_LIST_END -->';
const FILTER_START = '<!-- BLOG_FILTER_START -->';
const FILTER_END = '<!-- BLOG_FILTER_END -->';
const SITEMAP_START = '<!-- BLOG_POSTS_START -->';
const SITEMAP_END = '<!-- BLOG_POSTS_END -->';

const EMPTY_LIST_HTML = `        <ul class="mb-12 flex flex-wrap gap-2" aria-label="Témata blogu" data-i18n-aria="blog.topicsAria">
          <li><span class="blog-pill" data-i18n="blog.topic.ai">AI</span></li>
          <li><span class="blog-pill" data-i18n="blog.topic.investing">Investice</span></li>
          <li><span class="blog-pill" data-i18n="blog.topic.marketing">Marketing</span></li>
          <li><span class="blog-pill" data-i18n="blog.topic.products">Digitální produkty</span></li>
          <li><span class="blog-pill" data-i18n="blog.topic.behind">Zákulisí projektů</span></li>
        </ul>

        <!--
          Až vyjde první článek:
          1. Skryjte #blog-empty (hidden).
          2. Odstraňte hidden z #blog-grid a vložte karty podle vzoru níže.
          3. Každý článek uložte jako blog/<slug>/index.html podle blog/_template.html
             a přidejte URL do sitemap.xml.
        -->
        <div id="blog-grid" class="blog-grid" hidden>
          <!--
          <article class="blog-card">
            <a href="/blog/nazev-clanku/" class="flex h-full flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">
              <div class="blog-card-media">
                <span class="blog-pill">AI</span>
              </div>
              <div class="blog-card-body">
                <p class="blog-meta mb-3"><time datetime="2026-12-22">22. 12. 2026</time></p>
                <h2 class="mb-3 text-xl font-bold tracking-tight text-[#35483C]">Název článku</h2>
                <p class="mb-6 flex-1 text-sm leading-relaxed text-sand-500 md:text-base">Krátký perex článku.</p>
                <span class="inline-flex w-fit items-center justify-center rounded-full bg-[#35483C] px-5 py-2.5 text-sm font-semibold text-white">Číst článek</span>
              </div>
            </a>
          </article>
          -->
        </div>

        <div id="blog-empty" class="rounded-[2rem] border border-sand-200 bg-sand-50 p-8 shadow-card md:p-12">
          <p class="mb-3 inline-flex rounded-full border border-sage/40 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sand-700" data-i18n="blog.empty.kicker">Připravujeme</p>
          <h2 class="mb-4 max-w-2xl text-3xl font-bold tracking-tight text-[#35483C] md:text-4xl" data-i18n="blog.empty.title">První články právě připravujeme</h2>
          <p class="mb-8 max-w-xl text-base leading-relaxed text-sand-500 md:text-lg" data-i18n="blog.empty.lead">
            Mezitím se můžete podívat na projekty a produkty Limitless Dreams.
          </p>
          <a href="/#projekty" class="inline-flex items-center justify-center rounded-full bg-[#35483C] px-7 py-3.5 text-base font-semibold text-white hover:opacity-90 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40" data-i18n="blog.empty.cta">
            Zpět na projekty
          </a>
        </div>`;

export function repoRootFrom(metaUrl = import.meta.url) {
  return path.resolve(path.dirname(fileURLToPath(metaUrl)), '..');
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeJsonLd(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function formatCzechDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day}. ${month}. ${year}`;
}

export function isValidDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function unquote(raw) {
  const value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    const inner = value.slice(1, -1);
    if (value.startsWith('"')) {
      return inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
    }
    return inner.replace(/\\'/g, "'");
  }
  return value;
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value === '') return '';
  if (value === 'true' || value === 'True' || value === 'TRUE') return true;
  if (value === 'false' || value === 'False' || value === 'FALSE') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+$/.test(value)) return Number(value);
  return unquote(value);
}

export function parseFrontmatter(source) {
  const text = String(source).replace(/^\uFEFF/, '');
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    throw new Error('Markdown file is missing YAML frontmatter delimited by ---');
  }
  const normalized = text.replace(/\r\n/g, '\n');
  const end = normalized.indexOf('\n---\n', 4);
  if (end === -1) {
    throw new Error('YAML frontmatter is not closed with ---');
  }
  const yaml = normalized.slice(4, end);
  const body = normalized.slice(end + 5);
  const data = {};
  const lines = yaml.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    const match = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!match) {
      throw new Error(`Invalid frontmatter line: ${line}`);
    }
    const key = match[1];
    const rest = match[2];
    if (rest === '' || rest === '|' || rest === '>') {
      const items = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        const itemLine = lines[i];
        if (!itemLine.trim()) {
          i += 1;
          continue;
        }
        const itemMatch = itemLine.match(/^\s+-\s+(.*)$/);
        if (!itemMatch) {
          throw new Error(`Invalid list item in frontmatter key "${key}": ${itemLine}`);
        }
        const first = itemMatch[1];
        const objMatch = first.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
        if (objMatch) {
          const obj = { [objMatch[1]]: parseScalar(objMatch[2]) };
          i += 1;
          while (i < lines.length && /^\s+[A-Za-z0-9_]+:/.test(lines[i])) {
            const nested = lines[i].match(/^\s+([A-Za-z0-9_]+):\s*(.*)$/);
            obj[nested[1]] = parseScalar(nested[2]);
            i += 1;
          }
          items.push(obj);
          continue;
        }
        items.push(parseScalar(first));
        i += 1;
      }
      data[key] = items;
      continue;
    }
    data[key] = parseScalar(rest);
    i += 1;
  }
  return { data, body };
}

function stripMarkdown(markdown) {
  return String(markdown)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function calculateReadingTime(markdown) {
  const words = stripMarkdown(markdown).split(/\s+/).filter(Boolean);
  return Math.max(1, Math.round(words.length / WORDS_PER_MINUTE) || 1);
}

function sanitizeUrl(url) {
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return '';
  }
  return trimmed;
}

function renderInline(text) {
  const slots = [];
  const stash = (html) => {
    const token = `\u0000${slots.length}\u0000`;
    slots.push(html);
    return token;
  };

  let out = String(text);
  out = out.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, url, title) => {
    const safe = sanitizeUrl(url);
    if (!safe) return escapeHtml(alt);
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return stash(
      `<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}"${titleAttr} loading="lazy" />`,
    );
  });
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, url, title) => {
    const safe = sanitizeUrl(url);
    if (!safe) return escapeHtml(label);
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    const external = /^https?:\/\//i.test(safe);
    const rel = external ? ' rel="noopener noreferrer"' : '';
    return stash(
      `<a href="${escapeHtml(safe)}"${titleAttr}${rel}>${renderInline(label)}</a>`,
    );
  });

  out = escapeHtml(out);
  out = out.replace(/~~(.+?)~~/g, '<del>$1</del>');
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/___(.+?)___/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__(.+?)__/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*(?!\*)(.+?)\*(?!\*)/g, '$1<em>$2</em>');
  out = out.replace(/(^|[^_])_(?!_)(.+?)_(?!_)/g, '$1<em>$2</em>');
  out = out.replace(/\u0000(\d+)\u0000/g, (_, index) => slots[Number(index)]);
  return out;
}

function isHr(line) {
  return /^(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
}

function isTableSeparator(line) {
  return /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|')) row = row.slice(0, -1);
  return row.split('|').map((cell) => cell.trim());
}

function headingLevel(line) {
  const match = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
  if (!match) return null;
  const hashes = match[1].length;
  const level = hashes === 1 ? 2 : hashes;
  return { level, text: match[2] };
}

export function renderMarkdown(markdown) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;

  const flushParagraph = (buf) => {
    const text = buf.join(' ').trim();
    if (text) html.push(`<p>${renderInline(text)}</p>`);
    buf.length = 0;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        code.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      html.push(`<pre><code${langClass}>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    if (isHr(line)) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    const heading = headingLevel(line);
    if (heading) {
      html.push(`<h${heading.level}>${renderInline(heading.text)}</h${heading.level}>`);
      i += 1;
      continue;
    }

    if (line.trimStart().startsWith('>')) {
      const quote = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quote.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      html.push(`<blockquote>${renderMarkdown(quote.join('\n'))}</blockquote>`);
      continue;
    }

    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers
        .map((cell) => `<th>${renderInline(cell)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (row) =>
            `<tr>${headers
              .map((_, idx) => `<td>${renderInline(row[idx] || '')}</td>`)
              .join('')}</tr>`,
        )
        .join('')}</tbody>`;
      html.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    const ulMatch = line.match(/^\s*[-*+]\s+(.+)$/);
    const olMatch = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items = [];
      while (i < lines.length) {
        const current = lines[i];
        const nextUl = current.match(/^\s*[-*+]\s+(.+)$/);
        const nextOl = current.match(/^\s*\d+[.)]\s+(.+)$/);
        if (ordered ? nextOl : nextUl) {
          items.push((ordered ? nextOl : nextUl)[1]);
          i += 1;
          continue;
        }
        if (current.trim() && /^\s{2,}/.test(current) && items.length) {
          items[items.length - 1] += ` ${current.trim()}`;
          i += 1;
          continue;
        }
        break;
      }
      const tag = ordered ? 'ol' : 'ul';
      html.push(
        `<${tag}>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</${tag}>`,
      );
      continue;
    }

    const para = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim()) {
      const next = lines[i];
      if (
        next.startsWith('```') ||
        isHr(next) ||
        headingLevel(next) ||
        next.trimStart().startsWith('>') ||
        /^\s*[-*+]\s+/.test(next) ||
        /^\s*\d+[.)]\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      para.push(next.trim());
      i += 1;
    }
    flushParagraph(para);
  }

  return html.join('\n');
}

function asBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

function resolveOgImage(ogImage) {
  if (!ogImage) return DEFAULT_OG_IMAGE;
  const value = String(ogImage).trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/')) return `${SITE_ORIGIN}${value}`;
  return `${SITE_ORIGIN}/${value}`;
}

export function normalizePost(filename, source) {
  const { data, body } = parseFrontmatter(source);
  const fileSlug = filename.replace(/\.md$/i, '');
  const slug = String(data.slug || fileSlug).trim();
  if (!SLUG_RE.test(slug)) {
    throw new Error(`${filename}: slug "${slug}" must be lowercase kebab-case`);
  }
  for (const field of ['title', 'description', 'date', 'topic']) {
    if (data[field] === undefined || String(data[field]).trim() === '') {
      throw new Error(`${filename}: missing required frontmatter field "${field}"`);
    }
  }
  const date = String(data.date).trim();
  if (!isValidDate(date)) {
    throw new Error(`${filename}: date must be YYYY-MM-DD`);
  }
  const updated = data.updated ? String(data.updated).trim() : date;
  if (!isValidDate(updated)) {
    throw new Error(`${filename}: updated must be YYYY-MM-DD`);
  }
  const topic = String(data.topic).trim();
  if (!TOPICS.includes(topic)) {
    throw new Error(`${filename}: topic must be one of: ${TOPICS.join(', ')}`);
  }
  const faq = Array.isArray(data.faq)
    ? data.faq
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const q = String(item.q || '').trim();
          const a = String(item.a || '').trim();
          if (!q || !a) return null;
          return { q, a };
        })
        .filter(Boolean)
    : [];
  const readingTime =
    data.reading_time !== undefined && data.reading_time !== ''
      ? Number(data.reading_time)
      : calculateReadingTime(body);
  if (!Number.isFinite(readingTime) || readingTime < 1) {
    throw new Error(`${filename}: reading_time must be a positive number`);
  }

  return {
    filename,
    slug,
    title: String(data.title).trim(),
    description: String(data.description).trim(),
    date,
    updated,
    topic,
    author: data.author ? String(data.author).trim() : DEFAULT_AUTHOR,
    readingTime: Math.round(readingTime),
    ymyl: asBoolean(data.ymyl, false),
    draft: asBoolean(data.draft, false),
    ogImage: resolveOgImage(data.og_image),
    faq,
    body,
    html: renderMarkdown(body),
  };
}

export function shouldSkipFile(filename, data) {
  if (!filename.endsWith('.md')) return true;
  if (filename.startsWith('_')) return true;
  if (data && asBoolean(data.draft, false)) return true;
  return false;
}

export function loadPublishedPosts(postsDir) {
  if (!fs.existsSync(postsDir)) return [];
  const files = fs.readdirSync(postsDir).filter((name) => name.endsWith('.md')).sort();
  const posts = [];
  const seen = new Set();
  for (const filename of files) {
    if (filename.startsWith('_')) continue;
    const source = fs.readFileSync(path.join(postsDir, filename), 'utf8');
    const { data } = parseFrontmatter(source);
    if (shouldSkipFile(filename, data)) continue;
    const post = normalizePost(filename, source);
    if (seen.has(post.slug)) {
      throw new Error(`Duplicate slug "${post.slug}"`);
    }
    seen.add(post.slug);
    posts.push(post);
  }
  posts.sort((a, b) => {
    if (a.date === b.date) return a.slug.localeCompare(b.slug, 'cs');
    return a.date < b.date ? 1 : -1;
  });
  return posts;
}

function renderFaqHtml(faq) {
  if (!faq.length) return '';
  const items = faq
    .map(
      (item) => `            <details>
              <summary>${escapeHtml(item.q)}</summary>
              <p>${escapeHtml(item.a)}</p>
            </details>`,
    )
    .join('\n');
  return `
      <section class="bg-white py-12 md:py-16" aria-labelledby="faq-title">
        <div class="max-w-3xl mx-auto px-6">
          <h2 id="faq-title" class="mb-6 text-2xl font-bold tracking-tight text-[#35483C]">Časté otázky</h2>
          <div class="blog-faq">
${items}
          </div>
        </div>
      </section>`;
}

function renderYmylHtml(ymyl) {
  if (!ymyl) return '';
  return `
      <section class="bg-white pb-4" aria-labelledby="ymyl-title">
        <div class="max-w-3xl mx-auto px-6">
          <aside class="blog-disclaimer" role="note">
            <p id="ymyl-title" class="mb-1 font-semibold">Upozornění</p>
            <p>Článek má čistě vzdělávací charakter a nepředstavuje investiční doporučení.</p>
          </aside>
        </div>
      </section>`;
}

export function renderArticleHtml(post) {
  const url = `${SITE_ORIGIN}/blog/${post.slug}/`;
  const pageTitle = `${post.title} | Blog Limitless Dreams`;
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    inLanguage: 'cs',
    datePublished: post.date,
    dateModified: post.updated,
    author: {
      '@type': 'Person',
      name: post.author,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Limitless Dreams',
      url: `${SITE_ORIGIN}/`,
    },
    image: post.ogImage,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    url,
  };
  const faqLd = post.faq.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: post.faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      }
    : null;

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(post.description)}" />
  <link rel="canonical" href="${escapeHtml(url)}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(post.description)}" />
  <meta property="og:url" content="${escapeHtml(url)}" />
  <meta property="og:image" content="${escapeHtml(post.ogImage)}" />
  <meta property="og:locale" content="cs_CZ" />
  <meta property="article:published_time" content="${escapeHtml(post.date)}" />
  <meta property="article:modified_time" content="${escapeHtml(post.updated)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(post.description)}" />
  <meta name="twitter:image" content="${escapeHtml(post.ogImage)}" />
  <script type="application/ld+json">
  ${JSON.stringify(articleLd, null, 2).replace(/</g, '\\u003c')}
  </script>${
    faqLd
      ? `\n  <script type="application/ld+json">\n  ${JSON.stringify(faqLd, null, 2).replace(/</g, '\\u003c')}\n  </script>`
      : ''
  }
  <link rel="stylesheet" href="/assets/cookieconsent.css?v=consent1" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="/assets/ld-theme.js?v=20261008"></script>
  <link rel="stylesheet" href="/assets/ld.css?v=blog2" />
</head>

<body class="bg-sand-50 text-[#35483C] antialiased font-sans">

  <header class="sticky top-0 z-40 border-b border-sand-200/80 bg-white/90 backdrop-blur">
    <div class="max-w-6xl mx-auto px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
      <a href="/" class="min-w-0 truncate text-sm font-semibold tracking-tight text-[#35483C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40 sm:text-base">Limitless Dreams</a>
      <nav class="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-sand-700" aria-label="Hlavní navigace">
        <a href="/#projekty" class="rounded-sm hover:text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Projekty</a>
        <a href="/#produkty" class="rounded-sm hover:text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Produkty</a>
        <a href="/blog/" class="rounded-sm text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Blog</a>
        <a href="/#o-nas" class="rounded-sm hover:text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">O nás</a>
        <a href="/#kontakt" class="inline-flex items-center rounded-full bg-[#35483C] px-4 py-2 text-white hover:opacity-90 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Kontakt</a>
      </nav>
      <button type="button" id="menu-toggle" class="md:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-sand-200 bg-white text-[#35483C] hover:border-sage transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40" aria-controls="mobile-drawer" aria-expanded="false" aria-label="Otevřít menu">
        <svg id="icon-open" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16"/></svg>
        <svg id="icon-close" class="hidden h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
  </header>

  <div id="mobile-backdrop" class="fixed inset-0 z-40 bg-[#35483C]/40 md:hidden" data-open="false" hidden></div>
  <aside id="mobile-drawer" class="fixed inset-y-0 right-0 z-50 flex w-[min(100%,20rem)] flex-col bg-white shadow-card-hover md:hidden" data-open="false" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" hidden>
    <div class="flex h-14 shrink-0 items-center justify-between border-b border-sand-200 px-4">
      <p id="mobile-menu-title" class="font-semibold text-[#35483C]">Menu</p>
      <button type="button" id="menu-close" class="inline-flex h-11 w-11 items-center justify-center rounded-full border border-sand-200 text-[#35483C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40" aria-label="Zavřít menu">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <nav class="flex-1 overflow-y-auto overscroll-contain px-4 py-4" aria-label="Mobilní navigace">
      <ul class="space-y-1">
        <li><a href="/#projekty" class="mobile-nav-link flex min-h-11 items-center rounded-2xl px-4 text-base font-medium text-[#35483C] hover:bg-sand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Projekty</a></li>
        <li><a href="/#produkty" class="mobile-nav-link flex min-h-11 items-center rounded-2xl px-4 text-base font-medium text-[#35483C] hover:bg-sand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Produkty</a></li>
        <li><a href="/blog/" class="mobile-nav-link flex min-h-11 items-center rounded-2xl bg-sand-100 px-4 text-base font-medium text-[#35483C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Blog</a></li>
        <li><a href="/#o-nas" class="mobile-nav-link flex min-h-11 items-center rounded-2xl px-4 text-base font-medium text-[#35483C] hover:bg-sand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">O nás</a></li>
        <li><a href="/#kontakt" class="mobile-nav-link mt-2 flex min-h-11 items-center justify-center rounded-full bg-[#35483C] px-4 text-base font-semibold text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40 focus-visible:ring-offset-2">Kontakt</a></li>
      </ul>
    </nav>
  </aside>

  <main>
    <article>
      <header class="border-b border-sand-200 bg-sand-50">
        <div class="max-w-3xl mx-auto px-6 py-12 md:py-16">
          <p class="mb-5">
            <a href="/blog/" class="inline-flex min-h-11 items-center text-sm text-sand-700 hover:text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">← Blog</a>
          </p>
          <p class="mb-4"><span class="blog-pill">${escapeHtml(post.topic)}</span></p>
          <h1 class="mb-5 text-4xl font-extrabold tracking-tight leading-[1.08] text-[#35483C] sm:text-5xl">${escapeHtml(post.title)}</h1>
          <p class="mb-6 text-lg leading-relaxed text-sand-500">${escapeHtml(post.description)}</p>
          <p class="blog-meta">
            <span>Autor: ${escapeHtml(post.author)}</span>
            <span>Publikováno: <time datetime="${escapeHtml(post.date)}">${escapeHtml(formatCzechDate(post.date))}</time></span>
            <span>Aktualizováno: <time datetime="${escapeHtml(post.updated)}">${escapeHtml(formatCzechDate(post.updated))}</time></span>
            <span>${escapeHtml(String(post.readingTime))} min čtení</span>
          </p>
        </div>
      </header>

      <div class="bg-white py-12 md:py-16">
        <div class="blog-prose max-w-3xl mx-auto px-6">
${post.html}
        </div>
      </div>
${renderYmylHtml(post.ymyl)}${renderFaqHtml(post.faq)}
    </article>
  </main>

  <footer class="border-t border-sand-200 bg-white">
    <div class="max-w-6xl mx-auto px-6 py-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-sand-500">
      <span>© 2026 Limitless Dreams</span>
      <span class="flex flex-col gap-2 sm:items-end">
        <span class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-x-4 sm:gap-y-1">
          <a href="/blog/" class="font-semibold text-[#35483C] underline underline-offset-4 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Blog</a>
          <a href="/ochrana-osobnich-udaju/" class="font-semibold text-[#35483C] underline underline-offset-4 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Ochrana osobních údajů</a>
          <a href="/obchodni-podminky/" class="font-semibold text-[#35483C] underline underline-offset-4 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Obchodní podmínky</a>
          <a href="/cookies/" data-cc="show-preferencesModal" class="font-semibold text-[#35483C] underline underline-offset-4 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">Nastavení cookies</a>
        </span>
        <span>IČO 22512195 · <a href="mailto:ahoj@limitlessdreams.cz" class="hover:text-[#35483C] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">ahoj@limitlessdreams.cz</a></span>
      </span>
    </div>
  </footer>

  <script src="/assets/cookieconsent.umd.js?v=consent1"></script>
  <script src="/assets/ld-consent.js?v=consent2"></script>
  <script src="/assets/ld-header.js?v=20261008"></script>
</body>
</html>
`;
}

const TOPIC_I18N = {
  AI: 'blog.topic.ai',
  Investice: 'blog.topic.investing',
  Marketing: 'blog.topic.marketing',
  'Digitální produkty': 'blog.topic.products',
  'Zákulisí projektů': 'blog.topic.behind',
};

export function renderListingHtml(posts) {
  if (!posts.length) return EMPTY_LIST_HTML;

  const pills = [
    `          <li><button type="button" class="blog-pill" data-topic="all" aria-pressed="true" data-i18n="blog.topic.all">Vše</button></li>`,
    ...TOPICS.map(
      (topic) =>
        `          <li><button type="button" class="blog-pill" data-topic="${escapeHtml(topic)}" aria-pressed="false" data-i18n="${TOPIC_I18N[topic]}">${escapeHtml(topic)}</button></li>`,
    ),
  ].join('\n');

  const cards = posts
    .map(
      (post) => `          <article class="blog-card" data-topic="${escapeHtml(post.topic)}">
            <a href="/blog/${escapeHtml(post.slug)}/" class="flex h-full flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40">
              <div class="blog-card-media">
                <span class="blog-pill">${escapeHtml(post.topic)}</span>
              </div>
              <div class="blog-card-body">
                <p class="blog-meta mb-3"><time datetime="${escapeHtml(post.date)}">${escapeHtml(formatCzechDate(post.date))}</time></p>
                <h2 class="mb-3 text-xl font-bold tracking-tight text-[#35483C]">${escapeHtml(post.title)}</h2>
                <p class="mb-6 flex-1 text-sm leading-relaxed text-sand-500 md:text-base">${escapeHtml(post.description)}</p>
                <span class="inline-flex w-fit items-center justify-center rounded-full bg-[#35483C] px-5 py-2.5 text-sm font-semibold text-white">Číst článek</span>
              </div>
            </a>
          </article>`,
    )
    .join('\n');

  return `        <ul class="mb-12 flex flex-wrap gap-2" aria-label="Témata blogu" data-i18n-aria="blog.topicsAria" id="blog-topic-filters">
${pills}
        </ul>

        <div id="blog-grid" class="blog-grid">
${cards}
        </div>

        <div id="blog-empty" class="rounded-[2rem] border border-sand-200 bg-sand-50 p-8 shadow-card md:p-12" hidden>
          <p class="mb-3 inline-flex rounded-full border border-sage/40 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sand-700" data-i18n="blog.empty.kicker">Připravujeme</p>
          <h2 class="mb-4 max-w-2xl text-3xl font-bold tracking-tight text-[#35483C] md:text-4xl" data-i18n="blog.empty.title">První články právě připravujeme</h2>
          <p class="mb-8 max-w-xl text-base leading-relaxed text-sand-500 md:text-lg" data-i18n="blog.empty.lead">
            Mezitím se můžete podívat na projekty a produkty Limitless Dreams.
          </p>
          <a href="/#projekty" class="inline-flex items-center justify-center rounded-full bg-[#35483C] px-7 py-3.5 text-base font-semibold text-white hover:opacity-90 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35483C]/40" data-i18n="blog.empty.cta">
            Zpět na projekty
          </a>
        </div>
        <p id="blog-filter-empty" class="mt-8 hidden text-sand-500" hidden>V tomto tématu zatím žádný článek není.</p>`;
}

export function renderFilterScript(posts) {
  if (!posts.length) return '';
  return `  <script>
    (function () {
      var filters = document.getElementById('blog-topic-filters');
      var cards = document.querySelectorAll('#blog-grid .blog-card');
      var empty = document.getElementById('blog-filter-empty');
      if (!filters || !cards.length) return;
      filters.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-topic]');
        if (!btn) return;
        var topic = btn.getAttribute('data-topic');
        filters.querySelectorAll('[data-topic]').forEach(function (el) {
          el.setAttribute('aria-pressed', el === btn ? 'true' : 'false');
        });
        var visible = 0;
        cards.forEach(function (card) {
          var show = topic === 'all' || card.getAttribute('data-topic') === topic;
          card.hidden = !show;
          if (show) visible += 1;
        });
        if (empty) {
          empty.hidden = visible !== 0;
          empty.classList.toggle('hidden', visible !== 0);
        }
      });
    })();
  </script>`;
}

function replaceBetween(source, start, end, inner) {
  const startIdx = source.indexOf(start);
  const endIdx = source.indexOf(end);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing markers ${start} ... ${end}`);
  }
  return `${source.slice(0, startIdx + start.length)}\n${inner}\n        ${source.slice(endIdx)}`;
}

function replaceSitemapBetween(source, inner) {
  const startIdx = source.indexOf(SITEMAP_START);
  const endIdx = source.indexOf(SITEMAP_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing sitemap markers ${SITEMAP_START} ... ${SITEMAP_END}`);
  }
  const block = inner ? `\n${inner}\n  ` : '\n  ';
  return `${source.slice(0, startIdx + SITEMAP_START.length)}${block}${source.slice(endIdx)}`;
}

export function renderSitemapEntries(posts) {
  return posts
    .map(
      (post) => `  <url>
    <loc>${SITE_ORIGIN}/blog/${post.slug}/</loc>
    <lastmod>${post.updated}</lastmod>
  </url>`,
    )
    .join('\n');
}

function listGeneratedPostDirs(blogDir) {
  if (!fs.existsSync(blogDir)) return [];
  return fs
    .readdirSync(blogDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'posts')
    .map((entry) => entry.name);
}

export function buildBlog(root = repoRootFrom()) {
  const postsDir = path.join(root, 'blog', 'posts');
  const blogDir = path.join(root, 'blog');
  const listingPath = path.join(blogDir, 'index.html');
  const sitemapPath = path.join(root, 'sitemap.xml');

  const posts = loadPublishedPosts(postsDir);
  const publishedSlugs = new Set(posts.map((post) => post.slug));

  for (const post of posts) {
    const dir = path.join(blogDir, post.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), renderArticleHtml(post), 'utf8');
  }

  for (const slug of listGeneratedPostDirs(blogDir)) {
    if (!publishedSlugs.has(slug)) {
      fs.rmSync(path.join(blogDir, slug), { recursive: true, force: true });
    }
  }

  let listing = fs.readFileSync(listingPath, 'utf8');
  listing = listing.replace('/assets/ld.css?v=blog1', '/assets/ld.css?v=blog2');
  listing = replaceBetween(listing, LIST_START, LIST_END, renderListingHtml(posts));
  if (listing.includes(FILTER_START) && listing.includes(FILTER_END)) {
    const filterInner = renderFilterScript(posts);
    const startIdx = listing.indexOf(FILTER_START);
    const endIdx = listing.indexOf(FILTER_END);
    const filterBlock = filterInner ? `\n${filterInner}\n  ` : '\n  ';
    listing = `${listing.slice(0, startIdx + FILTER_START.length)}${filterBlock}${listing.slice(endIdx)}`;
  } else if (posts.length) {
    throw new Error('blog/index.html is missing BLOG_FILTER markers');
  }
  fs.writeFileSync(listingPath, listing, 'utf8');

  let sitemap = fs.readFileSync(sitemapPath, 'utf8');
  sitemap = replaceSitemapBetween(sitemap, renderSitemapEntries(posts));
  fs.writeFileSync(sitemapPath, sitemap, 'utf8');

  return { posts, count: posts.length };
}

function parseArgs(argv) {
  const args = { root: repoRootFrom() };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) {
      args.root = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return args;
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  try {
    const { root } = parseArgs(process.argv.slice(2));
    const result = buildBlog(root);
    console.log(`Blog build complete: ${result.count} published post(s).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
