# leafygreen.cz (Leafy Green) — Architectural Case Study

> **Notice on Proprietary Code & NDA Compliance:**  
> This website was designed and built as a commercial deliverable for a paying client.  
> To protect client intellectual property, copyrighted photography, and proprietary business configurations,  
> the production source repository remains private. This repository serves as an objective  
> architectural breakdown, bilingual & GEO strategy report, and sanitized code showcase.

[📐 System Architecture](architecture.md) · [🔍 SEO & GEO Strategy](seo.md) · [👤 Return to Portfolio](https://sehnalik.com)

---

## Overview & Scope

| Attribute | Specification |
| :--- | :--- |
| **Site Type** | Bilingual B2B Urban Farm Platform, Product Catalog & Embedded CMS for Restaurants, Hotels & Catering |
| **Status** | Completed — Live Audit Published (website screenshots pending upload; target domain: `leafygreen.cz`) |
| **Runtime Topology** | Edge-First SSR + Embedded CMS Monolith (Cloudflare Workers, `nodejs_compat`) |
| **Frontend Stack** | Astro 7 (`^7.5.3`, `output: "server"`) / Modular Native CSS + Tailwind CSS v4 (Admin) / Strict External Vanilla TypeScript |
| **Admin Islands** | React 19 (`^19.3.1`) — strictly scoped to `/admin/*` (zero framework hydration on public routes) |
| **Data, Storage & AI** | Cloudflare D1 (SQLite via Drizzle ORM) / Cloudflare R2 (`leafygreen-assets`) / Cloudflare KV (30-day translation cache) / Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) |
| **CMS & Mail Engine** | Embedded KideCMS (`@kidecms/core`) with 10 collections + Daily R2 Snapshots / Resend Transactional Mail API |
| **Internationalization** | Czech (`cs`, root `/`) + English (`/en/*`) across 6 localized route pairs with 3-tier automatic CS → EN Workers AI translation |
| **Security Posture** | Zero inline CSS & JS (`script-src 'self'; style-src 'self'`), HSTS preload, strict Origin/Referer verification, D1 IP rate limiting (`5` req / `10` min), Zod v4 validation |
| **Automated Testing** | Vitest (`^4.1.12`) — 26 unit tests across 4 suites covering contact security/API, i18n routing, Workers AI translation caching, and R2 backup validation |
| **Architecture Specification** | Single unified master document in [`architecture.md`](architecture.md) |
| **SEO & GEO Strategy** | Technical SEO, Schema.org `@graph`, and `llms.txt` report in [`seo.md`](seo.md) |

---

## Visual Showcase & Interface Gallery

> **Pending Upload:**  
> Desktop and mobile interface screenshots (`images/`) will be uploaded here shortly.

---

## Core Web Vitals & Real Performance Audits

<p align="center">
  <img src="images/lighthouse.webp" alt="Leafy Green — Lighthouse Audit (99 Performance, 100 Accessibility, 92 Best Practices, 100 SEO, 3/3 Agentic Browsing)" width="100%">
</p>

