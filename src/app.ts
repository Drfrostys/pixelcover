import { DEMO_SAMPLE_COVERS, generateSyntheticDemoSource } from './core/demoGenerator';
import {
  exportRedactedPng,
  GENERIC_EXPORT_FILENAME,
  ImageLoadError,
  loadImageFileInMemory,
} from './core/exportPipeline';
import {
  buildClippedRectFromDrag,
  clampMovedRect,
  clientToImagePoint,
  computeFitZoom,
  getHandlePositions,
  hitTestHandle,
  hitTestRect,
  resizeRectWithHandle,
  sanitizeCoordinateInput,
} from './core/geometry';
import { HistoryStore } from './core/historyStore';
import { ObjectUrlRegistry } from './core/objectUrlRegistry';
import type {
  CoverColor,
  CoverRect,
  HandleId,
  Language,
  LoadedImageSource,
  Point,
  ViewMode,
} from './core/types';
import { TRANSLATIONS, type Translations } from './i18n';
import { icons } from './ui/icons';

type LocalizedMessage = (t: Translations) => string;
const coversChangedAlert: LocalizedMessage = (t) => t.exportChanged;

type DragSession =
  | {
      readonly kind: 'draw';
      readonly startPoint: Point;
      readonly currentPoint: Point;
      readonly pointerId: number;
    }
  | {
      readonly kind: 'move';
      readonly originRect: CoverRect;
      readonly startPoint: Point;
      readonly currentRect: CoverRect;
      readonly pointerId: number;
    }
  | {
      readonly kind: 'resize';
      readonly originRect: CoverRect;
      readonly handle: HandleId;
      readonly currentRect: CoverRect;
      readonly pointerId: number;
    };

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export interface PixelCoverDebugState {
  activeObjectUrlCount: () => number;
  getRects: () => readonly CoverRect[];
  getSelectedId: () => string | null;
  getViewMode: () => ViewMode;
  canUndo: () => boolean;
  canRedo: () => boolean;
  getImageDimensions: () => { width: number; height: number } | null;
}

declare global {
  interface Window {
    __pixelCoverDebug?: PixelCoverDebugState;
  }
}

export class PixelCoverApp {
  private readonly root: HTMLElement;
  private readonly history = new HistoryStore();
  private readonly urlRegistry = new ObjectUrlRegistry();

  private lang: Language = 'en';
  private toolMode: 'draw' | 'move' = 'draw';
  private activeColor: CoverColor = 'black';
  private viewMode: ViewMode = 'editor';
  private zoomMode: 'fit' | 'manual' = 'fit';
  private zoomScale = 1;
  private inspectorCollapsed = false;
  private demoHintDismissed = false;

  private pendingLoad: symbol | null = null;
  private activeAlert: LocalizedMessage | null = null;
  private lastAnnouncement: LocalizedMessage | null = null;
  private source: LoadedImageSource | null = null;
  private sourceCanvas: HTMLCanvasElement | null = null;
  private previewObjectUrl: string | null = null;
  private compareBeforeUrl: string | null = null;
  private compareAfterUrl: string | null = null;
  private previewGenerationToken = 0;
  private compareGenerationToken = 0;
  private compareSplitPct = 50;
  private comparePointerId: number | null = null;

  private dragSession: DragSession | null = null;
  private activePreviewMeta: { width: number; height: number; coverCount: number } | null = null;
  private activeCompareMeta: { width: number; height: number; coverCount: number; isSample: boolean } | null = null;

  // DOM References
  private fileInput!: HTMLInputElement;
  private alertBanner!: HTMLElement;
  private alertText!: HTMLElement;
  private liveRegion!: HTMLElement;
  private stageViewport!: HTMLElement;
  private canvasFrame!: HTMLElement;
  private editorCanvas!: HTMLCanvasElement;
  private previewImage!: HTMLImageElement;
  private compareStage!: HTMLElement;
  private compareBeforeImg!: HTMLImageElement;
  private compareAfterImg!: HTMLImageElement;
  private compareBar!: HTMLElement;
  private compareSlider!: HTMLInputElement;
  private comparePctEl!: HTMLElement;
  private compareNoticeEl!: HTMLElement;
  private btnApplySampleCovers!: HTMLButtonElement;
  private previewNote!: HTMLElement;
  private emptyState!: HTMLElement;
  private dropOverlay!: HTMLElement;
  private viewPill!: HTMLElement;
  private viewPillText!: HTMLElement;
  private stageMeta!: HTMLElement;
  private demoBanner!: HTMLElement;
  private inspectorEl!: HTMLElement;
  private coverListEl!: HTMLUListElement;
  private noCoversEl!: HTMLElement;
  private selectedSection!: HTMLElement;

  // Selected cover coordinate inputs
  private selXInput!: HTMLInputElement;
  private selYInput!: HTMLInputElement;
  private selWInput!: HTMLInputElement;
  private selHInput!: HTMLInputElement;
  private selColorSelect!: HTMLSelectElement;

  // Add cover coordinate inputs
  private addXInput!: HTMLInputElement;
  private addYInput!: HTMLInputElement;
  private addWInput!: HTMLInputElement;
  private addHInput!: HTMLInputElement;
  private addColorSelect!: HTMLSelectElement;

  // Toolbar controls
  private btnDemo!: HTMLButtonElement;
  private btnClear!: HTMLButtonElement;
  private btnUndo!: HTMLButtonElement;
  private btnRedo!: HTMLButtonElement;
  private btnToolDraw!: HTMLButtonElement;
  private btnToolMove!: HTMLButtonElement;
  private btnColorBlack!: HTMLButtonElement;
  private btnColorWhite!: HTMLButtonElement;
  private btnZoomOut!: HTMLButtonElement;
  private btnZoomIn!: HTMLButtonElement;
  private btnZoomFit!: HTMLButtonElement;
  private btnZoom100!: HTMLButtonElement;
  private btnViewOriginal!: HTMLButtonElement;
  private btnViewCompare!: HTMLButtonElement;
  private btnViewPreview!: HTMLButtonElement;
  private btnExport!: HTMLButtonElement;
  private btnInspector!: HTMLButtonElement;
  private btnLangEn!: HTMLButtonElement;
  private btnLangFr!: HTMLButtonElement;
  private btnLangAr!: HTMLButtonElement;

  private readonly resizeObserver: ResizeObserver;

  constructor(root: HTMLElement) {
    this.root = root;
    this.renderShell();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => {
      if (this.zoomMode === 'fit' && this.source) {
        this.applyFitZoom();
      }
    });
    this.resizeObserver.observe(this.stageViewport);

