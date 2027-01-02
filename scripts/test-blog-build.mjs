#!/usr/bin/env node
/**
 * Unit + integration tests for the Markdown blog build.
 * Run: node scripts/test-blog-build.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildBlog,
  calculateReadingTime,
  escapeHtml,
  formatCzechDate,
  loadPublishedPosts,
  normalizePost,
  parseFrontmatter,
  renderArticleHtml,
  renderMarkdown,
  shouldSkipFile,
} from './build-blog.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok  ${name}`);
  } catch (error) {
    console.error(`not ok  ${name}`);
    throw error;
  }
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents, 'utf8');
}

function makeFixtureRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-blog-'));
  fs.mkdirSync(path.join(root, 'blog', 'posts'), { recursive: true });
  fs.copyFileSync(path.join(repoRoot, 'blog', 'index.html'), path.join(root, 'blog', 'index.html'));
  fs.copyFileSync(path.join(repoRoot, 'blog', '_template.html'), path.join(root, 'blog', '_template.html'));
  fs.copyFileSync(path.join(repoRoot, 'sitemap.xml'), path.join(root, 'sitemap.xml'));
  return root;
}

const sampleMarkdown = `---
title: "Test: uvozovky & znaky"
description: "Popis s <tagem> a &."
date: 2026-12-20
updated: 2026-12-22
topic: AI
author: Test Autor
slug: test-clanek
ymyl: true
faq:
  - q: První otázka?
    a: První odpověď.
  - q: Druhá otázka?
    a: Druhá odpověď.
---

Úvodní odstavec s **tučným**, *kurzíva*, ~~škrtnutým~~ a \`kódem\`.

## Kapitola

Odkaz na [projekty](/#projekty) a obrázek ![Logo](/logo.png).

### Podkapitola

- první bod
- druhý bod

1. krok jedna
2. krok dva

> Citace v bloku.

| Sloupec | Hodnota |
| --- | --- |
| A | 1 |

---

\`\`\`js
console.log("ahoj");
\`\`\`
`;

test('parseFrontmatter reads scalars, booleans and FAQ list', () => {
  const { data, body } = parseFrontmatter(sampleMarkdown);
  assert.equal(data.title, 'Test: uvozovky & znaky');
  assert.equal(data.topic, 'AI');
  assert.equal(data.ymyl, true);
  assert.equal(data.faq.length, 2);
  assert.equal(data.faq[0].q, 'První otázka?');
  assert.equal(data.faq[1].a, 'Druhá odpověď.');
  assert.match(body, /Úvodní odstavec/);
});

test('escapeHtml encodes frontmatter-sensitive characters', () => {
  assert.equal(escapeHtml(`A & B <C> "D"`), 'A &amp; B &lt;C&gt; &quot;D&quot;');
});

test('formatCzechDate uses Czech day. month. year', () => {
  assert.equal(formatCzechDate('2026-12-22'), '22. 12. 2026');
});

test('renderMarkdown covers required block and inline elements', () => {
  const html = renderMarkdown(parseFrontmatter(sampleMarkdown).body);
  assert.match(html, /<h2>Kapitola<\/h2>/);
  assert.match(html, /<h3>Podkapitola<\/h3>/);
  assert.match(html, /<strong>tučným<\/strong>/);
  assert.match(html, /<em>kurzíva<\/em>/);
  assert.match(html, /<del>škrtnutým<\/del>/);
  assert.match(html, /<code>kódem<\/code>/);
  assert.match(html, /<a href="\/#projekty">projekty<\/a>/);
  assert.match(html, /<img src="\/logo.png" alt="Logo"/);
  assert.match(html, /<ul><li>první bod<\/li><li>druhý bod<\/li><\/ul>/);
  assert.match(html, /<ol><li>krok jedna<\/li><li>krok dva<\/li><\/ol>/);
  assert.match(html, /<blockquote>/);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Sloupec<\/th>/);
  assert.match(html, /<hr \/>/);
  assert.match(html, /<pre><code class="language-js">/);
  assert.match(html, /console\.log\(&quot;ahoj&quot;\)/);
});

test('renderMarkdown escapes raw HTML in text', () => {
  const html = renderMarkdown('Text <script>alert(1)</script>');
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
});

test('calculateReadingTime returns at least 1 minute', () => {
  assert.equal(calculateReadingTime('krátký text'), 1);
  const long = Array.from({ length: 450 }, () => 'slovo').join(' ');
  assert.equal(calculateReadingTime(long), 2);
});

test('shouldSkipFile skips underscore names and drafts', () => {
  assert.equal(shouldSkipFile('_example.md', { draft: false }), true);
  assert.equal(shouldSkipFile('hotovo.md', { draft: true }), true);
  assert.equal(shouldSkipFile('hotovo.md', { draft: false }), false);
});

test('normalizePost applies defaults and validates topic', () => {
  const post = normalizePost(
    'muj-clanek.md',
    `---
title: Název
description: Popis
date: 2026-01-02
topic: Marketing
---

Tělo.
`,
  );
  assert.equal(post.slug, 'muj-clanek');
  assert.equal(post.author, 'Ondřej Haluza');
  assert.equal(post.updated, '2026-01-02');
  assert.equal(post.ymyl, false);
  assert.equal(post.draft, false);
  assert.throws(
    () =>
      normalizePost(
        'x.md',
        `---
title: Název
description: Popis
date: 2026-01-02
topic: Jiné
---
`,
      ),
    /topic must be one of/,
  );
});

test('renderArticleHtml includes canonical, consent, YMYL and FAQ JSON-LD', () => {
  const post = normalizePost('test-clanek.md', sampleMarkdown);
  const html = renderArticleHtml(post);
  assert.match(html, /rel="canonical" href="https:\/\/www\.limitlessdreams\.cz\/blog\/test-clanek\/"/);
  assert.match(html, /ld-consent\.js\?v=consent2/);
  assert.match(html, /cookieconsent\.umd\.js\?v=consent1/);
  assert.match(html, /"@type": "Article"/);
  assert.match(html, /"@type": "FAQPage"/);
  assert.match(html, /Článek má čistě vzdělávací charakter/);
  assert.match(html, /<details>/);
  assert.match(html, /Autor: Test Autor/);
  assert.match(html, /22\. 12\. 2026/);
  assert.equal(html.includes('noindex'), false);
  assert.match(html, /content="Popis s &lt;tagem&gt; a &amp;."/);
});

test('loadPublishedPosts skips drafts and underscore files and sorts newest first', () => {
  const root = makeFixtureRoot();
  write(
    path.join(root, 'blog', 'posts', '_example.md'),
    `---
title: Skrytý
description: Draft
date: 2026-12-22
topic: AI
draft: true
---
Neveřejné.
`,
  );
  write(
    path.join(root, 'blog', 'posts', 'stary.md'),
    `---
title: Starší
description: Starší popis
date: 2026-11-01
topic: Marketing
---
Starší text.
`,
  );
  write(
    path.join(root, 'blog', 'posts', 'novy.md'),
    `---
title: Novější
description: Novější popis
date: 2026-12-21
topic: Investice
draft: false
---
Novější text.
`,
  );
  write(
    path.join(root, 'blog', 'posts', 'koncept.md'),
    `---
title: Koncept
description: Koncept popis
date: 2026-12-22
topic: AI
draft: true
---
Koncept.
`,
  );
  const posts = loadPublishedPosts(path.join(root, 'blog', 'posts'));
  assert.deepEqual(
    posts.map((post) => post.slug),
    ['novy', 'stary'],
  );
  fs.rmSync(root, { recursive: true, force: true });
});

test('build keeps empty listing and sitemap markers when there are 0 posts', () => {
  const root = makeFixtureRoot();
  write(
    path.join(root, 'blog', 'posts', '_example.md'),
    fs.readFileSync(path.join(repoRoot, 'blog', 'posts', '_example.md'), 'utf8'),
  );
  const result = buildBlog(root);
  assert.equal(result.count, 0);
  const listing = fs.readFileSync(path.join(root, 'blog', 'index.html'), 'utf8');
  assert.match(listing, /První články právě připravujeme/);
  assert.match(listing, /id="blog-empty"/);
  assert.match(listing, /id="blog-grid" class="blog-grid" hidden/);
  assert.equal(listing.includes('blog-card" data-topic'), false);
  assert.equal(listing.includes('data-topic="all"'), false);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<!-- BLOG_POSTS_START -->/);
  assert.match(sitemap, /<!-- BLOG_POSTS_END -->/);
  assert.equal(sitemap.includes('/blog/nazev-clanku/'), false);
  assert.equal(sitemap.includes('_template'), false);
  assert.match(sitemap, /https:\/\/www\.limitlessdreams\.cz\/blog\//);
  assert.match(sitemap, /https:\/\/www\.limitlessdreams\.cz\/odkazy\//);
  fs.rmSync(root, { recursive: true, force: true });
});

test('build writes article HTML, listing cards, filters and sitemap entries', () => {
  const root = makeFixtureRoot();
  write(path.join(root, 'blog', 'posts', 'test-clanek.md'), sampleMarkdown);
  write(
    path.join(root, 'blog', 'posts', 'marketing-tipy.md'),
    `---
title: Marketing tipy
description: Krátký marketingový perex.
date: 2026-12-01
topic: Marketing
---

## Úvod

Text článku.
`,
  );
  const result = buildBlog(root);
  assert.equal(result.count, 2);

  const article = fs.readFileSync(path.join(root, 'blog', 'test-clanek', 'index.html'), 'utf8');
  assert.match(article, /<h1[^>]*>Test: uvozovky &amp; znaky<\/h1>/);
  assert.match(article, /blog-prose/);
  assert.match(article, /FAQPage/);

  const listing = fs.readFileSync(path.join(root, 'blog', 'index.html'), 'utf8');
  assert.match(listing, /id="blog-grid" class="blog-grid">/);
  assert.match(listing, /id="blog-empty"[^>]*hidden/);
  assert.match(listing, /data-topic="all"/);
  assert.match(listing, /href="\/blog\/test-clanek\/"/);
  assert.match(listing, /href="\/blog\/marketing-tipy\/"/);
  const first = listing.indexOf('/blog/test-clanek/');
  const second = listing.indexOf('/blog/marketing-tipy/');
  assert.ok(first !== -1 && second !== -1 && first < second);
  assert.match(listing, /blog-topic-filters/);

  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(
    sitemap,
    /<loc>https:\/\/www\.limitlessdreams\.cz\/blog\/test-clanek\/<\/loc>\s*<lastmod>2026-12-22<\/lastmod>/,
  );
  assert.match(
    sitemap,
    /<loc>https:\/\/www\.limitlessdreams\.cz\/blog\/marketing-tipy\/<\/loc>\s*<lastmod>2026-12-01<\/lastmod>/,
  );
  assert.equal(sitemap.includes('_template.html'), false);

  fs.rmSync(path.join(root, 'blog', 'posts', 'test-clanek.md'));
  fs.rmSync(path.join(root, 'blog', 'posts', 'marketing-tipy.md'));
  const emptyAgain = buildBlog(root);
  assert.equal(emptyAgain.count, 0);
  assert.equal(fs.existsSync(path.join(root, 'blog', 'test-clanek')), false);
  const restored = fs.readFileSync(path.join(root, 'blog', 'index.html'), 'utf8');
  assert.match(restored, /První články právě připravujeme/);
  const sitemapEmpty = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.equal(sitemapEmpty.includes('/blog/test-clanek/'), false);
  fs.rmSync(root, { recursive: true, force: true });
});

console.log(`\n${passed} tests passed`);