### Performance & Audit Takeaways
- **Lighthouse Category Scores:** **99** Performance, **100** Accessibility, **92** Best Practices, and **100** SEO.
- **Agentic Browsing (`3/3`):** Passed all 3 AI agent readiness checks, powered by live CMS-driven [`/llms.txt`](seo.md#3-generative-engine-optimization-geo-llmstxt--llms-fulltxt) & `/llms-full.txt` endpoints, clean crawler rules in `/robots.txt`, and structured `Schema.org` `@graph` JSON-LD.
- **Zero Public Framework Runtime:** Public pages compile to server-rendered HTML with zero React hydration overhead, modular external CSS, self-hosted `@fontsource/inter`, and native `<details>`/`<dialog>` progressive enhancement.
- **Edge Delivery & Art Direction:** Cloudflare Workers edge caching (`s-maxage=60, stale-while-revalidate=300`), explicit image dimensions, and responsive `<picture>` hero art direction (`fetchpriority="high"`) keep rendering fast and visually stable.

For full architectural drivers, see [`architecture.md § 10`](architecture.md#10-technical-seo-geo-llmstxt--performance-audits).

---

## Technical SEO, Bilingual Crawlability & GEO (`llms.txt`)

Technical SEO and Generative Engine Optimization (GEO) are engineered directly into the Astro 7 SSR layer for both Czech (`cs`) and English (`en`) hospitality buyers across Prague:

- **Linked Schema.org JSON-LD `@graph` (`BaseLayout.astro` + `JsonLd.astro`):** Every public route emits XSS-safe JSON-LD (`<` escaped as `\u003c`) connecting `Organization` (`#organization`), `LocalBusiness` (`#localbusiness`, dynamically parsing the farm's Czech postal address from CMS `siteSettings`), and `WebSite` (`#website`). Route views append `WebPage`, `CollectionPage` + `ItemList`/`Product`, `AboutPage` + `FAQPage`, `ImageGallery` + `ImageObject`, and `ContactPage`.
- **Live AI Discovery Endpoints (`/llms.txt` & `/llms-full.txt`):** Server-rendered plain-text profiles pull directly from KideCMS at request time—exposing farm identity, Prague delivery coverage, structured product catalog with flavor profiles and culinary uses, growing pillars, FAQs, and an English overview for AI search engines and LLM agents.
- **Bilingual Route Parity & `hreflang`:** Six shared locale-aware page views serve `/` ⇄ `/en`, `/produkty` ⇄ `/en/products`, `/o-nas` ⇄ `/en/about`, `/galerie` ⇄ `/en/gallery`, `/kontakt` ⇄ `/en/contact`, and `/ochrana-osobnich-udaju` ⇄ `/en/privacy-policy` with reciprocal `cs`, `en`, and `x-default` alternates in both `<head>` and `/sitemap.xml`.
- **CMS-Manageable SEO (`/admin/seo`):** A dedicated versioned `seo` singleton exposes global and per-page titles, descriptions, keywords, smart brand suffixing (`applyTitleSuffix()`), and OpenGraph image controls without code redeployments.
- **Crawl Hygiene & Error Boundaries:** `robots.txt` disallows `/admin` and `/api/` while pointing to `/sitemap.xml` and `/llms.txt`; `?preview` URLs automatically emit `noindex, nofollow` and `Cache-Control: no-store`; `/sitemap.xml` avoids artificial daily `<lastmod>` churn; and localized `404`/`500` pages enforce `noindex, nofollow` with a D1-free `500` failure boundary.

For the full SEO & GEO implementation report, see **[`seo.md`](seo.md)**.

---

## Key Engineering Highlights

- **Strict Zero-Inline CSS & JS Security Boundary:** Public routes ship zero `style=""` attributes, `<style>` tags, `onclick` handlers, or `<script is:inline>` blocks. `astro.config.mjs` enforces `build.inlineStylesheets: "never"` and `vite.build.assetsInlineLimit: 0`, allowing a strict production Content-Security-Policy (`script-src 'self'; style-src 'self'; frame-ancestors 'none'; object-src 'none'`).
- **Single-Deployable Edge Monolith (Astro 7 + KideCMS):** Public pages, the `/admin` backoffice, scheduled tasks, and API endpoints run in one Cloudflare Worker backed by D1 and R2. Public routes read CMS data in-process via `src/lib/content.ts` with typed fallbacks (`defaults.ts`) so empty or degraded database states never cause 500 errors.
- **3-Tier Automatic Czech → English Translation (`src/lib/auto-translate.ts`):** Editors maintain content once in Czech inside `/admin`. English routes resolve text through a four-stage cascade: (1) instant zero-cost curated native English match, (2) 400-entry in-memory cache, (3) 30-day Cloudflare KV cache keyed by `SHA-256`, and (4) Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`), with safe fallback to Czech when offline.
- **Native Progressive Enhancement (Zero Public UI Frameworks):** Expandable product specification panels and FAQ accordions use native `<details>`/`<summary>` enhanced with synchronized CSS transitions; the mobile navigation drawer and photo lightbox use native `<dialog>` elements with keyboard support; and contact forms pair native `:user-invalid` constraint validation with `aria-live` announcements.
- **Hardened Inquiry Pipeline & Dual Transactional Emails (`POST /api/contact`):** Enforces strict same-origin `Origin`/`Referer` checks (no JSON bypass), D1-backed IP rate limiting (`5` requests / `10` minutes with `Retry-After`), a `32 KB` body byte cap (`413`), silent honeypot dropping, Zod v4 validation, D1 inquiry archiving (`inquiries` read-only CMS collection with `deliveryStatus` tracking), and Resend dispatch with transient `5xx`/`429` retry for both the owner lead alert and automatic client confirmation email.
- **Automated Daily R2 Backups & Selective Restore (`/admin/backups`):** A scheduled KideCMS task runs every 24 hours to export versioned JSON snapshots of all 9 content collections (explicitly excluding admin credentials) into a private `backups/` R2 prefix with 30-snapshot retention, path-traversal filename validation, Zod schema checks, and a custom admin UI supporting selective `merge` or confirmed `replace` restores with automatic FTS5 reindexing.
- **Editorial Design System & Self-Hosted Typography:** Organic Olive Moss palette (`#455628`, `#263218`, `#f4f5ef`, `#1a2114`) paired with self-hosted `@fontsource/inter` (full Latin-ext support for Czech diacritics) and responsive `<picture>` art direction (`hero-editorial-mobile.webp` + `hero-editorial.webp`).

---

## Showcase Components & Sanitized Patterns

To demonstrate authentic engineering patterns from the production codebase without exposing client copy, photography, or private configurations, the following sanitized modules are included:

- 🌿 [`components/SanitizedProductPanel.astro`](components/SanitizedProductPanel.astro) — Native `<details>`/`<summary>` product panel with multi-photo thumbnail switching, intrinsic dimensions, and deep-linked inquiry URL generation (`?produkt=&kategorie=`).
- 🖼️ [`components/SanitizedGalleryLightbox.astro`](components/SanitizedGalleryLightbox.astro) — Category-filterable photo gallery paired with a zero-dependency native `<dialog>` lightbox and keyboard navigation.
- ⚡ [`examples/sanitized-edge-patterns.ts`](examples/sanitized-edge-patterns.ts) — 3-tier Cloudflare Workers AI + KV (`SHA-256`) edge auto-translation pipeline, strict same-origin request guard, byte-bounded payload parser, and Resend transient retry helper.

---

## Inquiries & Author

Designed & developed by **Robin Sehnalík**.  
For frontend contract availability or portfolio inquiries: [https://sehnalik.com](https://sehnalik.com).
