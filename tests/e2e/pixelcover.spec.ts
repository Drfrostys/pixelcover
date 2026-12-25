import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Download, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { inspectPngChunks } from '../../src/core/pngSanitizer';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

/**
 * Generates a synthetic striped RGBA PNG fixture with known pixel values
 * and artificial metadata chunks (tEXt, iTXt, eXIf) for round-trip verification.
 */
function buildSyntheticPngWithMetadata(
  width: number,
  height: number,
  baseRgba: [number, number, number, number],
  accentRgba: [number, number, number, number],
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const isAccent = x >= 40 && x < width - 40 && y >= 40 && y < height - 40;
      const color = isAccent ? accentRgba : baseRgba;
      png.data[idx] = color[0];
      png.data[idx + 1] = color[1];
      png.data[idx + 2] = color[2];
      png.data[idx + 3] = color[3];
    }
  }

  const rawPng = new Uint8Array(PNG.sync.write(png));
  const head = rawPng.subarray(0, 33);
  const tail = rawPng.subarray(33);
  const textChunk = makePngChunk(
    'tEXt',
    new TextEncoder().encode('Author\0ARTIFICIAL_TEST_AUTHOR'),
  );
  const itxtChunk = makePngChunk(
    'iTXt',
    new TextEncoder().encode('Comment\0\0\0\0FAKE_SECRET_PATH=/demo/fixture'),
  );
  const exifChunk = makePngChunk(
    'eXIf',
    new TextEncoder().encode('Exif\0\0SYNTHETIC_GPS_00_00'),
  );

  const combined = new Uint8Array(
    head.length + textChunk.length + itxtChunk.length + exifChunk.length + tail.length,
  );
  let pos = 0;
  for (const part of [head, textChunk, itxtChunk, exifChunk, tail]) {
    combined.set(part, pos);
    pos += part.length;
  }
  return Buffer.from(combined);
}

function expectCriticalOnlyPngChunks(bytes: Uint8Array): void {
  const chunks = inspectPngChunks(bytes).map((c) => c.type);
  expect(chunks[0]).toBe('IHDR');
  expect(chunks[chunks.length - 1]).toBe('IEND');
  expect(chunks.filter((c) => c === 'IDAT').length).toBeGreaterThanOrEqual(1);
  expect(chunks.every((c) => c === 'IHDR' || c === 'IDAT' || c === 'IEND')).toBe(true);
}

/**
 * Generates a valid synthetic JPEG via browser canvas and injects an artificial
 * APP1 Exif metadata segment immediately after SOI (0xFF 0xD8).
 */
async function buildSyntheticJpegWithExifInBrowser(page: Page): Promise<Buffer> {
  const baseBytes = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 48;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#336699';
    ctx.fillRect(0, 0, 64, 48);
    const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.92));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  const payload = Buffer.from('Exif\0\0SYNTHETIC_JPEG_EXIF_MARKER', 'latin1');
  const app1 = Buffer.alloc(4 + payload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(payload.length + 2, 2);
  payload.copy(app1, 4);

  const raw = Buffer.from(baseBytes);
  return Buffer.concat([raw.subarray(0, 2), app1, raw.subarray(2)]);
}

async function buildSyntheticWebpInBrowser(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 120;
    c.height = 80;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#22aa77';
    ctx.fillRect(0, 0, 120, 80);
    const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/webp', 0.9));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  return Buffer.from(bytes);
}

async function readDownloadBuffer(download: Download): Promise<Buffer> {
  const path = await download.path();
  if (!path) {
    throw new Error('Download did not produce a local path');
  }
  return readFileSync(path);
}

function getPixel(png: PNG, x: number, y: number): [number, number, number, number] {
  const idx = (y * png.width + x) * 4;
  return [png.data[idx]!, png.data[idx + 1]!, png.data[idx + 2]!, png.data[idx + 3]!];
}

