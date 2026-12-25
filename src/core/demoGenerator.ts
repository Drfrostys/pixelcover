import type { CoverRect, LoadedImageSource } from './types';

/**
 * Sample opaque cover coordinates aligned with the 3 fictional sensitive values
 * in the synthetic demo screenshot (email, device code, and fake local path).
 */
export const DEMO_SAMPLE_COVERS: readonly Omit<CoverRect, 'id'>[] = [
  { x: 276, y: 262, width: 268, height: 30, color: 'black' },
  { x: 276, y: 312, width: 232, height: 30, color: 'white' },
  { x: 276, y: 362, width: 438, height: 30, color: 'black' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates an entirely synthetic terminal & support-diagnostics screenshot
 * in memory using invented fictional values (never reading real files or clipboard).
 */
export function generateSyntheticDemoSource(): LoadedImageSource {
  const width = 1120;
  const height = 660;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not create canvas context for synthetic demo');
  }
  ctx.direction = 'ltr';

  // Outer backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0c1220');
  bg.addColorStop(1, '#141e33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < width; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 40; gy < height; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Terminal / dashboard window card
  const winX = 48;
  const winY = 40;
  const winW = width - 96;
  const winH = height - 80;
  drawRoundedRect(ctx, winX, winY, winW, winH, 14);
  ctx.fillStyle = '#0b0f19';
  ctx.fill();
  ctx.strokeStyle = '#293548';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Window title bar
  drawRoundedRect(ctx, winX, winY, winW, 48, 14);
  ctx.fillStyle = '#151c2c';
  ctx.fill();
  ctx.fillRect(winX, winY + 32, winW, 16);

  const dots = ['#ef4444', '#f59e0b', '#22c55e'];
  dots.forEach((color, idx) => {
    ctx.beginPath();
    ctx.arc(winX + 26 + idx * 22, winY + 24, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  });

  ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('acme-cli doctor --verbose  (synthetic support bundle)', winX + 98, winY + 29);

  // Status badge top-right
  drawRoundedRect(ctx, winX + winW - 210, winY + 11, 190, 26, 13);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#fca5a5';
  ctx.fillText('HTTP 502 • Gateway Timeout', winX + winW - 192, winY + 28);

  // Summary strip cards
  const cards = [
    { label: 'CLIENT BUILD', value: 'acme-cli v2.4.1-rc3', tone: '#93c5fd' },
    { label: 'TARGET ENDPOINT', value: 'https://api.northstar.example/v2', tone: '#e2e8f0' },
    { label: 'RUNTIME', value: 'ExampleOS 14.2 • Node v22.0', tone: '#a7f3d0' },
  ];
  const cardW = (winW - 64 - 24) / 3;
  cards.forEach((card, i) => {
    const cx = winX + 32 + i * (cardW + 12);
    const cy = winY + 68;
    drawRoundedRect(ctx, cx, cy, cardW, 66, 8);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.stroke();

    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(card.label, cx + 14, cy + 23);

    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = card.tone;
    ctx.fillText(card.value, cx + 14, cy + 47);
  });

  // Diagnostic details section
  const logX = winX + 32;
  const logY = winY + 154;
  const logW = winW - 64;
  const logH = 388;
  drawRoundedRect(ctx, logX, logY, logW, logH, 10);
  ctx.fillStyle = '#070a12';
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  // Section header
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('SESSION DIAGNOSTICS — COVER SENSITIVE FIELDS BEFORE POSTING TO GITHUB', logX + 20, logY + 28);

  // Divider
  ctx.strokeStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(logX + 20, logY + 42);
  ctx.lineTo(logX + logW - 20, logY + 42);
  ctx.stroke();

  // Subtle highlighted rows for the 3 sensitive sample items
  const sensitiveRows = [
    { y: logY + 64, key: 'Account Email :', val: 'maya.lin@example.invalid', pillColor: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.35)' },
    { y: logY + 114, key: 'Device Code   :', val: 'DEV-8492-K7Q1-DEMO', pillColor: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.35)' },
    { y: logY + 164, key: 'Config Path   :', val: '/Users/demo/workspace/acme-cli/.env.local', pillColor: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.35)' },
  ];

  sensitiveRows.forEach((row) => {
    drawRoundedRect(ctx, logX + 18, row.y, logW - 36, 38, 6);
    ctx.fillStyle = row.pillColor;
    ctx.fill();
    ctx.strokeStyle = row.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(row.key, logX + 32, row.y + 24);

    ctx.fillStyle = '#fef08a';
    ctx.fillText(row.val, logX + 205, row.y + 24);
  });

  // Safe non-sensitive trace lines below
  const traceLines = [
    { color: '#64748b', text: '[17:02:11.042] INFO  Request ID: req_demo_019283  region=us-demo-1' },
    { color: '#38bdf8', text: '[17:02:11.219] HTTP  POST https://api.northstar.example/v2/sync -> 502' },
    { color: '#f87171', text: '[17:02:25.427] ERR   UpstreamError: proxy handshake timed out after 14208ms' },
    { color: '#94a3b8', text: '                     at SyncClient.connect (dist/client.js:142:19)' },
    { color: '#94a3b8', text: '                     at async main (bin/acme.js:38:5)' },
    { color: '#4ade80', text: '[17:02:25.430] NOTE  Safe to keep visible: Request ID, HTTP 502, stack trace' },
  ];

  ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  traceLines.forEach((line, idx) => {
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, logX + 26, logY + 238 + idx * 25);
  });

  const imageData = ctx.getImageData(0, 0, width, height);
  canvas.width = 0;
  canvas.height = 0;

  return {
    width,
    height,
    sourceRgba: new Uint8ClampedArray(imageData.data),
    isDemo: true,
    formatLabel: 'PNG (Demo)',
  };
}
