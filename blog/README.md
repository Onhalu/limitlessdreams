# Blog Limitless Dreams

Články se píšou jako Markdown soubory. HTML stránky, výpis na `/blog/` a `sitemap.xml` se z nich sestaví automaticky.

## Jak přidat nový článek

1. Zkopírujte ukázku `blog/posts/_example.md` do nového souboru `blog/posts/<slug>.md`.
   - Název souboru pište malými písmeny, bez diakritiky, slova oddělte pomlčkou. Příklad: `blog/posts/jak-zacit-s-ai.md`.
   - Soubory začínající podtržítkem (`_example.md`) se nikdy nepublikují.
2. Vyplňte YAML hlavičku na začátku souboru:

```yaml
---
title: "Název článku"
description: "Krátký popis pro vyhledávače, náhled odkazu a kartu na /blog/."
date: 2026-12-22
updated: 2026-12-22
topic: AI
author: Ondřej Haluza
slug: jak-zacit-s-ai
reading_time: 4
ymyl: false
draft: true
og_image: /hero-user-tight.jpg
faq:
  - q: První otázka?
    a: Stručná odpověď.
---
```

Povinné údaje: `title`, `description`, `date` (`YYYY-MM-DD`) a `topic`.

Povolená témata: `AI`, `Investice`, `Marketing`, `Digitální produkty`, `Zákulisí projektů`.

Volitelné údaje:

- `updated` — datum poslední úpravy, výchozí je `date`
- `author` — výchozí je `Ondřej Haluza`
- `slug` — výchozí je název souboru bez `.md`
- `reading_time` — minuty čtení; když chybí, spočítají se z textu
- `ymyl` — `true` u článků o investicích; zobrazí vzdělávací upozornění, že nejde o investiční doporučení
- `draft` — `true` článek při buildu přeskočí
- `og_image` — náhledový obrázek; výchozí je `/hero-user-tight.jpg`
- `faq` — seznam otázek a odpovědí; vykreslí blok Časté otázky a `FAQPage` JSON-LD

3. Pod hlavičku napište tělo článku v Markdownu. Podporované jsou nadpisy, odstavce, tučné a kurzíva, seznamy, citace, odkazy, obrázky, tabulky, kód a vodorovné čáry.
4. Dokud článek není hotový, nechte `draft: true`.
5. Až má jít ven, nastavte `draft: false`, commitněte soubor a otevřete pull request, nebo změnu slučte do `main`.

## Co se stane po sloučení do `main`

1. GitHub Actions v `.github/workflows/deploy-wedos.yml` spustí `node scripts/build-blog.mjs`.
2. Skript přeskočí koncepty a soubory začínající `_`.
3. Pro každý publikovaný článek vytvoří `blog/<slug>/index.html` podle vzhledu `blog/_template.html`.
4. Aktualizuje výpis na `/blog/`:
   - bez článků zůstane stav „První články právě připravujeme“
   - s články se zobrazí karty od nejnovější a témata půjdou filtrovat
5. Do `sitemap.xml` doplní URL publikovaných článků. Šablona `_template.html` ani koncepty se do sitemap nedávají.
6. Teprve potom proběhne kontrola `sitemap.xml` a nahrání na WEDOS.

Na hosting se **nenahrávají** zdrojové Markdown soubory (`blog/posts/`), složka `scripts/` ani `blog/README.md`. Nahrají se vygenerované stránky `blog/<slug>/index.html`, upravený `blog/index.html` a `sitemap.xml`.

## Lokální kontrola

V kořeni repozitáře, bez `npm install`:

```bash
node scripts/test-blog-build.mjs
node scripts/build-blog.mjs
```

Build potřebuje Node.js 20 nebo novější.

## Úpravy existujícího článku

Upravte Markdown, případně `updated`, a znovu slučte do `main`. Build stránku přepíše. Když článek smažete nebo vrátíte do konceptu, další build odstraní jeho HTML a záznam v sitemap.