    this.exposeDebugHooks();
    this.loadDemoImage();
  }

  private t() {
    return TRANSLATIONS[this.lang];
  }

  private exposeDebugHooks(): void {
    window.__pixelCoverDebug = {
      activeObjectUrlCount: () => this.urlRegistry.activeCount(),
      getRects: () => this.history.getState().rects,
      getSelectedId: () => this.history.getState().selectedId,
      getViewMode: () => this.viewMode,
      canUndo: () => this.history.canUndo(),
      canRedo: () => this.history.canRedo(),
      getImageDimensions: () =>
        this.source ? { width: this.source.width, height: this.source.height } : null,
    };
  }

  private renderShell(): void {
    const t = this.t();
    document.documentElement.lang = this.lang;
    document.documentElement.dir = t.dir;
    const savedInspectorOpen = !this.inspectorCollapsed;

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="toolbar" role="toolbar" data-i18n-aria="toolbarLabel" aria-label="${t.toolbarLabel}">
          <div class="toolbar-group">
            <div class="brand">
              <span class="brand-mark">${icons.shield}</span>
              <span class="brand-title" data-i18n="appName">${t.appName}</span>
              <span class="offline-pill" data-i18n="offlineBadge">${t.offlineBadge}</span>
            </div>

            <div class="divider" aria-hidden="true"></div>

            <input id="pc-file-input" class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" />
            <button id="pc-open" class="btn" type="button">${icons.open}<span data-i18n="openImage">${t.openImage}</span></button>
            <button id="pc-demo" class="btn" type="button" data-i18n="loadDemo">${t.loadDemo}</button>
            <button id="pc-clear" class="btn" type="button" data-i18n="clearImage">${t.clearImage}</button>

            <div class="divider" aria-hidden="true"></div>

            <div class="segmented" role="group" data-i18n-aria="toolMode" aria-label="${t.toolMode}">
              <button id="pc-tool-draw" class="segmented-btn" type="button" title="D" aria-pressed="${this.toolMode === 'draw'}">
                ${icons.draw}<span data-i18n="toolDraw">${t.toolDraw}</span>
              </button>
              <button id="pc-tool-move" class="segmented-btn" type="button" title="V" aria-pressed="${this.toolMode === 'move'}">
                ${icons.move}<span data-i18n="toolMove">${t.toolMove}</span>
              </button>
            </div>

            <div class="segmented" role="group" data-i18n-aria="coverColor" aria-label="${t.coverColor}">
              <button id="pc-color-black" class="segmented-btn" type="button" aria-pressed="${this.activeColor === 'black'}">
                <span class="swatch swatch-black" aria-hidden="true"></span>
                <span data-i18n="black">${t.black}</span>
              </button>
              <button id="pc-color-white" class="segmented-btn" type="button" aria-pressed="${this.activeColor === 'white'}">
                <span class="swatch swatch-white" aria-hidden="true"></span>
                <span data-i18n="white">${t.white}</span>
              </button>
            </div>

            <button id="pc-undo" class="btn btn-compact" type="button" title="Ctrl/Cmd+Z" aria-label="${t.undo}">
              ${icons.undo}<span data-i18n="undo">${t.undo}</span>
            </button>
            <button id="pc-redo" class="btn btn-compact" type="button" title="Ctrl/Cmd+Y" aria-label="${t.redo}">
              ${icons.redo}<span data-i18n="redo">${t.redo}</span>
            </button>
          </div>

          <div class="toolbar-group">
            <div class="segmented" role="group" data-i18n-aria="zoomLabel" aria-label="${t.zoomLabel}">
              <button id="pc-zoom-out" class="btn btn-ghost btn-compact" type="button" aria-label="${t.zoomOut}">${icons.zoomOut}</button>
              <button id="pc-zoom-fit" class="segmented-btn" type="button" aria-pressed="${this.zoomMode === 'fit'}">${t.zoomFit}</button>
              <button id="pc-zoom-100" class="segmented-btn" type="button" aria-pressed="${this.zoomMode === 'manual' && this.zoomScale === 1}">${t.zoomActual}</button>
              <button id="pc-zoom-in" class="btn btn-ghost btn-compact" type="button" aria-label="${t.zoomIn}">${icons.zoomIn}</button>
            </div>

            <div class="segmented" role="group" data-i18n-aria="viewLabel" aria-label="${t.viewLabel}">
              <button id="pc-view-original" class="segmented-btn" type="button" aria-pressed="${this.viewMode === 'editor'}" data-i18n="viewOriginal">${t.viewOriginal}</button>
              <button id="pc-view-compare" class="segmented-btn is-compare" type="button" aria-pressed="${this.viewMode === 'compare'}">
                ${icons.compare}<span data-i18n="viewCompare">${t.viewCompare}</span>
              </button>
              <button id="pc-view-preview" class="segmented-btn is-preview" type="button" aria-pressed="${this.viewMode === 'preview'}" data-i18n="viewPreview">${t.viewPreview}</button>
            </div>

            <button id="pc-inspector-toggle" class="btn" type="button" aria-expanded="${savedInspectorOpen}">
              ${icons.sliders}<span data-i18n="inspectorToggle">${t.inspectorToggle}</span>
            </button>

            <div class="segmented" role="group" data-i18n-aria="languageLabel" aria-label="${t.languageLabel}">
              <button id="pc-lang-en" lang="en" class="segmented-btn" type="button" aria-pressed="${this.lang === 'en'}" aria-label="English">EN</button>
              <button id="pc-lang-fr" lang="fr" class="segmented-btn" type="button" aria-pressed="${this.lang === 'fr'}" aria-label="Français">FR</button>
              <button id="pc-lang-ar" lang="ar" class="segmented-btn" type="button" aria-pressed="${this.lang === 'ar'}" aria-label="العربية">عربي</button>
            </div>

            <button id="pc-export" class="btn btn-primary" type="button">
              ${icons.download}<span data-i18n="exportPng">${t.exportPng}</span>
            </button>
          </div>
        </header>

        <div id="pc-alert" class="alert-banner" role="alert" hidden>
          <span id="pc-alert-text"></span>
          <button id="pc-alert-close" class="btn btn-compact" type="button" data-i18n-aria="dismissAlert" aria-label="${t.dismissAlert}">×</button>
        </div>

        <div id="pc-live" class="sr-only" aria-live="polite"></div>

        <main class="workspace">
          <section class="stage-column" data-i18n-aria="stageLabel" aria-label="${t.stageLabel}">
            <div class="stage-bar">
              <div id="pc-view-pill" class="view-pill">
                <span class="view-dot" aria-hidden="true"></span>
                <span id="pc-view-pill-text">${t.originalViewBadge}</span>
              </div>
              <div id="pc-stage-meta" class="stage-meta"></div>
            </div>

            <div id="pc-demo-banner" class="demo-banner" hidden>
              <div>
                <strong data-i18n="demoHintTitle">${t.demoHintTitle}:</strong>
                <span data-i18n="demoHintBody">${t.demoHintBody}</span>
              </div>
              <div class="demo-banner-actions">
                <button id="pc-demo-compare-btn" class="btn" type="button">${icons.compare}<span data-i18n="demoCompareBtn">${t.demoCompareBtn}</span></button>
                <button id="pc-demo-dismiss" class="btn btn-compact" type="button" data-i18n-aria="dismissHint" aria-label="${t.dismissHint}">×</button>
              </div>
            </div>

            <div id="pc-viewport" class="canvas-viewport">
              <div id="pc-canvas-frame" class="canvas-frame">
                <canvas
                  id="pc-canvas"
                  class="editor-canvas"
                  tabindex="0"
                  role="application"
                  aria-label="${t.canvasAriaLabel}"
                ></canvas>
                <div id="pc-compare-stage" class="compare-stage" hidden>
                  <img id="pc-compare-after" class="compare-layer" alt="${t.compareAfterBadge}" />
                  <img id="pc-compare-before" class="compare-layer compare-before" alt="${t.compareBeforeBadge}" />
                  <div class="compare-divider" aria-hidden="true">
                    <div class="compare-handle">${icons.compare}</div>
                  </div>
                  <span id="pc-compare-badge-before" class="compare-badge compare-badge-before" data-i18n="compareBeforeBadge">${t.compareBeforeBadge}</span>
                  <span id="pc-compare-badge-after" class="compare-badge compare-badge-after" data-i18n="compareAfterBadge">${t.compareAfterBadge}</span>
                </div>
                <img id="pc-preview-img" class="preview-image" alt="${t.viewPreview}" hidden />
              </div>

              <div id="pc-empty" class="empty-state" hidden>
                <h2 data-i18n="dropPromptTitle">${t.dropPromptTitle}</h2>
                <p data-i18n="dropPromptBody">${t.dropPromptBody}</p>
                <div class="empty-actions">
                  <button id="pc-empty-open" class="btn btn-primary" type="button">${icons.open}<span data-i18n="openImage">${t.openImage}</span></button>
                  <button id="pc-empty-demo" class="btn" type="button" data-i18n="loadDemo">${t.loadDemo}</button>
                </div>
              </div>
            </div>

            <div id="pc-compare-bar" class="compare-bar" hidden>
              <div class="compare-controls compare-controls-slider">
                <label for="pc-compare-slider" class="sr-only" data-i18n="compareSliderLabel">${t.compareSliderLabel}</label>
                <button id="pc-compare-0" class="btn btn-compact" type="button" data-i18n="compareBeforeBtn">${t.compareBeforeBtn}</button>
                <input id="pc-compare-slider" class="compare-range" type="range" min="0" max="100" value="50" aria-label="${t.compareSliderLabel}" />
                <span id="pc-compare-pct" class="compare-pct">50%</span>
                <button id="pc-compare-50" class="btn btn-compact" type="button" data-i18n="compareSplitBtn">${t.compareSplitBtn}</button>
                <button id="pc-compare-100" class="btn btn-compact" type="button" data-i18n="compareAfterBtn">${t.compareAfterBtn}</button>
              </div>
              <div class="compare-controls">
                <span id="pc-compare-notice"></span>
                <button id="pc-apply-sample-covers" class="btn btn-primary" type="button" hidden data-i18n="applySampleCovers">${t.applySampleCovers}</button>
              </div>
            </div>

            <div id="pc-preview-note" class="preview-note" hidden data-i18n="previewNotice">
              ${t.previewNotice}
            </div>

            <div id="pc-drop-overlay" class="drop-overlay" hidden>
              <div class="drop-overlay-card" data-i18n="dropOverlayText">${t.dropOverlayText}</div>
            </div>
          </section>

          <aside id="pc-inspector" class="inspector ${this.inspectorCollapsed ? 'is-collapsed' : ''}" aria-label="${t.inspectorTitle}">
            <div class="panel-section">
              <h2 class="panel-heading" data-i18n="coversHeading">${t.coversHeading}</h2>
              <p id="pc-no-covers" class="muted-note" data-i18n="noCoversYet">${t.noCoversYet}</p>
              <ul id="pc-cover-list" class="cover-list"></ul>
            </div>

            <div id="pc-selected-section" class="panel-section" hidden>
              <h2 class="panel-heading" data-i18n="selectedCoverHeading">${t.selectedCoverHeading}</h2>
              <form id="pc-selected-form" class="coord-form">
                <div class="coord-grid">
                  <div class="field">
                    <label for="pc-sel-x" data-i18n="labelX">${t.labelX}</label>
                    <input id="pc-sel-x" type="number" step="1" min="0" required />
                  </div>
                  <div class="field">
                    <label for="pc-sel-y" data-i18n="labelY">${t.labelY}</label>
                    <input id="pc-sel-y" type="number" step="1" min="0" required />
                  </div>
                  <div class="field">
                    <label for="pc-sel-w" data-i18n="labelW">${t.labelW}</label>
                    <input id="pc-sel-w" type="number" step="1" min="1" required />
                  </div>
                  <div class="field">
                    <label for="pc-sel-h" data-i18n="labelH">${t.labelH}</label>
                    <input id="pc-sel-h" type="number" step="1" min="1" required />
                  </div>
                </div>
                <div class="field">
                  <label for="pc-sel-color" data-i18n="labelColor">${t.labelColor}</label>
                  <select id="pc-sel-color">
                    <option value="black">${t.black}</option>
                    <option value="white">${t.white}</option>
                  </select>
                </div>
                <div class="form-actions">
                  <button id="pc-sel-apply" class="btn btn-primary" type="submit" data-i18n="applyCoords">${t.applyCoords}</button>
                  <button id="pc-sel-delete" class="btn btn-danger" type="button" data-i18n="deleteCover">${t.deleteCover}</button>
                </div>
              </form>
            </div>

            <div class="panel-section">
              <h2 class="panel-heading" data-i18n="addByCoordsHeading">${t.addByCoordsHeading}</h2>
              <form id="pc-add-form" class="coord-form">
                <div class="coord-grid">
                  <div class="field">
                    <label for="pc-add-x" data-i18n="labelX">${t.labelX}</label>
                    <input id="pc-add-x" type="number" step="1" value="100" required />
                  </div>
                  <div class="field">
                    <label for="pc-add-y" data-i18n="labelY">${t.labelY}</label>
                    <input id="pc-add-y" type="number" step="1" value="100" required />
                  </div>
                  <div class="field">
                    <label for="pc-add-w" data-i18n="labelW">${t.labelW}</label>
                    <input id="pc-add-w" type="number" step="1" min="1" value="240" required />
                  </div>
                  <div class="field">
                    <label for="pc-add-h" data-i18n="labelH">${t.labelH}</label>
                    <input id="pc-add-h" type="number" step="1" min="1" value="36" required />
                  </div>
                </div>
                <div class="field">
                  <label for="pc-add-color" data-i18n="labelColor">${t.labelColor}</label>
                  <select id="pc-add-color">
                    <option value="black">${t.black}</option>
                    <option value="white">${t.white}</option>
                  </select>
                </div>
                <button id="pc-add-submit" class="btn" type="submit" data-i18n="addCoverBtn">${t.addCoverBtn}</button>
              </form>
            </div>

            <div class="shortcuts-box">
              <strong data-i18n="shortcutsHeading">${t.shortcutsHeading}:</strong>
              <span data-i18n="shortcutsBody">${t.shortcutsBody}</span>
            </div>
          </aside>
        </main>
      </div>
    `;

    this.fileInput = this.q('#pc-file-input');
    this.alertBanner = this.q('#pc-alert');
    this.alertText = this.q('#pc-alert-text');
    this.liveRegion = this.q('#pc-live');
    this.stageViewport = this.q('#pc-viewport');
    this.canvasFrame = this.q('#pc-canvas-frame');
    this.editorCanvas = this.q('#pc-canvas');
    this.previewImage = this.q('#pc-preview-img');
    this.compareStage = this.q('#pc-compare-stage');
    this.compareBeforeImg = this.q('#pc-compare-before');
    this.compareAfterImg = this.q('#pc-compare-after');
    this.compareBar = this.q('#pc-compare-bar');
    this.compareSlider = this.q('#pc-compare-slider');
    this.comparePctEl = this.q('#pc-compare-pct');
    this.compareNoticeEl = this.q('#pc-compare-notice');
    this.btnApplySampleCovers = this.q('#pc-apply-sample-covers');
    this.previewNote = this.q('#pc-preview-note');
    this.emptyState = this.q('#pc-empty');
    this.dropOverlay = this.q('#pc-drop-overlay');
    this.viewPill = this.q('#pc-view-pill');
    this.viewPillText = this.q('#pc-view-pill-text');
    this.stageMeta = this.q('#pc-stage-meta');
    this.demoBanner = this.q('#pc-demo-banner');
    this.inspectorEl = this.q('#pc-inspector');
    this.coverListEl = this.q('#pc-cover-list');
    this.noCoversEl = this.q('#pc-no-covers');
    this.selectedSection = this.q('#pc-selected-section');

    this.selXInput = this.q('#pc-sel-x');
    this.selYInput = this.q('#pc-sel-y');
    this.selWInput = this.q('#pc-sel-w');
    this.selHInput = this.q('#pc-sel-h');
    this.selColorSelect = this.q('#pc-sel-color');

    this.addXInput = this.q('#pc-add-x');
    this.addYInput = this.q('#pc-add-y');
    this.addWInput = this.q('#pc-add-w');
    this.addHInput = this.q('#pc-add-h');
    this.addColorSelect = this.q('#pc-add-color');

    this.btnDemo = this.q('#pc-demo');
    this.btnClear = this.q('#pc-clear');
    this.btnUndo = this.q('#pc-undo');
    this.btnRedo = this.q('#pc-redo');
    this.btnToolDraw = this.q('#pc-tool-draw');
    this.btnToolMove = this.q('#pc-tool-move');
    this.btnColorBlack = this.q('#pc-color-black');
    this.btnColorWhite = this.q('#pc-color-white');
    this.btnZoomOut = this.q('#pc-zoom-out');
    this.btnZoomIn = this.q('#pc-zoom-in');
    this.btnZoomFit = this.q('#pc-zoom-fit');
    this.btnZoom100 = this.q('#pc-zoom-100');
    this.btnViewOriginal = this.q('#pc-view-original');
    this.btnViewCompare = this.q('#pc-view-compare');
    this.btnViewPreview = this.q('#pc-view-preview');
    this.btnExport = this.q('#pc-export');
    this.btnInspector = this.q('#pc-inspector-toggle');
    this.btnLangEn = this.q('#pc-lang-en');
    this.btnLangFr = this.q('#pc-lang-fr');
    this.btnLangAr = this.q('#pc-lang-ar');
  }

  private q<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing required element: ${selector}`);
    }
    return el;
  }

  private bindEvents(): void {
    this.q('#pc-open').addEventListener('click', () => this.fileInput.click());
    this.q('#pc-empty-open').addEventListener('click', () => this.fileInput.click());
    this.btnDemo.addEventListener('click', () => this.loadDemoImage());
    this.q('#pc-empty-demo').addEventListener('click', () => this.loadDemoImage());
    this.btnClear.addEventListener('click', () => this.clearImage());

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (file) {
        void this.loadUserFile(file);
      }
    });

    this.q('#pc-alert-close').addEventListener('click', () => this.hideAlert());
    this.q('#pc-demo-dismiss').addEventListener('click', () => {
      this.demoHintDismissed = true;
      this.demoBanner.hidden = true;
    });
    this.q('#pc-demo-compare-btn').addEventListener('click', () => {
      if (this.source) {
        this.setViewMode('compare');
      }
    });

    this.btnToolDraw.addEventListener('click', () => this.setToolMode('draw'));
    this.btnToolMove.addEventListener('click', () => this.setToolMode('move'));
    this.btnColorBlack.addEventListener('click', () => this.setActiveColor('black'));
    this.btnColorWhite.addEventListener('click', () => this.setActiveColor('white'));

    this.btnUndo.addEventListener('click', () => this.performUndo());
    this.btnRedo.addEventListener('click', () => this.performRedo());

    this.btnZoomOut.addEventListener('click', () => this.stepZoom(-1));
    this.btnZoomIn.addEventListener('click', () => this.stepZoom(1));
    this.btnZoomFit.addEventListener('click', () => {
      this.zoomMode = 'fit';
      this.applyFitZoom();
    });
    this.btnZoom100.addEventListener('click', () => this.setManualZoom(1));

    this.btnViewOriginal.addEventListener('click', () => this.setViewMode('editor'));
    this.btnViewCompare.addEventListener('click', () => this.setViewMode('compare'));
    this.btnViewPreview.addEventListener('click', () => this.setViewMode('preview'));

    this.compareSlider.addEventListener('input', () => {
      this.setCompareSplit(Number(this.compareSlider.value));
    });
    this.q('#pc-compare-0').addEventListener('click', () => this.setCompareSplit(0));
    this.q('#pc-compare-50').addEventListener('click', () => this.setCompareSplit(50));
    this.q('#pc-compare-100').addEventListener('click', () => this.setCompareSplit(100));
    this.btnApplySampleCovers.addEventListener('click', () => this.applySampleDemoCovers());

    this.compareStage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.comparePointerId = e.pointerId;
      this.compareStage.setPointerCapture(e.pointerId);
      this.updateCompareSplitFromClientX(e.clientX);
    });
    this.compareStage.addEventListener('pointermove', (e) => {
      if (this.comparePointerId !== e.pointerId) return;
      this.updateCompareSplitFromClientX(e.clientX);
    });
    const endCompareDrag = (e: PointerEvent) => {
      if (this.comparePointerId !== e.pointerId) return;
      if (this.compareStage.hasPointerCapture(e.pointerId)) {
        this.compareStage.releasePointerCapture(e.pointerId);
      }
      this.comparePointerId = null;
    };
    this.compareStage.addEventListener('pointerup', endCompareDrag);
    this.compareStage.addEventListener('pointercancel', endCompareDrag);

    this.btnInspector.addEventListener('click', () => {
      this.inspectorCollapsed = !this.inspectorCollapsed;
      this.inspectorEl.classList.toggle('is-collapsed', this.inspectorCollapsed);
      this.btnInspector.setAttribute('aria-expanded', String(!this.inspectorCollapsed));
      if (this.zoomMode === 'fit' && this.source) {
        requestAnimationFrame(() => this.applyFitZoom());
      }
    });

    this.btnLangEn.addEventListener('click', () => this.setLanguage('en'));
    this.btnLangFr.addEventListener('click', () => this.setLanguage('fr'));
    this.btnLangAr.addEventListener('click', () => this.setLanguage('ar'));

    this.btnExport.addEventListener('click', () => {
      void this.downloadRedactedPng();
    });

    // Selected cover coordinate form
    this.q('#pc-selected-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.applySelectedCoordinateForm();
    });
    this.q('#pc-sel-delete').addEventListener('click', () => {
      const selectedId = this.history.getState().selectedId;
      if (selectedId) {
        this.history.deleteRect(selectedId);
        this.onRectsChanged();
      }
    });

    // Add cover coordinate form
    this.q('#pc-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitAddCoordinateForm();
    });

    // Pointer interactions on editor canvas (mouse + touch)
    this.editorCanvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.editorCanvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.editorCanvas.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    this.editorCanvas.addEventListener('pointercancel', (e) => this.handlePointerCancel(e));

    // Wheel zoom with Ctrl/Meta
    this.stageViewport.addEventListener(
      'wheel',
      (e) => {
        if ((e.ctrlKey || e.metaKey) && this.source) {
          e.preventDefault();
          this.stepZoom(e.deltaY < 0 ? 1 : -1);
        }
      },
      { passive: false },
    );

    // Canvas keyboard navigation & arrow-key nudging/resizing
    this.editorCanvas.addEventListener('keydown', (e) => this.handleCanvasKeyDown(e));

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => this.handleGlobalKeyDown(e));

    // Deliberate paste listener (never probes clipboard proactively)
    window.addEventListener('paste', (e) => this.handlePaste(e));

    // Drag & drop
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      if (!this.hasFileTransfer(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth += 1;
      this.dropOverlay.hidden = false;
    });
    window.addEventListener('dragover', (e) => {
      if (!this.hasFileTransfer(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    window.addEventListener('dragleave', (e) => {
      if (!this.hasFileTransfer(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        this.dropOverlay.hidden = true;
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      this.dropOverlay.hidden = true;
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void this.loadUserFile(file);
      }
    });

    window.addEventListener('resize', () => {
      if (this.zoomMode === 'fit' && this.source) {
        this.applyFitZoom();
      }
    });
  }

  private hasFileTransfer(dt: DataTransfer | null): boolean {
    if (!dt) return false;
    return Array.from(dt.types).includes('Files');
  }

  private handlePaste(e: ClipboardEvent): void {
    const items = e.clipboardData?.items;
    const files = e.clipboardData?.files;

    let imageFile: File | null = null;
    if (files && files.length > 0) {
      for (const f of Array.from(files)) {
        if (f.type.startsWith('image/') || f.size > 0) {
          imageFile = f;
          break;
        }
      }
    }
    if (!imageFile && items) {
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            imageFile = f;
            break;
          }
        }
      }
    }

    if (!imageFile) {
      return;
    }

    // Avoid hijacking text paste inside inputs when no image is present;
    // when an image is pasted, handle it deliberately.
    e.preventDefault();
    void this.loadUserFile(imageFile);
  }

  private setLanguage(lang: Language): void {
    if (this.lang === lang) return;
    this.lang = lang;
    this.applyTranslations();
    this.syncUI();
  }

  private applyTranslations(): void {
    const t = this.t();
    document.documentElement.lang = this.lang;
    document.documentElement.dir = t.dir;
    this.alertText.textContent = this.activeAlert?.(t) ?? '';
    this.liveRegion.textContent = this.lastAnnouncement?.(t) ?? '';

    this.root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n as keyof typeof t;
      const val = t[key];
      if (typeof val === 'string') {
        el.textContent = val;
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
      const key = el.dataset.i18nAria as keyof typeof t;
      const val = t[key];
      if (typeof val === 'string') {
        el.setAttribute('aria-label', val);
      }
    });

    this.btnUndo.setAttribute('aria-label', t.undo);
    this.btnRedo.setAttribute('aria-label', t.redo);
    this.btnZoomOut.setAttribute('aria-label', t.zoomOut);
    this.btnZoomIn.setAttribute('aria-label', t.zoomIn);
    this.btnZoom100.textContent = t.zoomActual;
    this.editorCanvas.setAttribute('aria-label', t.canvasAriaLabel);
    this.previewImage.alt = t.viewPreview;
    this.compareBeforeImg.alt = t.compareBeforeBadge;
    this.compareAfterImg.alt = t.compareAfterBadge;
    this.compareSlider.setAttribute('aria-label', t.compareSliderLabel);
    this.inspectorEl.setAttribute('aria-label', t.inspectorTitle);

    this.selColorSelect.options[0]!.textContent = t.black;
    this.selColorSelect.options[1]!.textContent = t.white;
    this.addColorSelect.options[0]!.textContent = t.black;
    this.addColorSelect.options[1]!.textContent = t.white;
  }

  private showAlert(message: LocalizedMessage): void {
    this.activeAlert = message;
    this.alertText.textContent = message(this.t());
    this.alertBanner.hidden = false;
  }

  private hideAlert(): void {
    this.activeAlert = null;
    this.alertBanner.hidden = true;
    this.alertText.textContent = '';
  }

  private announce(message: LocalizedMessage): void {
    this.lastAnnouncement = message;
    this.liveRegion.textContent = message(this.t());
  }

  private releasePreviewUrl(): void {
    if (this.previewObjectUrl) {
      this.urlRegistry.revoke(this.previewObjectUrl);
      this.previewObjectUrl = null;
    }
    this.previewImage.removeAttribute('src');
    this.activePreviewMeta = null;
  }

  private releaseCompareUrls(): void {
    if (this.compareBeforeUrl) {
      this.urlRegistry.revoke(this.compareBeforeUrl);
      this.compareBeforeUrl = null;
    }
    if (this.compareAfterUrl) {
      this.urlRegistry.revoke(this.compareAfterUrl);
      this.compareAfterUrl = null;
    }
    this.compareBeforeImg.removeAttribute('src');
    this.compareAfterImg.removeAttribute('src');
    this.activeCompareMeta = null;
  }

  private releaseSourceCanvas(): void {
    if (this.sourceCanvas) {
      this.sourceCanvas.width = 0;
      this.sourceCanvas.height = 0;
      this.sourceCanvas = null;
    }
  }

  private resetImageState(): void {
    this.pendingLoad = null;
    this.lastAnnouncement = null;
    this.liveRegion.textContent = '';
    this.previewGenerationToken += 1;
    this.compareGenerationToken += 1;
    this.comparePointerId = null;
    this.dragSession = null;
    this.history.reset();
    this.releasePreviewUrl();
    this.releaseCompareUrls();
    this.releaseSourceCanvas();
    this.urlRegistry.revokeAll();
    this.source = null;
  }

  private installLoadedSource(loaded: LoadedImageSource): void {
    this.resetImageState();
    this.hideAlert();

    const canvas = document.createElement('canvas');
    canvas.width = loaded.width;
    canvas.height = loaded.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(loaded.sourceRgba), loaded.width, loaded.height),
        0,
        0,
      );
    }

    this.source = loaded;
    this.sourceCanvas = canvas;
    this.viewMode = 'editor';
    this.zoomMode = 'fit';
    this.applyFitZoom();
    this.syncUI();
  }

  public loadDemoImage(): void {
    this.demoHintDismissed = false;
    const demo = generateSyntheticDemoSource();
    this.installLoadedSource(demo);
  }

  public async loadUserFile(file: Blob): Promise<void> {
    // The browser may finish decoding out of order, even after Clear.
    const request = Symbol();
    this.pendingLoad = request;
    this.btnClear.disabled = false;
    let loaded: LoadedImageSource;
    try {
      loaded = await loadImageFileInMemory(file, this.urlRegistry);
    } catch (err) {
      if (this.pendingLoad !== request) return;
      this.pendingLoad = null;
      this.btnClear.disabled = !this.source;
      if (err instanceof ImageLoadError) {
        const { code, details } = err.validation;
        this.showAlert((t) => t.errorMessages[code](details));
      } else {
        this.showAlert((t) => t.errorMessages.UNREADABLE_IMAGE());
      }
      return;
    }
    if (this.pendingLoad === request) this.installLoadedSource(loaded);
  }

  public clearImage(): void {
    this.resetImageState();
    this.hideAlert();
    this.viewMode = 'editor';
    this.syncUI();
    this.announce((t) => t.imageCleared);
  }

  private setToolMode(mode: 'draw' | 'move'): void {
    this.toolMode = mode;
    this.syncUI();
  }

  private setActiveColor(color: CoverColor): void {
    this.activeColor = color;
    this.addColorSelect.value = color;
    const selectedId = this.history.getState().selectedId;
    if (selectedId && this.toolMode === 'move') {
      this.history.setRectColor(selectedId, color);
      this.onRectsChanged();
    } else {
      this.syncUI();
    }
  }

  private performUndo(): void {
    if (this.history.undo()) {
      this.onRectsChanged();
    }
  }

  private performRedo(): void {
    if (this.history.redo()) {
      this.onRectsChanged();
    }
  }

  private stepZoom(direction: -1 | 1): void {
    if (!this.source) return;
    if (direction > 0) {
      const next = ZOOM_STEPS.find((z) => z > this.zoomScale + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]!;
      this.setManualZoom(next);
    } else {
      const reversed = [...ZOOM_STEPS].reverse();
      const prev = reversed.find((z) => z < this.zoomScale - 0.01) ?? ZOOM_STEPS[0]!;
      this.setManualZoom(prev);
    }
  }

  private setManualZoom(scale: number): void {
    this.zoomMode = 'manual';
    this.zoomScale = Math.max(0.1, Math.min(4, scale));
    this.syncUI();
  }

  private applyFitZoom(): void {
    if (!this.source) return;
    const rect = this.stageViewport.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.zoomScale = computeFitZoom(this.source.width, this.source.height, rect.width, rect.height, 44);
    } else {
      this.zoomScale = 1;
    }
    this.syncUI();
  }

  private setViewMode(mode: ViewMode): void {
    if (!this.source && mode !== 'editor') return;
    this.viewMode = mode;
    if (mode === 'preview') {
      this.releaseCompareUrls();
      void this.refreshExportPreview();
    } else if (mode === 'compare') {
      this.releasePreviewUrl();
      void this.refreshCompareView();
    } else {
      this.releasePreviewUrl();
      this.releaseCompareUrls();
    }
    this.syncUI();
  }

  private setCompareSplit(pct: number): void {
    const clamped = Math.round(Math.max(0, Math.min(100, pct)));
    this.compareSplitPct = clamped;
    this.compareStage.style.setProperty('--split', `${clamped}%`);
    this.compareSlider.value = String(clamped);
    this.comparePctEl.textContent = `${clamped}%`;
  }

  private updateCompareSplitFromClientX(clientX: number): void {
    const rect = this.compareStage.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    this.setCompareSplit(pct);
  }

  private applySampleDemoCovers(): void {
    if (!this.source || !this.source.isDemo) return;
    const nextRects: CoverRect[] = DEMO_SAMPLE_COVERS.map((preset) => ({
      ...preset,
      id: this.history.createRectId(),
    }));
    this.history.commit(nextRects, nextRects[0]?.id ?? null);
    this.setViewMode('editor');
    this.announce((t) => t.sampleAppliedSuccess);
  }

  private async refreshCompareView(): Promise<void> {
    if (!this.source) return;
    const token = ++this.compareGenerationToken;
    const currentRects = this.history.getState().rects;
    const usingSamples = currentRects.length === 0 && this.source.isDemo;
    const targetRects: readonly CoverRect[] = usingSamples
      ? DEMO_SAMPLE_COVERS.map((preset, i) => ({ ...preset, id: `sample-${i}` }))
      : currentRects;

    const [beforeResult, afterResult] = await Promise.all([
      exportRedactedPng(this.source, []),
      exportRedactedPng(this.source, targetRects),
    ]);

    if (token !== this.compareGenerationToken || this.viewMode !== 'compare' || !this.source) {
      return;
    }

    const prevBefore = this.compareBeforeUrl;
    const prevAfter = this.compareAfterUrl;
    const nextBefore = this.urlRegistry.create(beforeResult.blob);
    const nextAfter = this.urlRegistry.create(afterResult.blob);

    this.compareBeforeUrl = nextBefore;
    this.compareAfterUrl = nextAfter;
    this.activeCompareMeta = {
      width: afterResult.width,
      height: afterResult.height,
      coverCount: afterResult.coverCount,
      isSample: usingSamples,
    };
    this.compareBeforeImg.src = nextBefore;
    this.compareAfterImg.src = nextAfter;

    if (prevBefore) this.urlRegistry.revoke(prevBefore);
    if (prevAfter) this.urlRegistry.revoke(prevAfter);
    this.syncUI();
  }

  private async refreshExportPreview(): Promise<void> {
    if (!this.source) return;
    const token = ++this.previewGenerationToken;
    const rects = this.history.getState().rects;
    const result = await exportRedactedPng(this.source, rects);
    if (token !== this.previewGenerationToken || this.viewMode !== 'preview' || !this.source) {
      return;
    }

    const oldUrl = this.previewObjectUrl;
    const nextUrl = this.urlRegistry.create(result.blob);
    this.previewObjectUrl = nextUrl;
    this.activePreviewMeta = {
      width: result.width,
      height: result.height,
      coverCount: result.coverCount,
    };
    this.previewImage.src = nextUrl;
    if (oldUrl) {
      this.urlRegistry.revoke(oldUrl);
    }
    this.syncUI();
  }

  private async downloadRedactedPng(): Promise<void> {
    if (!this.source) return;
    const source = this.source;
    const { rects } = this.history.getState();
    const result = await exportRedactedPng(source, rects);
    // Never download a previous image or a version missing newer covers.
    if (this.source !== source) return;
    if (this.history.getState().rects !== rects) {
      this.showAlert(coversChangedAlert);
      return;
    }
    const url = this.urlRegistry.create(result.blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = GENERIC_EXPORT_FILENAME;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (this.activeAlert === coversChangedAlert) this.hideAlert();
      this.announce((t) => t.exportSuccess);
    } finally {
      setTimeout(() => this.urlRegistry.revoke(url), 1000);
    }
  }

  private onRectsChanged(): void {
    if (this.viewMode === 'preview') {
      void this.refreshExportPreview();
    } else if (this.viewMode === 'compare') {
      void this.refreshCompareView();
    }
    this.syncUI();
  }

  private applySelectedCoordinateForm(): void {
    if (!this.source) return;
    const selectedId = this.history.getState().selectedId;
    if (!selectedId) return;

    const x = Number(this.selXInput.value);
    const y = Number(this.selYInput.value);
    const w = Number(this.selWInput.value);
    const h = Number(this.selHInput.value);
    const color = this.selColorSelect.value === 'white' ? 'white' : 'black';

    const sanitized = sanitizeCoordinateInput(
      x,
      y,
      w,
      h,
      color,
      selectedId,
      this.source.width,
      this.source.height,
    );
    if (!sanitized) {
      this.showAlert((t) => t.invalidCoordsError);
      return;
    }
    this.hideAlert();
    this.activeColor = color;
    this.history.updateRect(sanitized);
    this.onRectsChanged();
  }

  private submitAddCoordinateForm(): void {
    if (!this.source) return;
    const x = Number(this.addXInput.value);
    const y = Number(this.addYInput.value);
    const w = Number(this.addWInput.value);
    const h = Number(this.addHInput.value);
    const color = this.addColorSelect.value === 'white' ? 'white' : 'black';

    const sanitized = sanitizeCoordinateInput(
      x,
      y,
      w,
      h,
      color,
      'temp',
      this.source.width,
      this.source.height,
    );
    if (!sanitized) {
      this.showAlert((t) => t.invalidCoordsError);
      return;
    }
    this.hideAlert();
    this.activeColor = color;
    this.history.addRect({
      x: sanitized.x,
      y: sanitized.y,
      width: sanitized.width,
      height: sanitized.height,
      color: sanitized.color,
    });
    if (this.viewMode === 'preview' || this.viewMode === 'compare') {
      this.viewMode = 'editor';
      this.releasePreviewUrl();
      this.releaseCompareUrls();
    }
    this.syncUI();
  }

  private getCanvasPoint(clientX: number, clientY: number): Point {
    if (!this.source) return { x: 0, y: 0 };
    const rect = this.editorCanvas.getBoundingClientRect();
    return clientToImagePoint(clientX, clientY, rect, this.source.width, this.source.height);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.source || this.viewMode !== 'editor') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    this.editorCanvas.focus({ preventScroll: true });
    this.editorCanvas.setPointerCapture(e.pointerId);

    const point = this.getCanvasPoint(e.clientX, e.clientY);
    const { rects, selectedId } = this.history.getState();

    // Check active selection resize handles first
    if (selectedId) {
      const selected = rects.find((r) => r.id === selectedId);
      if (selected) {
        const hitHandle = hitTestHandle(point, selected, this.zoomScale, e.pointerType === 'touch' ? 20 : 14);
        if (hitHandle) {
          this.dragSession = {
            kind: 'resize',
            originRect: selected,
            handle: hitHandle.id,
            currentRect: selected,
            pointerId: e.pointerId,
          };
          this.renderEditorCanvas();
          return;
        }
      }
    }

    // In Move mode, hitting an existing rectangle selects and drags it
    if (this.toolMode === 'move') {
      const hitRect = hitTestRect(point, rects);
      if (hitRect) {
        this.history.select(hitRect.id);
        this.dragSession = {
          kind: 'move',
          originRect: hitRect,
          startPoint: point,
          currentRect: hitRect,
          pointerId: e.pointerId,
        };
        this.syncUI();
        return;
      }
      this.history.select(null);
      this.syncUI();
      return;
    }

    // In Draw mode, start drawing a new cover (even overlapping existing covers)
    this.dragSession = {
      kind: 'draw',
      startPoint: point,
      currentPoint: point,
      pointerId: e.pointerId,
    };
    this.renderEditorCanvas();
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.source || this.viewMode !== 'editor') return;
    const point = this.getCanvasPoint(e.clientX, e.clientY);

    if (!this.dragSession) {
      this.updateHoverCursor(point);
      return;
    }
    if (e.pointerId !== this.dragSession.pointerId) return;

    if (this.dragSession.kind === 'draw') {
      this.dragSession = { ...this.dragSession, currentPoint: point };
    } else if (this.dragSession.kind === 'move') {
      const dx = point.x - this.dragSession.startPoint.x;
      const dy = point.y - this.dragSession.startPoint.y;
      const moved = clampMovedRect(
        this.dragSession.originRect,
        dx,
        dy,
        this.source.width,
        this.source.height,
      );
      this.dragSession = { ...this.dragSession, currentRect: moved };
    } else if (this.dragSession.kind === 'resize') {
      const resized = resizeRectWithHandle(
        this.dragSession.originRect,
        this.dragSession.handle,
        point,
        this.source.width,
        this.source.height,
      );
      this.dragSession = { ...this.dragSession, currentRect: resized };
    }

    this.renderEditorCanvas();
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.dragSession || e.pointerId !== this.dragSession.pointerId || !this.source) {
      return;
    }
    if (this.editorCanvas.hasPointerCapture(e.pointerId)) {
      this.editorCanvas.releasePointerCapture(e.pointerId);
    }

    const session = this.dragSession;
    const endPoint = this.getCanvasPoint(e.clientX, e.clientY);
    this.dragSession = null;

    if (session.kind === 'draw') {
      const pixelRect = buildClippedRectFromDrag(
        session.startPoint,
        endPoint,
        this.source.width,
        this.source.height,
      );
      // Require meaningful drag (>= 3 display px in at least one dimension) to avoid accidental click specks
      const screenDx = Math.abs(endPoint.x - session.startPoint.x) * this.zoomScale;
      const screenDy = Math.abs(endPoint.y - session.startPoint.y) * this.zoomScale;
      if (pixelRect && (screenDx >= 3 || screenDy >= 3)) {
        this.history.addRect({
          ...pixelRect,
          color: this.activeColor,
        });
      } else {
        // Short click in Draw mode selects/deselects existing cover without creating a speck
        const hitRect = hitTestRect(endPoint, this.history.getState().rects);
        this.history.select(hitRect ? hitRect.id : null);
      }
    } else if (session.kind === 'move' || session.kind === 'resize') {
      const finalRect = session.currentRect;
      const orig = session.originRect;
      if (
        finalRect.x !== orig.x ||
        finalRect.y !== orig.y ||
        finalRect.width !== orig.width ||
        finalRect.height !== orig.height
      ) {
        this.history.updateRect(finalRect);
      }
    }

    this.syncUI();
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (this.dragSession && e.pointerId === this.dragSession.pointerId) {
      this.dragSession = null;
      this.syncUI();
    }
  }

  private updateHoverCursor(point: Point): void {
    const { rects, selectedId } = this.history.getState();
    if (selectedId) {
      const selected = rects.find((r) => r.id === selectedId);
      if (selected) {
        const handle = hitTestHandle(point, selected, this.zoomScale);
        if (handle) {
          this.editorCanvas.style.cursor = handle.cursor;
          return;
        }
      }
    }
    const over = hitTestRect(point, rects);
    if (this.toolMode === 'move') {
      this.editorCanvas.style.cursor = over ? 'move' : 'default';
    } else {
      this.editorCanvas.style.cursor = 'crosshair';
    }
  }

  private handleCanvasKeyDown(e: KeyboardEvent): void {
    if (!this.source || this.viewMode !== 'editor') return;

    const { rects, selectedId } = this.history.getState();

    // Cycle selected cover with [ or ]
    if (e.key === '[' || e.key === ']') {
      if (rects.length === 0) return;
      e.preventDefault();
      const idx = rects.findIndex((r) => r.id === selectedId);
      const delta = e.key === ']' ? 1 : -1;
      const nextIdx =
        idx === -1 ? (delta > 0 ? 0 : rects.length - 1) : (idx + delta + rects.length) % rects.length;
      const target = rects[nextIdx]!;
      this.history.select(target.id);
      this.syncUI();
      this.announce((t) =>
        t.coverSummary(
          nextIdx + 1,
          target.color === 'black' ? t.black : t.white,
          target.x,
          target.y,
          target.width,
          target.height,
        ),
      );
      return;
    }

    if (e.key === 'Escape') {
      if (this.dragSession) {
        this.dragSession = null;
      } else {
        this.history.select(null);
      }
      this.syncUI();
      return;
    }

    if (!selectedId) return;
    const selected = rects.find((r) => r.id === selectedId);
    if (!selected) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.history.deleteRect(selectedId);
      this.onRectsChanged();
      return;
    }

    const step = e.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    if (e.altKey) {
      // Resize width / height while staying inside image bounds
      const nextW = Math.max(1, Math.min(this.source.width - selected.x, selected.width + dx));
      const nextH = Math.max(1, Math.min(this.source.height - selected.y, selected.height + dy));
      if (nextW !== selected.width || nextH !== selected.height) {
        this.history.updateRect({ ...selected, width: nextW, height: nextH });
        this.onRectsChanged();
      }
    } else {
      const moved = clampMovedRect(selected, dx, dy, this.source.width, this.source.height);
      if (moved.x !== selected.x || moved.y !== selected.y) {
        this.history.updateRect(moved);
        this.onRectsChanged();
      }
    }
  }

  private handleGlobalKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const inEditableField =
      target !== null &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    const mod = e.ctrlKey || e.metaKey;

    if (inEditableField) {
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void this.downloadRedactedPng();
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        this.performRedo();
      } else {
        this.performUndo();
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.performRedo();
      return;
    }

    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void this.downloadRedactedPng();
      return;
    }

    if (e.key === 'd' || e.key === 'D') {
      this.setToolMode('draw');
    } else if (e.key === 'v' || e.key === 'V') {
      this.setToolMode('move');
    } else if (e.key === 'b' || e.key === 'B') {
      this.setActiveColor('black');
    } else if (e.key === 'w' || e.key === 'W') {
      this.setActiveColor('white');
    } else if (e.key === 'p' || e.key === 'P') {
      if (this.source) {
        this.setViewMode(this.viewMode === 'editor' ? 'preview' : 'editor');
      }
    } else if (e.key === '=' || e.key === '+') {
      this.stepZoom(1);
    } else if (e.key === '-') {
      this.stepZoom(-1);
    } else if (e.key === '0') {
      this.zoomMode = 'fit';
      this.applyFitZoom();
    } else if (e.key === '1') {
      this.setManualZoom(1);
    }
  }

  private syncUI(): void {
    const t = this.t();
    const hasImage = this.source !== null;
    const { rects, selectedId } = this.history.getState();

    // Toolbar controls
    this.btnClear.disabled = !hasImage && !this.pendingLoad;
    this.btnExport.disabled = !hasImage;
    this.btnUndo.disabled = !this.history.canUndo();
    this.btnRedo.disabled = !this.history.canRedo();
    this.btnZoomOut.disabled = !hasImage;
    this.btnZoomIn.disabled = !hasImage;
    this.btnZoomFit.disabled = !hasImage;
    this.btnZoom100.disabled = !hasImage;
    this.btnViewOriginal.disabled = !hasImage;
    this.btnViewCompare.disabled = !hasImage;
    this.btnViewPreview.disabled = !hasImage;

    this.btnToolDraw.setAttribute('aria-pressed', String(this.toolMode === 'draw'));
    this.btnToolMove.setAttribute('aria-pressed', String(this.toolMode === 'move'));
    this.btnColorBlack.setAttribute('aria-pressed', String(this.activeColor === 'black'));
    this.btnColorWhite.setAttribute('aria-pressed', String(this.activeColor === 'white'));
    this.btnLangEn.setAttribute('aria-pressed', String(this.lang === 'en'));
    this.btnLangFr.setAttribute('aria-pressed', String(this.lang === 'fr'));
    this.btnLangAr.setAttribute('aria-pressed', String(this.lang === 'ar'));

    const zoomPct = Math.round(this.zoomScale * 100);
    this.btnZoomFit.textContent = `${t.zoomFit} (${zoomPct}%)`;
    this.btnZoomFit.setAttribute('aria-pressed', String(this.zoomMode === 'fit'));
    this.btnZoom100.setAttribute(
      'aria-pressed',
      String(this.zoomMode === 'manual' && Math.abs(this.zoomScale - 1) < 0.001),
    );

    this.btnViewOriginal.setAttribute('aria-pressed', String(this.viewMode === 'editor'));
    this.btnViewCompare.setAttribute('aria-pressed', String(this.viewMode === 'compare'));
    this.btnViewPreview.setAttribute('aria-pressed', String(this.viewMode === 'preview'));

    // Empty state & stage views
    this.canvasFrame.hidden = !hasImage;
    this.emptyState.hidden = hasImage;
    this.demoBanner.hidden = !(
      hasImage &&
      this.viewMode === 'editor' &&
      this.source?.isDemo &&
      !this.demoHintDismissed
    );
    this.compareBar.hidden = !(hasImage && this.viewMode === 'compare');
    this.previewNote.hidden = !(hasImage && this.viewMode === 'preview');

    this.viewPill.classList.toggle('is-preview', this.viewMode === 'preview');
    this.viewPill.classList.toggle('is-compare', this.viewMode === 'compare');
    this.viewPillText.textContent =
      this.viewMode === 'preview'
        ? t.previewViewBadge
        : this.viewMode === 'compare'
          ? t.compareViewBadge
          : t.originalViewBadge;

    if (this.source) {
      if (this.viewMode === 'preview') {
        const meta = this.activePreviewMeta ?? {
          width: this.source.width,
          height: this.source.height,
          coverCount: rects.length,
        };
        this.stageMeta.textContent = t.previewMetaStatus(meta.width, meta.height, meta.coverCount);
      } else if (this.viewMode === 'compare') {
        const usingSamples = rects.length === 0 && this.source.isDemo;
        const meta = this.activeCompareMeta ?? {
          width: this.source.width,
          height: this.source.height,
          coverCount: usingSamples ? DEMO_SAMPLE_COVERS.length : rects.length,
          isSample: usingSamples,
        };
        this.stageMeta.textContent = t.compareMetaStatus(
          meta.width,
          meta.height,
          meta.coverCount,
          meta.isSample,
        );
        this.compareNoticeEl.textContent = meta.isSample
          ? t.compareSampleNotice
          : t.compareActiveNotice;
        this.btnApplySampleCovers.hidden = !meta.isSample;
        this.setCompareSplit(this.compareSplitPct);
      } else {
        this.stageMeta.textContent = t.statusSummary(
          this.source.width,
          this.source.height,
          this.source.isDemo ? t.demoFormat : this.source.formatLabel,
          rects.length,
          zoomPct,
        );
      }

      const cssW = Math.max(1, Math.round(this.source.width * this.zoomScale));
      const cssH = Math.max(1, Math.round(this.source.height * this.zoomScale));

      this.canvasFrame.classList.toggle('is-preview-frame', this.viewMode === 'preview');
      this.canvasFrame.classList.toggle('is-compare-frame', this.viewMode === 'compare');

      if (this.viewMode === 'editor') {
        this.editorCanvas.hidden = false;
        this.compareStage.hidden = true;
        this.previewImage.hidden = true;
        this.renderEditorCanvas(cssW, cssH);
      } else if (this.viewMode === 'compare') {
        this.editorCanvas.hidden = true;
        this.compareStage.hidden = false;
        this.previewImage.hidden = true;
        this.compareStage.style.width = `${cssW}px`;
        this.compareStage.style.height = `${cssH}px`;
      } else {
        this.editorCanvas.hidden = true;
        this.compareStage.hidden = true;
        this.previewImage.hidden = false;
        this.previewImage.style.width = `${cssW}px`;
        this.previewImage.style.height = `${cssH}px`;
      }
    } else {
      this.stageMeta.textContent = '';
    }

    // Inspector cover list
    this.renderCoverList(rects, selectedId);

    // Selected cover form
    const selected = rects.find((r) => r.id === selectedId) ?? null;
    if (selected && hasImage) {
      this.selectedSection.hidden = false;
      this.selXInput.value = String(selected.x);
      this.selYInput.value = String(selected.y);
      this.selWInput.value = String(selected.width);
      this.selHInput.value = String(selected.height);
      this.selColorSelect.value = selected.color;
    } else {
      this.selectedSection.hidden = true;
    }

    if (this.source) {
      this.selXInput.max = String(Math.max(0, this.source.width - 1));
      this.selYInput.max = String(Math.max(0, this.source.height - 1));
      this.selWInput.max = String(this.source.width);
      this.selHInput.max = String(this.source.height);
    }
  }

  private renderCoverList(rects: readonly CoverRect[], selectedId: string | null): void {
    const t = this.t();
    this.noCoversEl.hidden = rects.length > 0;
    this.coverListEl.innerHTML = '';

    rects.forEach((rect, index) => {
      const li = document.createElement('li');
      li.className = 'cover-item';

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'cover-select-btn';
      selectBtn.setAttribute('aria-label', t.selectCoverLabel(index + 1));
      if (rect.id === selectedId) {
        selectBtn.setAttribute('aria-current', 'true');
      }

      const swatch = document.createElement('span');
      swatch.className = `swatch ${rect.color === 'white' ? 'swatch-white' : 'swatch-black'}`;
      swatch.setAttribute('aria-hidden', 'true');

      const labelSpan = document.createElement('span');
      const colorText = rect.color === 'white' ? t.white : t.black;
      labelSpan.style.direction = 'ltr';
      labelSpan.style.unicodeBidi = 'isolate';
      labelSpan.textContent = t.coverSummary(
        index + 1,
        colorText,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
      );

      selectBtn.append(swatch, labelSpan);
      selectBtn.addEventListener('click', () => {
        this.history.select(rect.id);
        if (this.viewMode !== 'editor') {
          this.setViewMode('editor');
        } else {
          this.syncUI();
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-compact btn-danger';
      delBtn.setAttribute('aria-label', `${t.deleteCover} #${index + 1}`);
      delBtn.innerHTML = icons.trash;
      delBtn.addEventListener('click', () => {
        this.history.deleteRect(rect.id);
        this.onRectsChanged();
      });

      li.append(selectBtn, delBtn);
      this.coverListEl.appendChild(li);
    });
  }

  private renderEditorCanvas(explicitCssW?: number, explicitCssH?: number): void {
    if (!this.source || !this.sourceCanvas) return;

    const cssW = explicitCssW ?? Math.max(1, Math.round(this.source.width * this.zoomScale));
    const cssH = explicitCssH ?? Math.max(1, Math.round(this.source.height * this.zoomScale));
    const dpr = window.devicePixelRatio || 1;

    this.editorCanvas.style.width = `${cssW}px`;
    this.editorCanvas.style.height = `${cssH}px`;

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (this.editorCanvas.width !== targetW || this.editorCanvas.height !== targetH) {
      this.editorCanvas.width = targetW;
      this.editorCanvas.height = targetH;
    }

    const ctx = this.editorCanvas.getContext('2d');
    if (!ctx) return;

    ctx.direction = 'ltr';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Draw image scaled to cssW x cssH
    ctx.imageSmoothingEnabled = this.zoomScale <= 1.25;
    ctx.drawImage(this.sourceCanvas, 0, 0, cssW, cssH);

    const scaleX = cssW / this.source.width;
    const scaleY = cssH / this.source.height;
    const { rects, selectedId } = this.history.getState();

    // Merge live move/resize rect into display list
    const renderedRects = rects.map((r) => {
      if (
        this.dragSession &&
        (this.dragSession.kind === 'move' || this.dragSession.kind === 'resize') &&
        this.dragSession.originRect.id === r.id
      ) {
        return this.dragSession.currentRect;
      }
      return r;
    });

    // Draw opaque rectangles
    for (const rect of renderedRects) {
      const rx = rect.x * scaleX;
      const ry = rect.y * scaleY;
      const rw = rect.width * scaleX;
      const rh = rect.height * scaleY;

      ctx.fillStyle = rect.color === 'white' ? '#ffffff' : '#000000';
      ctx.fillRect(rx, ry, rw, rh);

      // Subtle edge hairline so black-on-dark or white-on-light covers stay distinguishable in editor
      ctx.strokeStyle =
        rect.color === 'white' ? 'rgba(15, 23, 42, 0.45)' : 'rgba(226, 232, 240, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
    }

    // Draw active selection frame + 8 visible handles
    if (selectedId) {
      const selected = renderedRects.find((r) => r.id === selectedId);
      if (selected) {
        const sx = selected.x * scaleX;
        const sy = selected.y * scaleY;
        const sw = selected.width * scaleX;
        const sh = selected.height * scaleY;

        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, sy, sw, sh);

        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.restore();

        const handleSize = Math.min(sw, sh) < 22 ? 6 : 9;
        const half = handleSize / 2;
        for (const h of getHandlePositions(selected)) {
          const hx = h.x * scaleX;
          const hy = h.y * scaleY;
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#0b0f17';
          ctx.lineWidth = 1.5;
          ctx.fillRect(hx - half, hy - half, handleSize, handleSize);
          ctx.strokeRect(hx - half, hy - half, handleSize, handleSize);
        }
      }
    }

    // Draw rubber-band preview while drawing
    if (this.dragSession?.kind === 'draw') {
      const draft = buildClippedRectFromDrag(
        this.dragSession.startPoint,
        this.dragSession.currentPoint,
        this.source.width,
        this.source.height,
      );
      if (draft) {
        const dx = draft.x * scaleX;
        const dy = draft.y * scaleY;
        const dw = draft.width * scaleX;
        const dh = draft.height * scaleY;

        ctx.fillStyle = this.activeColor === 'white' ? '#ffffff' : '#000000';
        ctx.fillRect(dx, dy, dw, dh);

        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(dx, dy, dw, dh);
        ctx.restore();

        // Compact dimension tag
        const label = `${draft.width}×${draft.height}`;
        ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        const textW = ctx.measureText(label).width;
        const tagW = textW + 12;
        const tagH = 20;
        const tagX = Math.max(4, Math.min(cssW - tagW - 4, dx));
        const tagY = dy >= tagH + 6 ? dy - tagH - 4 : Math.min(cssH - tagH - 4, dy + dh + 4);
        ctx.fillStyle = 'rgba(11, 15, 23, 0.9)';
        ctx.fillRect(tagX, tagY, tagW, tagH);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.strokeRect(tagX, tagY, tagW, tagH);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(label, tagX + 6, tagY + 14);
      }
    }
  }
}
