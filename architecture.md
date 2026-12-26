# System Architecture & Technical Specification — Leafy Green (`leafygreen.cz`)

> **What this repository does:**  
> **Leafy Green** (`leafygreen.cz`) is the bilingual (`cs` / `en`) web platform and integrated Content Management System (CMS) for a Prague urban farm cultivating fresh microgreens, micro salads, and culinary herbs for restaurants, hotels, and catering kitchens. It runs as a single-deployable edge monolith on **Astro 7 SSR**, **KideCMS (`@kidecms/core`)**, and **Cloudflare Workers**, backed by **Cloudflare D1** (SQLite + Drizzle ORM), **Cloudflare R2** (media storage & private daily content backups), **Cloudflare KV** (translation cache), **Cloudflare Workers AI** (automatic CS → EN translation), and **Resend** (transactional emails).

---

## Table of Contents

1. [Core Stack & Target Scale](#1-core-stack--target-scale)
2. [Architectural Principles](#2-architectural-principles)
3. [System Diagrams](#3-system-diagrams)
   - [3.1 High-Level System Topology](#31-high-level-system-topology)
   - [3.2 Bilingual SSR & 3-Tier Edge Auto-Translation Flow](#32-bilingual-ssr--3-tier-edge-auto-translation-flow)
   - [3.3 Contact Inquiry, D1 Archiving & Dual-Email Flow](#33-contact-inquiry-d1-archiving--dual-email-flow)
   - [3.4 Security, CSP & Edge Caching Boundary](#34-security-csp--edge-caching-boundary)
4. [Production Repository File Map](#4-production-repository-file-map)
5. [CMS Content Model & Database Schema](#5-cms-content-model--database-schema)
   - [5.1 Entity-Relationship Diagram](#51-entity-relationship-diagram)
   - [5.2 Content Collections & Singletons](#52-content-collections--singletons)
6. [Bilingual Routing & Edge Workers AI Translation Engine](#6-bilingual-routing--edge-workers-ai-translation-engine)
7. [Automated Backup, Export & Selective Restore Engine](#7-automated-backup-export--selective-restore-engine)
8. [Design System, Typography & Zero-Inline CSS Architecture](#8-design-system-typography--zero-inline-css-architecture)
9. [Security, Rate Limiting & Access Control](#9-security-rate-limiting--access-control)
10. [Technical SEO, GEO (`llms.txt`) & Performance Audits](#10-technical-seo-geo-llmstxt--performance-audits)
11. [Automated Verification Suite & CLI Workflows](#11-automated-verification-suite--cli-workflows)
12. [Showcase Components & Sanitized Patterns](#12-showcase-components--sanitized-patterns)

---

## 1. Core Stack & Target Scale

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | [Astro 7](https://astro.build/) (`^7.5.3`, `output: "server"`) | Server-side rendered (SSR) bilingual routes, SEO/GEO endpoints, and API handlers |
| **Edge Runtime** | [Cloudflare Workers](https://workers.cloudflare.com/) (`@astrojs/cloudflare`, `nodejs_compat`) | Global edge execution for public SSR pages, CMS admin, API routes, and scheduled tasks |
| **Embedded CMS** | KideCMS (`@kidecms/core ^0.47.0`) | Schema-first headless/monolithic CMS embedded at `/admin` and `/api/cms/*` |
| **Admin Islands** | [React 19](https://react.dev/) (`^19.3.1`) | Strictly scoped to `/admin/*` backoffice views (custom backups console, editors) |
| **Database** | [Cloudflare D1](https://developers.cloudflare.com/d1/) + [Drizzle ORM](https://orm.drizzle.team/) (`^0.45.4`) | Edge SQLite persistence for 10 CMS collections, sessions, rate limits, and FTS5 search |
| **Object Storage** | [Cloudflare R2](https://developers.cloudflare.com/r2/) (`leafygreen-assets`) | Uploaded farm/product imagery and private daily JSON content snapshots (`backups/`) |
| **Edge AI & Cache** | Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) + Cloudflare KV (`SESSION`) | On-demand CS → EN translation with 30-day SHA-256 keyed KV caching |
| **Styling** | Modular Native CSS3 + [Tailwind CSS v4](https://tailwindcss.com/) (Admin) | Strict external stylesheets (`inlineStylesheets: "never"`) + self-hosted `@fontsource/inter` |
| **Validation & Mail** | [Zod v4](https://zod.dev/) (`^4.6.7`) + [Resend](https://resend.com/) (`^6.51.0`) | Shared CS/EN contact schema validation and dual HTML/plain-text transactional emails |
| **Testing & Tooling** | [Vitest](https://vitest.dev/) (`^4.1.12`), TypeScript 5.9, ESLint 10, Prettier, `pnpm` | 26 automated unit tests across 4 suites, `astro check`, and Wrangler local emulation |

**Expected Load Profile:**
- **Public Traffic:** Hundreds of daily B2B chefs, restaurateurs, hotel buyers, and catering managers browsing product catalogs and submitting inquiries, with resilience against social traffic spikes and automated spam bots.
- **Admin Traffic:** 1–3 farm operators managing products, gallery photos, FAQs, SEO fields, inquiries, and R2 backups through `/admin`.

---

## 2. Architectural Principles

1. **Single-Deployable Edge Monolith:**  
   Public SSR routes, SEO/GEO endpoints, the KideCMS `/admin` UI, and scheduled backup jobs deploy inside a single Cloudflare Worker. Public pages invoke the generated Local API (`cms.<collection>.find()`) directly in-process with zero internal HTTP hop overhead.
2. **Strict Zero-Inline CSS & JS CSP Posture:**  
   No `style=""` attributes, `<style>` tags, inline event handlers, or `<script is:inline>` blocks exist on public routes. `astro.config.mjs` sets `build.inlineStylesheets: "never"` and `vite.build.assetsInlineLimit: 0`, guaranteeing all production assets emit as external `/_astro/*.css` and `/_astro/*.js` bundles compliant with `script-src 'self'; style-src 'self'`.
3. **Edit-Once Czech CMS + Automatic Edge English Parity:**  
   Farm staff author content once in Czech inside `/admin`. All 12 bilingual public routes delegate to 6 shared locale-aware view components (`src/components/pages/*.astro`) backed by `src/lib/content.ts` and `translateCsToEn()`, eliminating Czech/English template drift.
4. **Native Web Platform Progressive Enhancement:**  
   Product specification drawers and FAQ accordions use semantic `<details>`/`<summary>`, mobile navigation and the gallery lightbox use native `<dialog>` elements, and form validation leverages native `:user-invalid` with lightweight external vanilla TypeScript modules (`src/scripts/*.ts`).
5. **Graceful Degradation & Isolated Error Boundaries:**  
   Every content loader logs database errors explicitly and falls back to strongly typed CS/EN defaults (`src/lib/defaults.ts`) on database failure without resurrecting demo arrays when a collection is intentionally empty. The `500.astro` boundary never queries D1 so server failures always render cleanly.
6. **Defense-in-Depth Lead Pipeline & Automated Disaster Recovery:**  
   `POST /api/contact` enforces strict same-origin checks, D1-backed IP rate limiting, payload byte caps, honeypot checks, Zod validation, D1 lead archiving, and Resend retry logic. Separately, a scheduled daily task archives versioned JSON snapshots to private Cloudflare R2 storage with 30-day retention.

---

## 3. System Diagrams

### 3.1 High-Level System Topology

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        Visitor["B2B Visitor (CS / EN Browser)"]
        Crawler["Search & AI Crawlers (Google, Seznam, LLMs)"]
        Editor["Farm Editor / Admin (/admin)"]
        Cron["Cloudflare Cron Trigger (* * * * *)"]
    end

    subgraph Worker["Cloudflare Worker — Astro 7 SSR + KideCMS"]
        MW["Security & Cache Middleware\n(src/middleware.ts)"]
        PublicPages["6 Shared Bilingual Page Views\n(/, /produkty, /o-nas, /galerie, /kontakt, /en/*)"]
        GeoRoutes["SEO & GEO Endpoints\n(/sitemap.xml, /robots.txt, /llms.txt, /llms-full.txt)"]
        ContactAPI["Hardened Contact API\n(POST /api/contact)"]
        AdminUI["KideCMS Admin + Backups View\n(/admin/*, /api/cms/*, /api/admin/*)"]
        ContentRepo["Content Repository & Translator\n(src/lib/content.ts + auto-translate.ts)"]
        BackupEngine["Snapshot Backup & Restore Engine\n(src/lib/cms-backup.ts)"]
        KideAPI["KideCMS Generated Local API\n(src/cms/.generated/api.ts)"]
    end

    subgraph Cloudflare["Cloudflare Edge Infrastructure & External APIs"]
        D1[("Cloudflare D1 (CMS_DB)\n10 Collections + Sessions + Rate Limits")]
        R2[("Cloudflare R2 (CMS_ASSETS)\nMedia Uploads + Private backups/")]
        KV[("Cloudflare KV (SESSION)\n30-Day Translation Cache")]
        AI["Cloudflare Workers AI\n(@cf/meta/m2m100-1.2b)"]
        Resend["Resend Transactional Email API"]
    end

    Visitor --> MW
    Crawler --> MW
    Editor --> MW
    Cron -->|"Scheduled Publishing & Daily Backup"| KideAPI

    MW --> PublicPages
    MW --> GeoRoutes
    MW --> ContactAPI
    MW --> AdminUI

    PublicPages --> ContentRepo
    GeoRoutes --> ContentRepo
    ContentRepo --> KideAPI
    ContentRepo --> KV
    ContentRepo --> AI

    ContactAPI --> KideAPI
    ContactAPI --> Resend

    AdminUI --> KideAPI
    AdminUI --> BackupEngine
    BackupEngine --> KideAPI
    BackupEngine --> R2

    KideAPI --> D1
    KideAPI --> R2
    KideAPI --> Resend
```

---

### 3.2 Bilingual SSR & 3-Tier Edge Auto-Translation Flow

```mermaid
sequenceDiagram
    autonumber
    actor Browser as Visitor (GET /en/products)
    participant MW as src/middleware.ts
    participant View as ProductsPageView.astro
    participant Repo as src/lib/content.ts
    participant D1 as Cloudflare D1 (KideCMS)
    participant Tr as src/lib/auto-translate.ts
    participant KV as Cloudflare KV (SESSION)
    participant AI as Workers AI (m2m100-1.2b)

    Browser->>MW: GET /en/products
    MW->>View: Route to shared view (locale="en")
    View->>Repo: Promise.all([getSiteSettings, getSeoSettings, getProducts])
    Repo->>D1: cms.products.find({ status: "published" })
    D1-->>Repo: Czech product records
    Repo->>Tr: translateCsToEn(csText, csDefault, enDefault)

    alt Matches curated CS default
        Tr-->>Repo: Curated native EN string (0ms, 0 AI calls)
    else In-memory Map hit (up to 400 keys)
        Tr-->>Repo: Cached EN string (<1ms)
    else Cloudflare KV hit (tr:cs-en:v1:<sha256>)
        Tr->>KV: kv.get(cacheKey)
        KV-->>Tr: Cached EN string (<5ms)
        Tr-->>Repo: Populate memCache + return EN
    else Cache miss — live edge translation
        Tr->>AI: ai.run("@cf/meta/m2m100-1.2b", { source_lang: "czech", target_lang: "english" })
        AI-->>Tr: Translated English string
        Tr->>KV: kv.put(cacheKey, translated, { expirationTtl: 30d })
        Tr-->>Repo: Return translated EN
    end

    View-->>MW: Rendered HTML + external /_astro/*.css & *.js
    MW-->>Browser: 200 OK (Strict CSP + s-maxage=60, stale-while-revalidate=300)
```

---

### 3.3 Contact Inquiry, D1 Archiving & Dual-Email Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Restaurant Buyer
    participant JS as contact-form.ts
    participant API as POST /api/contact
    participant D1 as Cloudflare D1
    participant Resend as Resend API

    Client->>JS: Submit form (or arrives via ?produkt=...)
    JS->>JS: Native checkValidity() + :user-invalid + ARIA live region
    JS->>API: POST /api/contact (JSON, same-origin)
    API->>API: Strict Origin/Referer verification (403 on mismatch)
    API->>D1: hitRateLimit("contact", ip, 5 req / 10 min)
    alt Rate Limit Exceeded
        API-->>JS: 429 Too Many Requests + Retry-After header
    else Body > 32 KB
        API-->>JS: 413 Payload Too Large
    else Honeypot ("website") Filled
        API-->>JS: 200 OK (Silent drop, no DB write or email)
    else Zod v4 Schema Invalid
        API-->>JS: 400 Bad Request { fieldErrors }
    else Valid Lead
        API->>D1: cms.inquiries.create({ deliveryStatus: "pending" | "dev-preview" })
        alt RESEND_API_KEY configured
            API->>Resend: Send Czech owner notification (retry once on 5xx/429)
            Resend-->>API: Accepted
            API->>D1: Update deliveryStatus = "sent"
            API->>Resend: Send Czech client confirmation ("brzy se vám ozveme", best-effort)
            API-->>JS: 200 OK { mode: "resend" }
        else Local Development (no API key)
            API->>API: Log structured JSON preview to stdout
            API-->>JS: 200 OK { mode: "dev-preview" }
        end
        JS-->>Client: Display status banner & reset form state
    end
```

---

### 3.4 Security, CSP & Edge Caching Boundary

```mermaid
flowchart TD
    Req["Incoming HTTPS Request"] --> MW["src/middleware.ts\n(+ HSTS Preload, nosniff, Referrer-Policy, Permissions-Policy)"]
    MW --> Class{"Route Classification"}

    Class -- "Public HTML (/ , /produkty, /o-nas, /galerie, /kontakt, /en/*)" --> Pub["X-Frame-Options: DENY\nCSP: script-src 'self'; style-src 'self'\nCache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=300"]
    Class -- "Draft Preview (?preview)" --> Prev["Strict Public CSP\nCache-Control: no-store\nmeta robots: noindex, nofollow"]
    Class -- "Admin UI (/admin/*)" --> Adm["X-Frame-Options: SAMEORIGIN\nAdmin CSP (React 19 SPA)\nKideCMS Session + RBAC\nCache-Control: no-store"]
    Class -- "API Routes (/api/contact, /api/cms/*, /api/admin/*)" --> Api["Origin/Referer + Auth / Rate Limit Guards\nCache-Control: no-store"]
```

---

## 4. Production Repository File Map

```text
leafygreen/
├── astro.config.mjs                     # Astro 7 SSR, Cloudflare adapter, KideCMS, zero inline assets
├── wrangler.toml                        # Worker bindings: D1 (CMS_DB), R2 (CMS_ASSETS), KV (SESSION), AI, Cron
├── drizzle.config.ts                    # Drizzle Kit SQL migration configuration
├── MODEL.md                             # Auto-generated KideCMS content model documentation
├── package.json                         # pnpm 10 scripts and runtime/dev dependencies
│
├── public/
│   ├── favicon.ico / favicon.svg        # Brand icons
│   └── images/                          # Compressed WebP hero, farm, logo, and product photography
│       ├── hero-editorial.webp          # Desktop hero LCP candidate
│       ├── hero-editorial-mobile.webp   # Portrait mobile hero art-direction source
│       ├── about-farm.webp              # Farm interior editorial photo
│       └── products/*.webp              # Curated product varieties photography
│
└── src/
    ├── middleware.ts                    # Global HSTS, strict CSP, X-Frame-Options, and edge Cache-Control
    ├── env.d.ts                         # Ambient Cloudflare bindings (D1, R2, KV, AI, Images)
    │
    ├── cms/                             # Embedded KideCMS Configuration & Backoffice Extensions
    │   ├── cms.config.ts                # 10 collections, Europe/Prague TZ, 50 MB upload cap, dailyBackup schedule
    │   ├── runtime.ts                   # KideCMS runtime bootstrap, hitRateLimit, reindexAll
    │   ├── adapters/                    # Cloudflare D1, R2, and Resend adapters
    │   ├── collections/                 # site-settings, seo, home-page, about-page, legal-page,
    │   │                                # products, gallery-photos, faqs, inquiries, users
    │   ├── views/
    │   │   ├── backups.server.ts        # Admin-only server loader & manual R2 backup/restore actions
    │   │   └── backups.tsx              # React 19 selective export, JSON import, and R2 snapshot table UI
    │   ├── migrations/                  # Drizzle SQL migrations applied to D1
    │   └── .generated/                  # Auto-generated schema.ts, types.ts, validators.ts, api.ts
    │
    ├── lib/                             # Core Domain, Localization, Translation & Backup Logic
    │   ├── i18n.ts                      # ROUTE_MAP (6 CS/EN pairs), UI_COPY, category metadata, path helpers
    │   ├── content.ts                   # Typed CMS repository, address parser, title suffix, gallery aggregator
    │   ├── defaults.ts                  # Complete CS/EN typed fallback datasets
    │   ├── auto-translate.ts            # 3-tier CS → EN translation (defaults → memory → KV → Workers AI)
    │   ├── contact-schema.ts            # Shared localized Zod v4 contact payload schema
    │   ├── email-templates.ts           # HTML-escaped Czech owner alert & client confirmation templates
    │   ├── cms-backup.ts                # Snapshot export/restore, Zod validation, R2 pruning (max 30)
    │   ├── cms-backup-shared.ts         # Shared collection metadata & DST-safe timestamp formatter
    │   ├── env.ts                       # Cloudflare Worker / Node runtime env resolver
    │   └── __tests__/                   # Vitest suites: auto-translate, cms-backup, i18n
    │
    ├── styles/                          # Strict External Modular CSS (Zero Inline Styles)
    │   ├── main.css                     # @fontsource/inter imports + modular stylesheet manifest
    │   ├── tokens.css                   # Organic Olive Moss palette, fluid clamp() type scale, motion tokens
    │   ├── reset.css / layout.css       # Base reset, container, bands, and grid primitives
    │   ├── admin.css                    # KideCMS admin styling overrides
    │   └── components/*.css             # Dedicated per-feature stylesheets (header, footer, hero, products, etc.)
    │
    ├── scripts/                         # Strict External Vanilla TypeScript ES Modules
    │   ├── nav-menu.ts                  # Native <dialog> navigation drawer & submenu controller
    │   ├── products-filter.ts           # Category filter tabs, URL hash sync, smooth <details> & thumbnail switcher
    │   ├── gallery-lightbox.ts          # Gallery category filters & native <dialog> keyboard lightbox
    │   └── contact-form.ts              # :user-invalid + ARIA live region, ?produkt= prefill, async JSON submit
    │
    ├── layouts/
    │   └── BaseLayout.astro             # Master shell: SeoHead, global JSON-LD @graph, Skip Link, Header, Footer
    │
    ├── components/
    │   ├── seo/                         # SeoHead.astro, JsonLd.astro
    │   ├── common/                      # SiteHeader, SiteFooter, FooterContactForm, ButtonLink
    │   ├── home/                        # HeroSection, CategoryShowcase, AboutTeaser, SocialLinksSection
    │   ├── products/                    # CategoryFilterBar, ProductCard
    │   ├── about/                       # StoryColumns, FaqAccordion, AboutClosingSection
    │   ├── gallery/                     # PhotoGallery
    │   ├── contact/                     # ContactForm, ContactInfo
    │   └── pages/                       # 6 shared locale-aware views (Home, Products, About, Gallery, Contact, Privacy)
    │
    └── pages/                           # Thin Bilingual Astro Routes & Server Endpoints
        ├── index.astro                  # CS Home (/)
        ├── produkty.astro               # CS Products (/produkty)
        ├── o-nas.astro                  # CS About & FAQ (/o-nas)
        ├── galerie.astro                # CS Gallery (/galerie)
        ├── kontakt.astro                # CS Contact (/kontakt)
        ├── ochrana-osobnich-udaju.astro # CS Privacy Policy (/ochrana-osobnich-udaju)
        ├── en/*.astro                   # 6 thin 4-line EN wrappers (/en, /en/products, /en/about, ...)
        ├── 404.astro / 500.astro        # Locale-aware error pages (noindex; D1-free 500 boundary)
        ├── sitemap.xml.ts               # Bilingual XML sitemap with hreflang + x-default alternates
        ├── robots.txt.ts                # Crawler policy referencing sitemap.xml & llms.txt
        ├── llms.txt.ts                  # Concise AI/GEO overview generated live from KideCMS
        ├── llms-full.txt.ts             # Complete AI/GEO catalog, farm story, FAQs & EN overview
        └── api/
            ├── contact.ts               # Hardened POST /api/contact handler
            ├── admin/                   # Admin-gated JSON export & import endpoints
            └── __tests__/contact.test.ts# 13 Vitest security & validation tests
```

---

## 5. CMS Content Model & Database Schema

### 5.1 Entity-Relationship Diagram

```mermaid
erDiagram
    cms_users ||--o{ cms_sessions : "authenticates"
    cms_assets }o--o{ cms_products : "overrides up to 3 photos"
    cms_assets }o--o{ cms_galleryPhotos : "stores standalone photos"
    cms_assets }o--o{ cms_homePage : "overrides hero/category imagery"
    cms_assets }o--o{ cms_aboutPage : "overrides farm photo"
    cms_assets }o--o{ cms_seo : "overrides default OG card"

    cms_products {
        text _id PK
        text name
        text slug UK
        text category "mikrobylinky | mikrosalaty | bylinky"
        text short_description
        text full_description
        text flavor_profile
        text culinary_uses
        text image "R2 asset path"
        text image2 "R2 asset path"
        text image3 "R2 asset path"
        real sort_order
        text _status "draft | published"
    }

    cms_galleryPhotos {
        text _id PK
        text title
        text alt
        text image "R2 asset path"
        text category "farma | mikrobylinky | mikrosalaty | bylinky"
        integer featured
        real sort_order
        text _status "draft | published"
    }

    cms_faqs {
        text _id PK
        text question
        text answer
        real sort_order
        text _status "draft | published"
    }

    cms_inquiries {
        text _id PK
        text first_name
        text last_name
        text email
        text phone
        text product_interest
        integer newsletter_opt_in
        text locale "cs | en"
        text delivery_status "pending | sent | dev-preview | failed"
        text _created_at
    }

    cms_seo {
        text _id PK
        text site_title
        text site_description
        text site_keywords
        text home_title
        text products_title
        text about_title
        text gallery_title
        text contact_title
        text title_suffix
        text og_image
    }

    cms_siteSettings {
        text _id PK
        text brand_name
        text legal_name
        text phone
        text email
        text address
        text instagram_url
        text facebook_url
        text youtube_url
        text og_image
    }
```

### 5.2 Content Collections & Singletons

| Collection | Type | Lifecycle & Features | Role |
| :--- | :--- | :--- | :--- |
| `siteSettings` | Singleton | Versioned | Brand identity, legal entity, phone/email/address, social links, footer copy, page intros, category labels & descriptions |
| `seo` | Singleton | Versioned | Global and per-page (`home`, `products`, `about`, `gallery`, `contact`) meta titles, descriptions, keywords, title suffix, default OG image |
| `homePage` | Singleton | Versioned | Hero headlines/lead/CTA/image, category showcase summaries/images, about teaser copy & CTA |
| `aboutPage` | Singleton | Versioned | Farm story, CEA growing overview, farm photo, repeatable ecological `pillars` JSON array, FAQ heading, closing section |
| `legalPage` | Singleton | Versioned | Editable GDPR privacy policy title, metadata line, and repeatable `sections` (`heading`, `body` with paragraph/bullet parsing) |
| `products` | Multi-Doc | Drafts, Versioned, FTS5 Searchable | B2B catalog across `mikrobylinky`, `mikrosalaty`, and `bylinky` with flavor profile, culinary uses, sort order, and up to 3 photos |
| `galleryPhotos` | Multi-Doc | Drafts, Versioned | Standalone farm/harvest photos automatically merged and URL-deduplicated with published product photos in `getGalleryPhotos()` |
| `faqs` | Multi-Doc | Drafts, Versioned | Sortable Q&A items rendered in `<details>` accordions on `/o-nas` (`/en/about`) and exported to `FAQPage` JSON-LD & `/llms-full.txt` |
| `inquiries` | Multi-Doc | Read-Only (`create`/`update`: false; `delete`: admin) | Audit log of captured contact leads, optional product interest, GDPR newsletter opt-in, locale, and email `deliveryStatus` |
| `users` | Multi-Doc | RBAC (`admin` \| `editor`) | KideCMS administrator and editor accounts (excluded from content backup exports) |

---

## 6. Bilingual Routing & Edge Workers AI Translation Engine

### 6.1 Canonical Bilingual Route Map (`src/lib/i18n.ts`)

Every public route exists in Czech at the domain root and in English under `/en/*`. All 12 `.astro` route files are thin 4-line wrappers delegating to 6 shared components in `src/components/pages/`:

| Page Key | Canonical Czech (`cs`) | Canonical English (`en`) | Shared View Component |
| :--- | :--- | :--- | :--- |
| `home` | `/` | `/en` | `HomePageView.astro` |
| `products` | `/produkty` | `/en/products` | `ProductsPageView.astro` |
| `about` | `/o-nas` | `/en/about` | `AboutPageView.astro` |
| `gallery` | `/galerie` | `/en/gallery` | `GalleryPageView.astro` |
| `contact` | `/kontakt` | `/en/contact` | `ContactPageView.astro` |
| `privacy` | `/ochrana-osobnich-udaju` | `/en/privacy-policy` | `PrivacyPageView.astro` |

### 6.2 Zero-Overhead 3-Tier Edge Translation (`src/lib/auto-translate.ts`)

Instead of forcing small farm teams to manually duplicate every product edit across two languages, `translateCsToEn()` resolves Czech CMS strings into English automatically:

1. **Tier 0 — Curated Native Short-Circuit:** If the Czech field matches the curated baseline default (`csDefault`), the hand-crafted native English string (`enDefault`) is returned synchronously with zero AI or KV calls.
2. **Tier 1 — Worker Isolate Memory Cache:** A bounded `Map<string, string>` (`MAX_MEM_CACHE = 400`, FIFO eviction) keyed by `tr:cs-en:v1:<sha256(text)>` serves warm repeat reads in sub-millisecond time.
3. **Tier 2 — Cloudflare KV Edge Cache:** On memory miss, checks the `SESSION` KV namespace with a **30-day TTL** (`2,592,000s`), keeping global cold starts fast and preventing redundant inference.
4. **Tier 3 — Cloudflare Workers AI:** On cache miss, invokes `@cf/meta/m2m100-1.2b` (`source_lang: "czech"`, `target_lang: "english"`), persists the result to both memory and KV, and falls back gracefully to the Czech source string if the AI binding is unavailable (e.g., local offline dev).

---

## 7. Automated Backup, Export & Selective Restore Engine

Built directly into KideCMS via `src/lib/cms-backup.ts` and the custom admin view `src/cms/views/backups.{server.ts,tsx}` (restricted to `roles = ["admin"]`):

- **Scheduled Daily R2 Snapshots:** Registered in `src/cms/cms.config.ts` (`everyMinutes: 1440`), `saveBackupToR2("scheduled")` exports all 9 content collections as versioned JSON (`version: 1`) into a private `backups/` prefix inside `leafygreen-assets` (isolated from public `/uploads`).
- **Automated Retention Pruning:** Retains the latest `30` snapshots (`MAX_STORED_BACKUPS = 30`), automatically pruning older objects from R2 after each write.
- **Security & Path Traversal Protection:**
  - Admin user accounts (`users`) are explicitly omitted from exports and never overwritten during imports.
  - R2 backup filenames are validated against a strict allowlist regex (`/^backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-(manual|scheduled)\.json$/`), blocking directory traversal (`../`) or arbitrary object reads.
  - Uploaded JSON files are parsed against `backupSnapshotSchema` (Zod v4) before any database mutation.
- **Selective Export & Merge/Replace Restore:** Administrators can choose individual collections to download or restore, switch between non-destructive **Merge** (upsert by `_id`) and explicitly confirmed **Replace** (per-collection wipe + import), and trigger an automatic `reindexAll()` pass afterward to keep SQLite FTS5 synchronized.

---

## 8. Design System, Typography & Zero-Inline CSS Architecture

Leafy Green implements an **Organic Olive Moss × Minimalist Agritech Editorial** design language (`src/styles/tokens.css`):

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--color-bg-primary` | `#ffffff` | Primary editorial page canvas |
| `--color-bg-surface` | `#f4f5ef` | Soft botanical neutral card & section surfaces |
| `--color-bg-olive` / `--color-brand-moss` | `#455628` | Brand accent moss green for highlights and interactive states |
| `--color-bg-footer` / `--color-bg-olive-deep` | `#263218` | Deep forest footer canvas and browser `theme-color` |
| `--color-ink-primary` | `#1a2114` | High-contrast organic charcoal body and display typography |
| `--color-border-hairline` | `#e2e5db` | Subtle editorial 1px dividers |
| `--font-sans` / `--font-display` | `"Inter", system-ui, sans-serif` | Self-hosted `@fontsource/inter` (weights 300–600, full Latin-ext Czech diacritics) |
| `--text-hero` | `clamp(2.85rem, 2rem + 3.4vw, 5rem)` | Fluid responsive hero scale |

### Zero-Inline Enforcement & Native Interactivity

- **Build Invariant:** `build.inlineStylesheets: "never"` + `vite.build.assetsInlineLimit: 0` guarantee zero inline style or script emissions in production builds.
- **Pure-CSS Fallback Drawer Transitions:** The navigation drawer uses native `<dialog>` paired with pure CSS `@supports not (animation-timeline: scroll())` and `@starting-style` transitions—eliminating JavaScript scroll listeners and inline CSS property mutations.
- **Accessible Product & Gallery Interactions:** `products-filter.ts` coordinates URL hash/query filtering (`#mikrobylinky`, `?kategorie=`), respects `prefers-reduced-motion`, and switches up to 3 product photos per card; `gallery-lightbox.ts` drives a native `<dialog>` lightbox with `ArrowLeft`/`ArrowRight` and backdrop-click dismissal.

---

## 9. Security, Rate Limiting & Access Control

| Control | Implementation |
| :--- | :--- |
| **Content-Security-Policy** | Production public routes enforce `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`. |
| **Transport & Framing Headers** | Global `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (`SAMEORIGIN` on `/admin`), `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`. |
| **Origin Enforcement** | `POST /api/contact` requires a valid matching `Origin` or `Referer` header (`403` when absent or cross-origin, with no JSON header bypass). |
| **Edge Rate Limiting** | D1-backed per-IP fixed-window limiter (`5` requests / `10` minutes per `CF-Connecting-IP` / `X-Forwarded-For`), returning `429 Too Many Requests` with `Retry-After`. |
| **Payload Bounds & Spam Defense** | Enforces a `32 KB` body byte cap across JSON, form-urlencoded, and multipart requests (`413`), silently drops non-empty honeypot submissions (`website`), and validates all fields with Zod v4. |
| **XSS & Email Escaping** | All lead inputs pass through `escapeHtml()` before interpolation into HTML email templates (`src/lib/email-templates.ts`), and JSON-LD escapes `<` as `\u003c`. |
| **RBAC & GDPR Inquiry Archive** | `inquiries` collection disables manual `create`/`update` for all CMS roles and restricts `delete` to `admin` for GDPR erasure compliance. |

---

## 10. Technical SEO, GEO (`llms.txt`) & Performance Audits

### 10.1 Technical SEO & Generative Engine Optimization

Search engine and AI answer-engine discoverability are built directly into the routing and layout layer:
- **Linked Schema.org `@graph`:** Global `Organization`, `LocalBusiness` (address parsed dynamically from CMS settings), and `WebSite`, extended per page with `WebPage`, `CollectionPage` + `ItemList`/`Product`, `AboutPage` + `FAQPage`, `ImageGallery` + `ImageObject`, and `ContactPage`.
- **Live GEO Endpoints:** `/llms.txt` and `/llms-full.txt` expose real-time CMS content in clean Markdown for AI crawlers and agents.
- **Bilingual Indexing & Caching:** Reciprocal `hreflang` (`cs`, `en`, `x-default`), dynamic `/sitemap.xml` without fake daily `<lastmod>` dates, `?preview` auto-`noindex`, and edge HTML caching (`public, max-age=0, s-maxage=60, stale-while-revalidate=300`).

For the full SEO & GEO strategy, see **[`seo.md`](seo.md)**.

### 10.2 Lighthouse & Agentic Browsing Audit Results

<p align="center">
  <img src="images/lighthouse.webp" alt="Leafy Green — Lighthouse Audit Results" width="100%">
</p>

| Audit Category | Score | Key Architectural Drivers |
| :--- | :---: | :--- |
| **Performance** | **99** | Astro 7 SSR on Cloudflare Workers (`s-maxage=60, stale-while-revalidate=300`), zero public React runtime, self-hosted `@fontsource/inter`, art-directed WebP hero with `fetchpriority="high"` |
| **Accessibility** | **100** | Single `<main>` landmark + skip link, semantic `<details>`/`<dialog>` controls, high-contrast Organic Olive Moss palette, descriptive localized `alt` text, `:user-invalid` + ARIA live region validation |
| **Best Practices** | **92** | Strict production CSP (`script-src 'self'; style-src 'self'`), HSTS preload, `nosniff`, `X-Frame-Options: DENY`, external `/_astro/*` asset bundles |
| **SEO** | **100** | Linked `Schema.org` `@graph`, reciprocal CS/EN `hreflang` + `x-default`, `/admin/seo` overrides, clean `/robots.txt` and `/sitemap.xml`, `noindex` on previews and error routes |
| **Agentic Browsing** | **3 / 3** | Live CMS-backed `/llms.txt` & `/llms-full.txt` linked via `<link rel="alternate" type="text/plain">` and `/robots.txt`, machine-readable structured entities |

---

## 11. Automated Verification Suite & CLI Workflows

### Key Commands (`package.json`)

```bash
# Local development with Cloudflare D1/R2 emulation
pnpm dev

# Regenerate KideCMS Drizzle schema, types, validators, and MODEL.md
pnpm cms:generate && pnpm cms:describe

# Generate Drizzle SQL migrations for Cloudflare D1
pnpm db:generate

# Typecheck Astro + TypeScript and lint with ESLint
pnpm check

# Run all 26 Vitest automated unit tests
pnpm test

# Build and deploy Cloudflare Worker bundle
pnpm deploy
```

### Automated Test Coverage (`pnpm test` — 26 tests across 4 files)

1. **`src/pages/api/__tests__/contact.test.ts` (13 tests):** Localized CS/EN Zod schema coercion & validation, strict `isSameOriginRequest` checks, `403` missing-origin rejection, `429` rate limit with `Retry-After`, silent honeypot drop, `400` validation & whitespace rejection, `413` oversized payload rejection (`> 32 KB`), D1 persistence in `dev-preview` mode, and dual Resend dispatch (Czech owner alert + Czech client auto-reply + D1 `deliveryStatus: "sent"` update).
2. **`src/lib/__tests__/i18n.test.ts` (5 tests):** Trailing-slash normalization, full bidirectional CS ⇄ EN `ROUTE_MAP` parity across all 6 page keys, unknown-path fallback, and `parseAddressForJsonLd()` parsing for Czech street/postal-code/locality strings.
3. **`src/lib/__tests__/auto-translate.test.ts` (4 tests):** Instant zero-AI curated English match, Workers AI translation + KV write + in-memory cache hit, direct KV cache hit bypassing Workers AI, and graceful Czech fallback when Cloudflare bindings are absent.
4. **`src/lib/__tests__/cms-backup.test.ts` (4 tests):** Strict backup filename regex blocking path traversal, Zod v4 snapshot schema validation (v1 valid vs. invalid version/shapes), and timezone/DST-safe timestamp formatting across extreme offsets (`Pacific/Kiritimati`, `Pacific/Niue`, `Asia/Kathmandu`, `Europe/Prague` DST boundary, and invalid timezones).

---

## 12. Showcase Components & Sanitized Patterns

To illustrate authentic production patterns without disclosing proprietary client copy or photography, this repository includes:

1. **[`components/SanitizedProductPanel.astro`](components/SanitizedProductPanel.astro)** — Expandable native `<details>`/`<summary>` product card with multi-photo thumbnail switching, intrinsic image dimensions, and deep-linked product inquiry links.
2. **[`components/SanitizedGalleryLightbox.astro`](components/SanitizedGalleryLightbox.astro)** — Category-filterable photo grid with a zero-dependency native `<dialog>` lightbox and keyboard navigation.
3. **[`examples/sanitized-edge-patterns.ts`](examples/sanitized-edge-patterns.ts)** — 3-tier Cloudflare Workers AI + KV edge translation pipeline, strict same-origin guard, byte-bounded request parser, and transient Resend retry helper.