async function installTelemetryAndObjectUrlSpies(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as unknown as {
      __createdUrls: string[];
      __revokedUrls: string[];
      __clipboardProbed: boolean;
    };
    win.__createdUrls = [];
    win.__revokedUrls = [];
    win.__clipboardProbed = false;

    const origCreate = URL.createObjectURL.bind(URL);
    const origRevoke = URL.revokeObjectURL.bind(URL);

    URL.createObjectURL = (obj: Blob | MediaSource) => {
      const url = origCreate(obj);
      win.__createdUrls.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      win.__revokedUrls.push(url);
      return origRevoke(url);
    };

    if (navigator.clipboard) {
      const origRead = navigator.clipboard.read?.bind(navigator.clipboard);
      const origReadText = navigator.clipboard.readText?.bind(navigator.clipboard);
      if (origRead) {
        navigator.clipboard.read = async () => {
          win.__clipboardProbed = true;
          return origRead();
        };
      }
      if (origReadText) {
        navigator.clipboard.readText = async () => {
          win.__clipboardProbed = true;
          return origReadText();
        };
      }
    }
  });
}

// Hold the next decode or PNG read just before it returns to the editor.
// The other browser operations still run normally, regardless of machine speed.
async function pauseImageOperation(page: Page, operation: 'decode' | 'read') {
  return page.evaluateHandle((kind) => {
    let resume!: () => void;
    let signal!: () => void;
    const gate = new Promise<void>((resolve) => { resume = resolve; });
    const ready = new Promise<void>((resolve) => { signal = resolve; });
    if (kind === 'decode') {
      window.createImageBitmap = new Proxy(window.createImageBitmap, {
        async apply(target, receiver, args) {
          window.createImageBitmap = target;
          const bitmap = await Reflect.apply(target, receiver, args);
          signal();
          await gate;
          return bitmap;
        },
      });
    } else {
      const read = Blob.prototype.arrayBuffer;
      Blob.prototype.arrayBuffer = async function () {
        Blob.prototype.arrayBuffer = read;
        const bytes = await read.call(this);
        signal();
        await gate;
        return bytes;
      };
    }
    return { ready, resume };
  }, operation);
}

