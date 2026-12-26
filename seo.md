# Technical SEO, Bilingual Crawlability & GEO Report — Leafy Green (`leafygreen.cz`)

This document details the technical Search Engine Optimization (SEO), structured data (`Schema.org` JSON-LD), bilingual international routing (`hreflang`), Generative Engine Optimization (GEO via `/llms.txt` & `/llms-full.txt`), CMS-driven metadata management, and Core Web Vitals readiness engineered for **Leafy Green** (`https://leafygreen.cz`), a Prague urban farm serving restaurants, hotels, and catering kitchens.

---

## 1. Executive Summary

For a specialized B2B local supplier targeting Prague chefs, hospitality groups, and international fine-dining kitchens, organic discoverability depends on four pillars:

1. **Connected Entity Graph (`Schema.org` JSON-LD):** Every public route outputs a single XSS-safe `@graph` linking `Organization`, `LocalBusiness` (Prague 8 – Troja), `WebSite`, and route-specific entities (`CollectionPage` + `ItemList`/`Product`, `AboutPage` + `FAQPage`, `ImageGallery` + `ImageObject`, `ContactPage`).
2. **Generative Engine Optimization (GEO):** Dynamic `/llms.txt` and `/llms-full.txt` endpoints serve live, structured Markdown profiles directly from KideCMS so AI answer engines (ChatGPT Search, Perplexity, Claude, Google AI Overviews) cite accurate product varieties, flavor profiles, culinary uses, and farm contact details.
3. **Bilingual Parity & Crawl Discipline:** Six Czech/English route pairs expose reciprocal `hreflang` (`cs`, `en`, `x-default`) tags in both `<head>` and `/sitemap.xml`, crawlable `<a hreflang>` language switchers, clean `robots.txt` exclusions, and zero fake daily `<lastmod>` timestamps.
4. **CMS-Manageable Metadata & Zero-Inline Performance:** Administrators manage global and per-page SEO fields directly via `/admin/seo`, while public pages ship zero inline CSS/JS, self-hosted fonts, art-directed hero `<picture>` elements, and edge `stale-while-revalidate` caching.

---

## 2. Rich Structured Data (`Schema.org` Linked `@graph`)

- **Files:** `src/layouts/BaseLayout.astro`, `src/components/seo/JsonLd.astro`, `src/lib/content.ts` (`parseAddressForJsonLd`), and `src/components/pages/*.astro`.
- **XSS-Safe Serialization:** `JsonLd.astro` serializes every `@graph` payload with `.replace(/</g, "\\u003c")`, preventing embedded content from breaking out of `<script type="application/ld+json">`.
- **Dynamic CMS Grounding:** Rather than hardcoding address or image strings, `BaseLayout.astro` parses the CMS-managed `settings.address` via `parseAddressForJsonLd()` into structured `streetAddress`, `postalCode`, `addressLocality`, and `addressCountry: "CZ"`, and resolves `LocalBusiness.image` from `settings.ogImage`.
- **Emitted Schema Entities by Route:**
  1. **Global Base Graph (all public routes):**
     - `Organization` (`#organization`): brand name, legal name, URL, email, telephone, logo, and social `sameAs` links (`Instagram`, `Facebook`, `YouTube`).
     - `LocalBusiness` (`#localbusiness`): localized name (`Městská farma Praha` / `Prague Urban Farm`), description, structured `PostalAddress`, `areaServed` (`City: Praha` / `Prague`), and `parentOrganization` link to `#organization`.
     - `WebSite` (`#website`): `inLanguage: ["cs-CZ", "en-US"]`, linked to `#organization`.
  2. **Homepage (`/` & `/en`):** `WebPage` linked to `#website` and `#localbusiness`.
  3. **Products (`/produkty` & `/en/products`):** `CollectionPage` + `ItemList` containing a `Product` entry for every published catalog item (`name`, `description`, `category`, absolute `image` URL, and `Brand`).
  4. **About & FAQ (`/o-nas` & `/en/about`):** `AboutPage` + `FAQPage` generating `Question` / `acceptedAnswer` pairs directly from published `cms_faqs` documents.
  5. **Gallery (`/galerie` & `/en/gallery`):** `ImageGallery` with `associatedMedia` `ImageObject` nodes for every deduplicated farm and product photo.
  6. **Contact (`/kontakt` & `/en/contact`):** `ContactPage` linked to `#website`.

---

## 3. Generative Engine Optimization (GEO): `/llms.txt` & `/llms-full.txt`

- **Files:** `src/pages/llms.txt.ts`, `src/pages/llms-full.txt.ts`, `src/components/seo/SeoHead.astro`, `src/pages/robots.txt.ts`.
- **Discovery Signals:**
  - Every HTML document exposes `<link rel="alternate" type="text/plain" title="LLMs Context" href="/llms.txt" />` in `<head>`.
  - `robots.txt` documents both endpoints for AI crawler discovery.
- **Live CMS Content:**
  - **`/llms.txt`:** Concise index listing operator identity, Prague delivery coverage, contact details, bilingual CS/EN key routes, category summaries, active varieties, and social profiles (`Cache-Control: public, max-age=1800`).
  - **`/llms-full.txt`:** Full structured Markdown dossier combining the complete farm story, controlled-environment agriculture overview, ecological growing pillars, every published product (with full description, flavor profile, culinary uses, and direct deep-linked inquiry URL), all published FAQs, and a dedicated English overview section.

---

## 4. Bilingual Routing, Canonicalization & Crawlability

