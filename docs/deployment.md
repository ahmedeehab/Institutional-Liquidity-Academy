# Deploying the academy

The academy is a static site. `npm run build` writes everything to `out/`, and any static host can serve it. There is no server code, no database server and no API: every profile, note, card and trade lives in the visitor's browser (IndexedDB).

## What the build produces

| Path in `out/`                       | What it is                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `index.html`, `<route>/index.html`   | One prerendered page per route (trailing-slash URLs, so `/learn/` is `learn/index.html`) |
| `<route>/index.txt`, `__next.*.txt`  | React Server Component payloads used for client-side navigation                         |
| `_next/static/…`                     | Hashed JavaScript, CSS and fonts; safe to cache forever                                 |
| `sw.js`                              | The service worker with its precache manifest, written by `serwist build`               |
| `manifest.webmanifest`, `icons/`, `icon.svg`, `apple-icon.png`, `favicon.ico` | Install metadata and icons                            |
| `robots.txt`, `sitemap.xml`          | Crawler rules and the list of content pages (see [Site URL](#site-url-and-sitemap))    |
| `404.html`                           | The not-found page                                                                     |
| `offline/index.html`                 | Shown by the service worker when a page is neither online nor cached                    |

## Site URL and sitemap

Set `NEXT_PUBLIC_SITE_URL` to the public origin when you build for production:

```bash
NEXT_PUBLIC_SITE_URL=https://academy.example.com npm run build
```

The build then writes `sitemap.xml` with every content page (dashboard, Learn, the six library indexes and the
pre-trade checklist, the Learning Lab and its five labs, all 172 concepts and their tabs, comparisons, conditions,
glossary terms, tracks, modules and lessons, About and the disclaimer) and adds a `Sitemap:` line to `robots.txt`.
Without the variable the sitemap is empty and `robots.txt` names none, so a preview build never advertises the wrong
host. A trailing slash in the value is ignored.

## Host requirements

- **Serve from the domain root.** The service worker's scope is `/` and asset URLs are absolute. To host under a sub-path, set `basePath` in `next.config.ts`, then update the fallback URL and URL matchers in `src/sw/sw.ts` and `start_url` and `scope` in `src/app/manifest.ts`.
- **HTTPS.** Service workers only run in a secure context (`localhost` is exempt).
- **Directory index with trailing slashes.** `/learn/` must return `learn/index.html`; `/learn` should redirect to `/learn/`.
- **A real 404.** Unknown paths should return `404.html` with status 404, not the home page; this is not a single-page app.

## Headers

These are the headers `npm start` sends (from `serve.json`) and the end-to-end tests run against. Copy them to your host.

| Header                       | Value                                                                                                                                                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`    | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` |
| `X-Content-Type-Options`     | `nosniff`                                                                                                                                                                                                                                             |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                                                                                                                                                                                                                     |
| `Permissions-Policy`         | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()`                                                                                                                                                                     |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                                                                                                                                                                                                         |
| `X-Frame-Options`            | `DENY` (for browsers that ignore `frame-ancestors`)                                                                                                                                                                                                   |

Why the policy looks the way it does:

- **`script-src 'unsafe-inline'`** is required. Next.js writes each page's React Server Component payload into inline `<script>` tags, and the root layout has a small inline script that applies the saved theme before the first paint. A static export has no per-request nonce, and the inline payload differs on every page, so hashes are not practical.
- **No `'unsafe-eval'`.** Zod 4 normally probes for `new Function` to speed up parsing, which a strict policy reports as a violation. `src/schemas/zod.ts` switches that off (`jitless`), and ESLint makes every module import Zod through it. The first-run end-to-end test fails on any policy violation.
- **`style-src 'unsafe-inline'`** covers the inline styles that Radix, Motion and Sonner set at runtime.
- **`connect-src 'self'`** is enough today: the app only fetches its own files. A later feature that fetches market data from another origin must add that origin here.

### Caching

| Path               | `Cache-Control`                        |
| ------------------ | -------------------------------------- |
| `/_next/static/*`  | `public, max-age=31536000, immutable`  |
| Everything else    | `no-cache` (revalidate with the ETag)  |

`sw.js`, the HTML pages, the `.txt` payloads and the manifest must always revalidate; otherwise visitors keep an old version for as long as the cache lives. Offline use does not depend on HTTP caching, because the service worker keeps its own copies.

## Recipes

### Netlify and Cloudflare Pages

Both read a `_headers` file from the published folder. Save this as `public/_headers` so the build copies it into `out/`, and publish `out` with `npm run build` as the build command. Both hosts already serve HTML with a revalidating `Cache-Control`; do not add a second `Cache-Control` under `/*`, because both join repeated values with a comma.

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()
  Cross-Origin-Opener-Policy: same-origin
  X-Frame-Options: DENY

/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
```

### nginx

`add_header` in a `location` replaces the headers of the enclosing block, so the security headers live in a snippet that each location includes.

```nginx
# /etc/nginx/snippets/ila-headers.conf
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header X-Frame-Options "DENY" always;
```

```nginx
server {
  listen 443 ssl;
  http2 on;
  server_name academy.example.com;
  root /var/www/ila/out;
  index index.html;
  error_page 404 /404.html;

  location / {
    try_files $uri $uri/ =404;          # /learn redirects to /learn/, which serves learn/index.html
    include snippets/ila-headers.conf;
    add_header Cache-Control "no-cache" always;
  }

  location /_next/static/ {
    include snippets/ila-headers.conf;
    add_header Cache-Control "public, max-age=31536000, immutable" always;
  }
}
```

### Local preview

`npm start` runs [`serve`](https://github.com/vercel/serve) with `serve.json`: clean URLs, trailing slashes, the headers above and the cache rules. Playwright starts the same server for the end-to-end tests.

## Service worker updates

1. After a deploy, the browser fetches `sw.js` on the next navigation; the app also checks once an hour while it is open.
2. The new worker installs and precaches the new shell in the background, then waits. It never takes over a page by itself, so nobody loses a quiz or a simulator session mid-way.
3. The page shows "A new version of the academy is ready" with an **Update** button. Accepting it activates the new worker and reloads the page.
4. Other open tabs are told the academy was updated and offer a reload; they are not reloaded for the user.
5. Old precaches are deleted when the new worker activates.

On the very first visit the worker takes control of the open page without a prompt, because there is no older version to replace.

## Checking a deployment

- Response headers for `/`, `/learn/` and a file under `/_next/static/` match the tables above.
- `/learn` redirects to `/learn/`, and `/does-not-exist/` returns 404.
- In the browser's developer tools, the service worker for `/` is activated and the console shows no Content-Security-Policy reports.
- With the network turned off, `/learn/` still loads, and an unvisited concept page shows the offline page.
- `/sitemap.xml` lists URLs on your own origin (it is empty if the build ran without `NEXT_PUBLIC_SITE_URL`).
- Opening a concept link in a fresh browser goes through onboarding and then lands on that concept, not the dashboard.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: `npm ci`, `npm run check`, `npm run format:check`,
`npm run build`, `npm run perf:budget` (JavaScript per page against the budgets in `scripts/perf/budget.ts`) and the
end-to-end tests on Chromium; on failure it uploads the Playwright report. `.github/workflows/scenario-qa.yml` runs the
full example matrix (`npm run content:qa`, about 7 minutes) when `content/`, `src/engines/` or `scripts/content/`
change, and on demand.

## Data and privacy

Nothing leaves the visitor's device. Profiles, progress, flashcards, journal entries, simulator sessions, playbooks and artifacts are stored in IndexedDB under this origin. Clearing site data, or changing the domain, deletes them, so visitors should download a backup from **Settings → Data and storage**; the app reminds them when a backup is due. Moving the site to a new domain means visitors restore their backup there.