test.describe('PixelCover desktop verification', () => {
  test.skip(({ isMobile }) => isMobile === true, 'Desktop suite runs on non-mobile project');

  test('30-second first-run demo, 3 covers, preview, flat PNG export & zero network requests', async ({
    page,
  }) => {
    await installTelemetryAndObjectUrlSpies(page);

    const networkRequests: string[] = [];
    page.on('request', (req) => {
      networkRequests.push(req.url());
    });

    await page.goto('/');
    await expect(page.locator('#pc-canvas')).toBeVisible();
    await expect(page.locator('#pc-demo-banner')).toBeVisible();
    await expect(page.locator('#pc-view-pill-text')).toContainText('Original View');

    // Never probe clipboard on startup
    const clipboardProbed = await page.evaluate(
      () => (window as unknown as { __clipboardProbed: boolean }).__clipboardProbed,
    );
    expect(clipboardProbed).toBe(false);

    // Clear request list after initial static bundle load to verify zero runtime requests during editing/exporting
    const initialExternalRequests = networkRequests.filter(
      (u) => !u.startsWith('http://127.0.0.1:4173/'),
    );
    expect(initialExternalRequests).toEqual([]);
    networkRequests.length = 0;

    // Draw 3 opaque covers on the synthetic demo (email, device code, fake local path)
    const canvas = page.locator('#pc-canvas');
    const box = (await canvas.boundingBox())!;
    expect(box.width).toBeGreaterThan(300);

    // Cover 1 (Black)
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.41);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45);
    await page.mouse.up();

    // Cover 2 (White)
    await page.click('#pc-color-white');
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.49);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.48, box.y + box.height * 0.53);
    await page.mouse.up();

    // Cover 3 (Black)
    await page.click('#pc-color-black');
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.565);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.605);
    await page.mouse.up();

    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(3);

    // Switch to Export Preview and inspect rendered preview image
    await page.click('#pc-view-preview');
    await expect(page.locator('#pc-view-pill-text')).toContainText('Export Preview');
    await expect(page.locator('#pc-preview-img')).toBeVisible();
    await expect(page.locator('#pc-stage-meta')).toContainText('1120×660 px');
    await expect(page.locator('#pc-stage-meta')).toContainText('3 opaque covers');

    // Download exported flat PNG
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    expect(download.suggestedFilename()).toBe('pixelcover-redacted.png');

    const pngBuffer = await readDownloadBuffer(download);
    expectCriticalOnlyPngChunks(new Uint8Array(pngBuffer));

    const decoded = PNG.sync.read(pngBuffer);
    expect(decoded.width).toBe(1120);
    expect(decoded.height).toBe(660);

    // Verify zero network requests (only in-memory blob: URLs for local preview/download) occurred
    const nonBlobRequests = networkRequests.filter((u) => !u.startsWith('blob:'));
    expect(nonBlobRequests).toEqual([]);
  });

  test('synthetic image verification: reverse drag, overlap, image edges, zoom, undo, metadata stripping, clear & replace', async ({
    page,
  }) => {
    await installTelemetryAndObjectUrlSpies(page);
    await page.goto('/');

    const syntheticFixture = buildSyntheticPngWithMetadata(
      400,
      300,
      [25, 130, 210, 255],
      [240, 180, 30, 255],
    );

    // Upload synthetic fixture with artificial metadata
    await page.setInputFiles('#pc-file-input', {
      name: 'private-name-should-never-leak.png',
      mimeType: 'image/png',
      buffer: syntheticFixture,
    });
    await expect(page.locator('#pc-stage-meta')).toContainText('400×300 px');

    // Switch to 100% zoom so 1 CSS px = 1 image px, then Zoom In to 150%
    await page.click('#pc-zoom-100');
    await page.click('#pc-zoom-in'); // 125%
    await page.click('#pc-zoom-in'); // 150%
    await expect(page.locator('#pc-stage-meta')).toContainText('150%');

    const canvas = page.locator('#pc-canvas');
    const box = (await canvas.boundingBox())!;
    expect(Math.round(box.width)).toBe(600);
    expect(Math.round(box.height)).toBe(450);

    // 1. Reverse drag from (160, 140) -> (60, 60) in image pixels (black)
    await page.mouse.move(box.x + 160 * 1.5, box.y + 140 * 1.5);
    await page.mouse.down();
    await page.mouse.move(box.x + 60 * 1.5, box.y + 60 * 1.5);
    await page.mouse.up();

    // 2. Overlapping white cover from (100, 100) -> (200, 180)
    await page.click('#pc-color-white');
    await page.mouse.move(box.x + 100 * 1.5, box.y + 100 * 1.5);
    await page.mouse.down();
    await page.mouse.move(box.x + 200 * 1.5, box.y + 180 * 1.5);
    await page.mouse.up();

    // 3. Edge clipping drag starting inside (360, 260) and extending outside bottom-right edge
    await page.click('#pc-color-black');
    await page.mouse.move(box.x + 360 * 1.5, box.y + 260 * 1.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 60, box.y + box.height + 60);
    await page.mouse.up();

    // 4. Accessible coordinate entry + arrow-key adjustment + undo
    await page.fill('#pc-add-x', '220');
    await page.fill('#pc-add-y', '20');
    await page.fill('#pc-add-w', '40');
    await page.fill('#pc-add-h', '25');
    await page.selectOption('#pc-add-color', 'white');
    await page.click('#pc-add-submit');
    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(4);

    // Arrow key nudge right by 10px (Shift+ArrowRight) on focused canvas
    await page.locator('#pc-canvas').focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('#pc-sel-x')).toHaveValue('230');

    // Undo the 10px arrow nudge -> back to 220
    await page.click('#pc-undo');
    await expect(page.locator('#pc-sel-x')).toHaveValue('220');

    // Redo -> back to 230
    await page.click('#pc-redo');
    await expect(page.locator('#pc-sel-x')).toHaveValue('230');

    // Export and decode with independent pngjs decoder
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    expect(download.suggestedFilename()).toBe('pixelcover-redacted.png');

    const exportedBuf = await readDownloadBuffer(download);
    expectCriticalOnlyPngChunks(new Uint8Array(exportedBuf));

    const asciiDump = exportedBuf.toString('latin1');
    expect(asciiDump).not.toContain('ARTIFICIAL_TEST_AUTHOR');
    expect(asciiDump).not.toContain('FAKE_SECRET_PATH');
    expect(asciiDump).not.toContain('SYNTHETIC_GPS_00_00');

    const decoded = PNG.sync.read(exportedBuf);
    expect(decoded.width).toBe(400);
    expect(decoded.height).toBe(300);

    // Control pixel (10, 10) unchanged base color
    expect(getPixel(decoded, 10, 10)).toEqual([25, 130, 210, 255]);
    // Control pixel (300, 100) unchanged accent color
    expect(getPixel(decoded, 300, 100)).toEqual([240, 180, 30, 255]);
    // Non-overlapping part of reverse-dragged black cover (70, 70)
    expect(getPixel(decoded, 70, 70)).toEqual([0, 0, 0, 255]);
    // Overlapping white over black at (120, 120)
    expect(getPixel(decoded, 120, 120)).toEqual([255, 255, 255, 255]);
    // Edge-clipped corner pixel (399, 299) covered black
    expect(getPixel(decoded, 399, 299)).toEqual([0, 0, 0, 255]);
    // Coordinate-added + Shift+ArrowRight nudged white cover at (240, 30)
    expect(getPixel(decoded, 240, 30)).toEqual([255, 255, 255, 255]);

    // Test Move mode + handle resize on the coordinate-added cover
    await page.click('#pc-tool-move');
    await page.mouse.move(box.x + 245 * 1.5, box.y + 30 * 1.5);
    await page.mouse.down();
    await page.mouse.move(box.x + 265 * 1.5, box.y + 30 * 1.5);
    await page.mouse.up();
    await expect(page.locator('#pc-sel-x')).toHaveValue('250');

    // Drag SE resize handle (+20w, +10h in image px)
    await page.mouse.move(box.x + (250 + 40) * 1.5, box.y + (20 + 25) * 1.5);
    await page.mouse.down();
    await page.mouse.move(box.x + (250 + 60) * 1.5, box.y + (20 + 35) * 1.5);
    await page.mouse.up();
    await expect(page.locator('#pc-sel-w')).toHaveValue('60');
    await expect(page.locator('#pc-sel-h')).toHaveValue('35');

    // Switch to preview then replace with JPEG EXIF fixture -> verifies history reset & URL release
    await page.click('#pc-view-preview');
    await expect(page.locator('#pc-preview-img')).toBeVisible();

    const jpegWithExif = await buildSyntheticJpegWithExifInBrowser(page);
    await page.setInputFiles('#pc-file-input', {
      name: 'exif-fixture.jpg',
      mimeType: 'image/jpeg',
      buffer: jpegWithExif,
    });
    await expect(page.locator('#pc-stage-meta')).toContainText('64×48 px');
    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(0);
    await expect(page.locator('#pc-undo')).toBeDisabled();
    await expect(page.locator('#pc-redo')).toBeDisabled();

    const [jpegExportDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    const jpegExportBuf = await readDownloadBuffer(jpegExportDownload);
    expect(jpegExportBuf.toString('latin1')).not.toContain('SYNTHETIC_JPEG_EXIF_MARKER');
    expectCriticalOnlyPngChunks(new Uint8Array(jpegExportBuf));

    // Also test WebP replacement via drag-and-drop
    const webpBytes = await buildSyntheticWebpInBrowser(page);
    await page.evaluate((bytesArr) => {
      const file = new File([new Uint8Array(bytesArr)], 'dropped.webp', { type: 'image/webp' });
      const dt = new DataTransfer();
      dt.items.add(file);
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, Array.from(webpBytes));
    await expect(page.locator('#pc-stage-meta')).toContainText('120×80 px');

    // Clear image and confirm object URLs are completely released & history reset
    await page.click('#pc-clear');
    await expect(page.locator('#pc-empty')).toBeVisible();
    const debugStatus = await page.evaluate(() => ({
      activeUrls: window.__pixelCoverDebug?.activeObjectUrlCount(),
      rects: window.__pixelCoverDebug?.getRects().length,
      canUndo: window.__pixelCoverDebug?.canUndo(),
      canRedo: window.__pixelCoverDebug?.canRedo(),
      createdCount: (window as unknown as { __createdUrls: string[] }).__createdUrls.length,
      revokedCount: (window as unknown as { __revokedUrls: string[] }).__revokedUrls.length,
    }));
    expect(debugStatus.activeUrls).toBe(0);
    expect(debugStatus.rects).toBe(0);
    expect(debugStatus.canUndo).toBe(false);
    expect(debugStatus.canRedo).toBe(false);
    expect(debugStatus.createdCount).toBeGreaterThan(0);
    expect(debugStatus.revokedCount).toBeGreaterThanOrEqual(debugStatus.createdCount);
  });

  for (const action of ['clear', 'replace'] as const) {
    test(`a slow image decode cannot undo a later ${action}`, async ({ page }) => {
      await page.goto('/');
      const pause = await pauseImageOperation(page, 'decode');
      const file = (width: number) => ({
        name: 'sample.png',
        mimeType: 'image/png',
        buffer: buildSyntheticPngWithMetadata(width, 16, [0, 0, 0, 255], [255, 255, 255, 255]),
      });
      await page.setInputFiles('#pc-file-input', file(32));
      await pause.evaluate(({ ready }) => ready);
      if (action === 'clear') {
        await page.click('#pc-clear');
      } else {
        await page.setInputFiles('#pc-file-input', file(48));
        await expect(page.locator('#pc-stage-meta')).toContainText('48×16');
      }
      await pause.evaluate(({ resume }) => resume());
      const dimensions = await page.evaluate(() => window.__pixelCoverDebug!.getImageDimensions());
      expect(dimensions).toEqual(action === 'clear' ? null : { width: 48, height: 16 });
    });
  }

  test('clearing the image cancels a pending PNG download', async ({ page }) => {
    await page.goto('/');
    const pause = await pauseImageOperation(page, 'read');
    await page.click('#pc-export');
    await pause.evaluate(({ ready }) => ready);
    await page.click('#pc-clear');
    await pause.evaluate(({ resume }) => resume());
    expect(await page.locator('#pc-live').textContent()).toContain('Image cleared');
    expect(await page.evaluate(() => window.__pixelCoverDebug!.activeObjectUrlCount())).toBe(0);
  });

  test('an old validation error cannot appear after loading the demo', async ({ page }) => {
    await page.goto('/');
    const pause = await pauseImageOperation(page, 'read');
    await page.setInputFiles('#pc-file-input', {
      name: 'invalid.png',
      mimeType: 'image/png',
      buffer: Buffer.from('invalid'),
    });
    await pause.evaluate(({ ready }) => ready);
    await page.click('#pc-demo');
    await pause.evaluate(({ resume }) => resume());
    await expect(page.locator('#pc-alert')).toBeHidden();
  });

  test('editing covers during export discards the outdated PNG', async ({ page }) => {
    await page.goto('/');
    const pause = await pauseImageOperation(page, 'read');
    await page.click('#pc-export');
    await pause.evaluate(({ ready }) => ready);
    await page.locator('#pc-add-form').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await pause.evaluate(({ resume }) => resume());
    await expect(page.locator('#pc-alert-text')).toContainText('Covers changed');
    expect(await page.evaluate(() => window.__pixelCoverDebug!.activeObjectUrlCount())).toBe(0);
    const download = page.waitForEvent('download');
    await page.click('#pc-export');
    expect((await download).suggestedFilename()).toBe('pixelcover-redacted.png');
    await expect(page.locator('#pc-alert')).toBeHidden();
  });

  test('HiDPI display scaling (deviceScaleFactor=2), bilingual EN/FR, paste, drop, and invalid image rejection', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    await page.goto('/');

    // Toggle French UI labels and verify
    await page.click('#pc-lang-fr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('#pc-view-original')).toHaveText('Vue originale');
    await expect(page.locator('#pc-view-preview')).toHaveText("Aperçu d'exportation");
    await expect(page.locator('#pc-export')).toContainText('Exporter PNG');

    // Toggle Arabic RTL UI labels and verify dir="rtl" + layout
    await page.click('#pc-lang-ar');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#pc-view-original')).toHaveText('العرض الأصلي');
    await expect(page.locator('#pc-view-compare')).toContainText('قبل / بعد');
    await expect(page.locator('#pc-export')).toContainText('تصدير PNG');
    const rtlOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(rtlOverflow).toBe(false);

    // Toggle back to English LTR
    await page.click('#pc-lang-en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('#pc-view-original')).toHaveText('Original View');

    // Test invalid file rejection (.svg / corrupt)
    await page.setInputFiles('#pc-file-input', {
      name: 'bad.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg></svg>'),
    });
    await expect(page.locator('#pc-alert')).toBeVisible();
    await expect(page.locator('#pc-alert-text')).toContainText('Unsupported file format');

    // Test oversized dimension PNG rejection (9000 x 16 header)
    const tinyPng = buildSyntheticPngWithMetadata(16, 16, [10, 20, 30, 255], [10, 20, 30, 255]);
    const oversizedHeaderPng = Buffer.from(tinyPng);
    oversizedHeaderPng.writeUInt32BE(9000, 16);
    await page.setInputFiles('#pc-file-input', {
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: oversizedHeaderPng,
    });
    await expect(page.locator('#pc-alert')).toBeVisible();
    await expect(page.locator('#pc-alert-text')).toContainText('exceed');

    await page.click('#pc-lang-ar');
    await expect(page.locator('#pc-alert-text')).toContainText('أبعاد الصورة (9000×16');
    await expect(page.locator('#pc-alert-close')).toHaveAccessibleName('إغلاق التنبيه');
    await page.click('#pc-lang-fr');
    await expect(page.locator('#pc-alert-text')).toContainText('Les dimensions (9000×16');
    await page.click('#pc-alert-close');
    await page.click('#pc-lang-en');
    await expect(page.locator('#pc-alert')).toBeHidden();
    await expect(page.locator('#pc-alert-text')).toBeEmpty();

    // Test deliberate paste event with a synthetic 300x200 PNG
    const pastePng = buildSyntheticPngWithMetadata(
      300,
      200,
      [50, 90, 140, 255],
      [200, 60, 80, 255],
    );
    await page.evaluate((bytesArray) => {
      const file = new File([new Uint8Array(bytesArray)], 'pasted.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const evt = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      window.dispatchEvent(evt);
    }, Array.from(pastePng));
    await expect(page.locator('#pc-stage-meta')).toContainText('300×200 px');

    // Draw cover at 100% zoom under 2x display scaling
    await page.click('#pc-zoom-100');
    const box = (await page.locator('#pc-canvas').boundingBox())!;
    await page.mouse.move(box.x + 80, box.y + 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 140);
    await page.mouse.up();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    const decoded = PNG.sync.read(await readDownloadBuffer(download));
    expect(decoded.width).toBe(300);
    expect(decoded.height).toBe(200);
    expect(getPixel(decoded, 120, 110)).toEqual([0, 0, 0, 255]);
    expect(getPixel(decoded, 10, 10)).toEqual([50, 90, 140, 255]);

    await context.close();
  });

  test('interactive Before / After comparison, sample cover apply, Arabic RTL drawing & export', async ({
    page,
  }) => {
    await installTelemetryAndObjectUrlSpies(page);
    await page.goto('/');

    // Enter interactive Before / After demo from demo banner CTA
    await page.click('#pc-demo-compare-btn');
    await expect(page.locator('#pc-compare-stage')).toBeVisible();
    await expect(page.locator('#pc-compare-before')).toHaveAttribute('src', /^blob:/);
    await expect(page.locator('#pc-compare-after')).toHaveAttribute('src', /^blob:/);
    await expect(page.locator('#pc-apply-sample-covers')).toBeVisible();

    // Test slider keyboard & preset split positions
    await page.click('#pc-compare-0');
    await expect(page.locator('#pc-compare-pct')).toHaveText('0%');
    await page.click('#pc-compare-100');
    await expect(page.locator('#pc-compare-pct')).toHaveText('100%');
    await page.locator('#pc-compare-slider').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#pc-compare-pct')).toHaveText('99%');

    // Drag split divider on compare stage
    const stageBox = (await page.locator('#pc-compare-stage').boundingBox())!;
    await page.mouse.move(stageBox.x + stageBox.width * 0.8, stageBox.y + stageBox.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(stageBox.x + stageBox.width * 0.25, stageBox.y + stageBox.height * 0.5);
    await page.mouse.up();
    const pctText = await page.locator('#pc-compare-pct').textContent();
    expect(Number(pctText?.replace('%', ''))).toBeLessThan(35);

    // Apply 3 sample covers to editor, switch to Arabic RTL, draw an extra cover, compare, and export
    await page.click('#pc-apply-sample-covers');
    await expect(page.locator('#pc-canvas')).toBeVisible();
    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(3);

    await page.click('#pc-lang-ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#pc-stage-meta')).toContainText('1120×660 px');

    await expect(page.locator('#pc-live')).toHaveText('تم تطبيق 3 أغطية تجريبية في المحرر.');
    await expect(page.getByRole('toolbar')).toHaveAccessibleName('أدوات PixelCover');
    await expect(page.locator('#pc-stage-meta')).toContainText('عدد الأغطية 3');
    await expect(page.locator('#pc-stage-meta')).not.toContainText('Demo');

    // Verify RTL Inspector moved to the start (right in RTL = x=0..300 on left side in flex-row RTL)
    const rtlGeometry = await page.evaluate(() => {
      const stage = document.querySelector('.stage-column')!.getBoundingClientRect();
      const inspector = document.querySelector('#pc-inspector')!.getBoundingClientRect();
      return { stageLeft: stage.left, inspectorLeft: inspector.left };
    });
    expect(rtlGeometry.inspectorLeft).toBeLessThan(rtlGeometry.stageLeft);

    // Draw a 4th cover in RTL mode at 100% zoom and verify exact pixel export
    await page.click('#pc-zoom-100');
    const cBox = (await page.locator('#pc-canvas').boundingBox())!;
    await page.mouse.move(cBox.x + 20, cBox.y + 20);
    await page.mouse.down();
    await page.mouse.move(cBox.x + 80, cBox.y + 60);
    await page.mouse.up();
    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(4);

    // Re-open Before / After with active user covers (no sample apply button now)
    await page.click('#pc-view-compare');
    await expect(page.locator('#pc-apply-sample-covers')).toBeHidden();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    const buf = await readDownloadBuffer(download);
    expectCriticalOnlyPngChunks(new Uint8Array(buf));
    const decoded = PNG.sync.read(buf);
    expect(decoded.width).toBe(1120);
    expect(decoded.height).toBe(660);
    // Verify both RTL-drawn cover (40, 40) and sample covers (350, 275 / 350, 325)
    expect(getPixel(decoded, 40, 40)).toEqual([0, 0, 0, 255]);
    expect(getPixel(decoded, 350, 275)).toEqual([0, 0, 0, 255]);
    expect(getPixel(decoded, 350, 325)).toEqual([255, 255, 255, 255]);

    // Clear and confirm all compare + preview URLs are revoked
    await page.click('#pc-clear');
    const activeUrls = await page.evaluate(() => window.__pixelCoverDebug?.activeObjectUrlCount());
    expect(activeUrls).toBe(0);
  });

  test('standalone offline HTML bundle works via file:// protocol with zero requests', async ({
    browser,
  }) => {
    const offlinePath = resolve(process.cwd(), 'dist/pixelcover-offline.html');
    expect(existsSync(offlinePath)).toBe(true);

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      if (!req.url().startsWith('file://') && !req.url().startsWith('blob:') && !req.url().startsWith('data:')) {
        externalRequests.push(req.url());
      }
    });

    await page.goto(pathToFileURL(offlinePath).href);
    await expect(page.locator('#pc-canvas')).toBeVisible();
    await expect(page.locator('#pc-stage-meta')).toContainText('1120×660 px');

    // Add a cover via coordinate form and export
    await page.click('#pc-add-submit');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    const decoded = PNG.sync.read(await readDownloadBuffer(download));
    expect(decoded.width).toBe(1120);
    expect(decoded.height).toBe(660);
    expect(getPixel(decoded, 150, 115)).toEqual([0, 0, 0, 255]);
    expect(externalRequests).toEqual([]);

    await context.close();
  });
});