### Reciprocal `hreflang` & Crawlable Language Switcher
- **Files:** `src/lib/i18n.ts`, `src/components/seo/SeoHead.astro`, `src/components/common/SiteHeader.astro`.
- **Implementation:**
  - Every page computes exact canonical, Czech (`cs`), English (`en`), and `x-default` (Czech) URLs from the single `ROUTE_MAP` table (`/` ⇄ `/en`, `/produkty` ⇄ `/en/products`, `/o-nas` ⇄ `/en/about`, `/galerie` ⇄ `/en/gallery`, `/kontakt` ⇄ `/en/contact`, `/ochrana-osobnich-udaju` ⇄ `/en/privacy-policy`).
  - `SeoHead.astro` emits `<link rel="canonical">`, reciprocal `<link rel="alternate" hreflang="cs"|"en"|"x-default">`, `<meta property="og:locale">` (`cs_CZ` / `en_US`), `<meta property="og:locale:alternate">`, and regional Prague geo signals (`geo.region: CZ-10`, `geo.placename: Praha`).
  - `SiteHeader.astro` renders semantic `<a lang="cs" hreflang="cs">` and `<a lang="en" hreflang="en">` links (in both the top bar and drawer) rather than JavaScript-only buttons, allowing search crawlers to traverse bilingual pairs natively.

### Bilingual XML Sitemap & Robots Policy
- **Files:** `src/pages/sitemap.xml.ts`, `src/pages/robots.txt.ts`.
- **Implementation:**
  - `/sitemap.xml` emits all **12 bilingual URLs** (6 CS + 6 EN) with full `xmlns:xhtml` `hreflang="cs"`, `hreflang="en"`, and `hreflang="x-default"` alternates and route-tailored `changefreq` and `priority` (`1.0` home, `0.9` products, `0.8` about/contact, `0.7` gallery, `0.3` privacy).
  - Explicitly omits per-request `new Date()` `<lastmod>` tags so crawlers are not fed misleading daily modification dates.
  - `/robots.txt` allows `/` for `*`, disallows `/admin`, `/admin/`, and `/api/`, and declares `Sitemap: https://leafygreen.cz/sitemap.xml`.

---

## 5. CMS-Manageable SEO (`/admin/seo`) & Indexation Hygiene

- **Files:** `src/cms/collections/seo.ts`, `src/lib/content.ts` (`getSeoSettings`, `applyTitleSuffix`), `src/pages/404.astro`, `src/pages/500.astro`.
- **Admin Control Without Redeploys:**
  - Dedicated versioned `seo` singleton (`cms_seo`, up to 20 revisions) linked directly in the `/admin` sidebar under **SEO a Metadata**.
  - Provides global fallback metadata plus collapsible per-page overrides (title, description, keywords) for Home, Products, About, Gallery, and Contact, alongside a configurable `titleSuffix` (` | Leafy Green`) and default `ogImage` (`1200 × 630`).
  - `applyTitleSuffix()` prevents duplicated brand suffixes whenever a custom title already includes `"Leafy Green"`.
- **Draft & Error Non-Indexation:**
  - `SeoHead.astro` automatically injects `<meta name="robots" content="noindex, nofollow" />` whenever `?preview` is present or `noIndex={true}` is passed, preventing unpublished CMS drafts from entering the search index.
  - Both `404.astro` and `500.astro` detect locale (`/en/*` vs. Czech), enforce `noIndex={true}`, and omit the footer form. `500.astro` never queries D1, ensuring an isolated failure boundary.

---

## 6. Semantic HTML, Media Priority & Core Web Vitals Readiness

- **Strict Heading & Landmark Hierarchy:** Every public page wraps primary content in a single `<main id="main-content">` landmark with a skip-to-content link, exactly one `<h1>` per route, sequential `<h2>` section headings, and semantic `<article>`, `<figure>`, `<figcaption>`, `<details>`, and `<dialog>` elements.
- **LCP Art Direction & Image Dimensions:**
  - `HeroSection.astro` uses `<picture>` to serve a portrait-cropped `hero-editorial-mobile.webp` on viewports `<= 48rem` and `hero-editorial.webp` (`1344 × 756`) on desktop, with `fetchpriority="high"` reserved strictly for the primary hero LCP candidate.
  - Product cards (`800 × 800`, thumbnails `96 × 96`) and gallery items (`1200 × 900`) declare explicit intrinsic `width` and `height` attributes, loading top items eagerly (`sortOrder <= 4` / first 3 gallery photos) and below-the-fold imagery lazily (`loading="lazy"`, `decoding="async"`).
  - Every product and gallery image carries descriptive localized `alt` text (`${product.name} — ${categoryLabel} ${brandName}`), while decorative icons use `aria-hidden="true"`.
- **Zero-Framework Public Bundle & Edge Caching:**
  - Public routes ship zero React runtime, self-host `@fontsource/inter` (eliminating external font handshakes), split footer contact JS into `FooterContactForm.astro` so pages with `hideFooterForm={true}` never bundle `contact-form.ts`, and serve public HTML with `Cache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=300`.

---

## 7. Verified Audit Results & Post-Deployment Checks

- **Lighthouse Audit Verified:** **99** Performance, **100** Accessibility, **92** Best Practices, **100** SEO, and **3/3** Agentic Browsing (AI agent readiness), captured in [`images/lighthouse.webp`](images/lighthouse.webp).
- **Ongoing Search Console Verification:**
  - Validate live `@graph` JSON-LD outputs (`LocalBusiness`, `ItemList`/`Product`, `FAQPage`, `ImageGallery`) with Google Rich Results Test and Schema Markup Validator.
  - Submit `https://leafygreen.cz/sitemap.xml` to Google Search Console and Seznam Webmaster and monitor `/llms.txt` + `/llms-full.txt` indexing.
