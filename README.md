# PixelCover

An offline, in-memory screenshot redaction tool for preparing screenshots before posting GitHub issues and support requests.

PixelCover runs entirely in your browser with zero uploads, zero cloud OCR, zero analytics, zero remote fonts, and zero background saving.

## Live Demo & Offline Downloads

- **Live Public Demo (GitHub Pages):** https://drfrostys.github.io/pixelcover/
- **Standalone Offline HTML:** https://github.com/Drfrostys/pixelcover/releases/latest/download/pixelcover-offline.html
- **SHA-256 Checksum:** https://github.com/Drfrostys/pixelcover/releases/latest/download/SHA256SUMS.txt
- **All GitHub Releases:** https://github.com/Drfrostys/pixelcover/releases

To verify the standalone offline download locally before opening it via `file://`:

```bash
sha256sum -c SHA256SUMS.txt
```

## Interactive Before & After (Synthetic Example)

The built-in 30-second demo loads an invented diagnostic screenshot containing a fictional email (`maya.lin@example.invalid`), a sample device code (`DEV-8492-K7Q1-DEMO`), and a fake local path (`/Users/demo/workspace/acme-cli/.env.local`). Inside the app, click **Before / After** to scrub an interactive split slider between the original image and the flattened redacted PNG (or click **Apply 3 sample covers to editor** to customize and export immediately):

| Before Redaction (Synthetic Demo) | After Export (Flattened PNG) |
| --- | --- |
| ![Synthetic screenshot before redaction](docs/example-before.png) | ![Flattened PNG after opaque black and white redaction](docs/example-after.png) |

## Features

- **In-memory local input**: Open a PNG, JPEG, or WebP via file picker, drag-and-drop, or a deliberate paste (`Ctrl/Cmd+V`). Clipboard contents are never inspected on startup.
- **Input safety checks**: Validates file size (max 25 MiB), magic bytes, and pixel dimensions (max 8192 px per side, 36 MP total) before decoding, rejecting unreadable or unsupported files with a clear alert.
- **Opaque pixel baking only**: Covers use pure opaque black (`#000000`) or white (`#FFFFFF`) written directly into RGBA pixels at original image dimensions — never reversible blur or pixelation.
- **Outward rounding & clipping**: Drawn and resized rectangles map to original image pixels, round edges outward (`floor` on top/left, `ceil` on bottom/right), and clip cleanly to the image bounds.
- **Clean flattened PNG export**: Exports a newly rendered PNG named `pixelcover-redacted.png`, stripping ancillary metadata chunks (`eXIf`, `tEXt`, `iTXt`, `zTXt`, `iCCP`, `pHYs`, `tIME`, etc.) and omitting original files, thumbnails, and layers.
- **Three clearly labeled views**: Switch between **Original View** (interactive editor with visible selection handles), **Before / After** (interactive split slider with keyboard range & preset controls), and **Export Preview** (renders the exact flattened PNG bytes before saving).
- **Trilingual with full Arabic RTL**: Switch seamlessly between **English (`EN`)**, **French (`FR`)**, and **Arabic (`عربي`, full `dir="rtl"` layout)** while keeping pixel coordinates deterministic.
- **Accessible & responsive**: Supports mouse, touch, keyboard navigation (`D`/`V` draw/move, `[`/`]` cycle covers, `Arrow` 1 px nudge, `Shift+Arrow` 10 px nudge, `Alt+Arrow` resize, `B`/`W` color, `P` preview, `Ctrl/Cmd+Z`/`Y` undo/redo, `Delete` remove), and numeric coordinate entry forms across desktop and mobile viewports.
- **Clean memory reset**: Replacing or clearing an image resets undo/redo history and revokes all created `blob:` object URLs.

## Switching images during an export

**Clear** discards pending image loads and cancels exports still being generated. If you open two images quickly, the latest selection wins. If you change a cover while the PNG is being prepared, PixelCover discards the outdated result. Review **Export Preview** and export again. Your browser keeps any files it has already downloaded.

## Offline Build and Usage

Requirements: Node.js 22+ and npm.

```bash
npm ci
npm run build
```

This generates two offline-ready outputs in `dist/`:

1. **Standalone single-file offline app**: `dist/pixelcover-offline.html`
   Open `dist/pixelcover-offline.html` directly in a browser (`file://...`) with no local server and no internet connection.
2. **Static web bundle**: `dist/index.html` and `dist/assets/`
   Serve locally offline with `npm run preview` (binds `http://127.0.0.1:4173`) or any static HTTP server.

For local development with hot reload:

```bash
npm run dev
```

## Build, Test, and Release Workflows

```bash
# Typecheck + Vitest unit tests (geometry, pixel masking, PNG chunk sanitizer, validation, history, i18n)
npm test

# Production web build + standalone offline HTML bundle
npm run build

# End-to-end Playwright browser tests (desktop, HiDPI 2x scaling, Arabic RTL, Before/After compare,
# offline file://, mobile touch, zero network request assertion, artificial metadata stripping,
# and independent pngjs verification)
npx playwright install chromium
npm run test:e2e
```

GitHub Actions workflows in `.github/workflows/`:
- [ci.yml](.github/workflows/ci.yml): Runs typecheck, unit tests, production + offline bundle build, and desktop/mobile Playwright verification on pushes and PRs.
- [pages.yml](.github/workflows/pages.yml): Builds and deploys the live static demo to GitHub Pages (`https://drfrostys.github.io/pixelcover/`).
- [release.yml](.github/workflows/release.yml): Reproducible tag-based (`v*`) release workflow that runs full unit + E2E tests, packages `pixelcover-offline.html`, computes `SHA256SUMS.txt`, and publishes the GitHub Release.

## Limitations and User Responsibility

- **You choose what to cover and must inspect the exported result before sharing.** PixelCover does not perform automatic secret detection or OCR, and does **not** guarantee privacy.
- Always check **Before / After** or **Export Preview** and reopen the saved `pixelcover-redacted.png` if needed to confirm every sensitive token, username, path, QR code, reflection, or background detail is fully covered.
- Input limits: maximum file size `25 MiB`, maximum side `8192 px`, maximum total pixels `36 MP` (`36,000,000` pixels).
- Supported formats: `PNG`, `JPEG`, and `WebP`. Animated images flatten to the decoded frame.
- PixelCover keeps processing inside your browser tab, but cannot isolate against third-party browser extensions, screen-sharing software, or OS-level tools running outside the page.

## License

[MIT](LICENSE)