test.describe('PixelCover mobile touch verification', () => {
  test.skip(({ isMobile }) => isMobile !== true, 'Mobile suite runs only on mobile project');

  test('mobile viewport layout, touch drawing, French UI, preview, and export', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('#pc-canvas')).toBeVisible();

    // Check zero horizontal overflow on 390px viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Simulate touch drag on canvas using PointerEvents
    const box = (await page.locator('#pc-canvas').boundingBox())!;
    await page.evaluate(
      ({ x1, y1, x2, y2 }) => {
        const canvas = document.getElementById('pc-canvas')!;
        canvas.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: x1,
            clientY: y1,
            bubbles: true,
          }),
        );
        canvas.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: x2,
            clientY: y2,
            bubbles: true,
          }),
        );
        canvas.dispatchEvent(
          new PointerEvent('pointerup', {
            pointerId: 1,
            pointerType: 'touch',
            clientX: x2,
            clientY: y2,
            bubbles: true,
          }),
        );
      },
      {
        x1: box.x + box.width * 0.2,
        y1: box.y + box.height * 0.4,
        x2: box.x + box.width * 0.65,
        y2: box.y + box.height * 0.55,
      },
    );

    await expect(page.locator('#pc-cover-list .cover-item')).toHaveCount(1);
    await page.click('#pc-lang-fr');
    await expect(page.locator('#pc-view-preview')).toHaveText("Aperçu d'exportation");

    // Verify Arabic RTL mobile layout has zero horizontal overflow
    await page.click('#pc-lang-ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const rtlMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(rtlMobileOverflow).toBe(false);

    // Check Compare & Export Preview on mobile
    await page.click('#pc-view-compare');
    await expect(page.locator('#pc-compare-stage')).toBeVisible();

    await page.click('#pc-view-preview');
    await expect(page.locator('#pc-preview-img')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#pc-export'),
    ]);
    const decoded = PNG.sync.read(await readDownloadBuffer(download));
    expect(decoded.width).toBe(1120);
    expect(decoded.height).toBe(660);
  });
});
