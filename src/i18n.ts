import type { Language, ValidationErrorCode } from './core/types';

export interface Translations {
  readonly appName: string;
  readonly offlineBadge: string;
  readonly openImage: string;
  readonly loadDemo: string;
  readonly clearImage: string;
  readonly exportPng: string;
  readonly undo: string;
  readonly redo: string;
  readonly toolMode: string;
  readonly toolDraw: string;
  readonly toolMove: string;
  readonly coverColor: string;
  readonly black: string;
  readonly white: string;
  readonly zoomOut: string;
  readonly zoomIn: string;
  readonly zoomFit: string;
  readonly zoomActual: string;
  readonly viewOriginal: string;
  readonly viewPreview: string;
  readonly originalViewBadge: string;
  readonly previewViewBadge: string;
  readonly inspectorTitle: string;
  readonly inspectorToggle: string;
  readonly demoHintTitle: string;
  readonly demoHintBody: string;
  readonly dropPromptTitle: string;
  readonly dropPromptBody: string;
  readonly dropOverlayText: string;
  readonly coversHeading: string;
  readonly noCoversYet: string;
  readonly selectedCoverHeading: string;
  readonly addByCoordsHeading: string;
  readonly labelX: string;
  readonly labelY: string;
  readonly labelW: string;
  readonly labelH: string;
  readonly labelColor: string;
  readonly applyCoords: string;
  readonly addCoverBtn: string;
  readonly deleteCover: string;
  readonly shortcutsHeading: string;
  readonly shortcutsBody: string;
  readonly previewNotice: string;
  readonly imageCleared: string;
  readonly canvasAriaLabel: string;
  readonly selectCoverLabel: (index: number) => string;
  readonly coverSummary: (index: number, colorLabel: string, x: number, y: number, w: number, h: number) => string;
  readonly statusSummary: (w: number, h: number, format: string, count: number, zoomPct: number) => string;
  readonly previewMetaStatus: (w: number, h: number, count: number) => string;
  readonly errorMessages: Record<ValidationErrorCode, (details?: Record<string, string | number>) => string>;
  readonly invalidCoordsError: string;
  readonly exportSuccess: string;
  readonly languageLabel: string;
}

const en: Translations = {
  appName: 'PixelCover',
  offlineBadge: 'Offline • In-Memory',
  openImage: 'Open',
  loadDemo: 'Demo',
  clearImage: 'Clear',
  exportPng: 'Export PNG',
  undo: 'Undo',
  redo: 'Redo',
  toolMode: 'Tool',
  toolDraw: 'Draw',
  toolMove: 'Move',
  coverColor: 'Cover fill',
  black: 'Black',
  white: 'White',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  zoomFit: 'Fit',
  zoomActual: '100%',
  viewOriginal: 'Original View',
  viewPreview: 'Export Preview',
  originalViewBadge: 'Original View — Draw, move, or resize opaque covers',
  previewViewBadge: 'Export Preview — Exact flat PNG output (0 metadata)',
  inspectorTitle: 'Coordinates & Covers',
  inspectorToggle: 'Inspector',
  demoHintTitle: '30-second synthetic demo',
  demoHintBody: 'Draw 3 opaque covers over the fake email, device code, and local path, check Export Preview, and save a flat PNG.',
  dropPromptTitle: 'No image loaded',
  dropPromptBody: 'Open, drop, or paste (Ctrl/Cmd+V) a local PNG, JPEG, or WebP, or reload the synthetic demo.',
  dropOverlayText: 'Drop PNG, JPEG, or WebP to open in memory',
  coversHeading: 'Covers',
  noCoversYet: 'Drag across the image or enter coordinates below to add an opaque cover.',
  selectedCoverHeading: 'Selected cover',
  addByCoordsHeading: 'Add by coordinates',
  labelX: 'X (px)',
  labelY: 'Y (px)',
  labelW: 'Width (px)',
  labelH: 'Height (px)',
  labelColor: 'Color',
  applyCoords: 'Apply',
  addCoverBtn: 'Add cover',
  deleteCover: 'Delete cover',
  shortcutsHeading: 'Keyboard',
  shortcutsBody: 'D/V: draw/move • Arrow: move 1px • Shift+Arrow: 10px • Alt+Arrow: resize • B/W: color • P: preview • Ctrl/Cmd+Z/Y: undo/redo • Del: remove',
  previewNotice: 'Flattened RGBA PNG baked at original dimensions. Original file, thumbnails, layers, and metadata are omitted.',
  imageCleared: 'Image cleared and history reset.',
  canvasAriaLabel: 'Screenshot redaction editor canvas',
  selectCoverLabel: (index) => `Select cover #${index}`,
  coverSummary: (index, colorLabel, x, y, w, h) => `#${index} ${colorLabel} (${x}, ${y}, ${w}×${h})`,
  statusSummary: (w, h, format, count, zoomPct) => `${w}×${h} px • ${format} • ${count} cover${count === 1 ? '' : 's'} • ${zoomPct}%`,
  previewMetaStatus: (w, h, count) => `${w}×${h} px • ${count} opaque cover${count === 1 ? '' : 's'} • Flat PNG • 0 metadata chunks`,
  errorMessages: {
    EMPTY_FILE: () => 'The selected file is empty (0 bytes). Choose a valid PNG, JPEG, or WebP image.',
    UNSUPPORTED_TYPE: () => 'Unsupported file format. Choose a local PNG, JPEG, or WebP image.',
    FILE_TOO_LARGE: (d) => `File is too large (${d?.sizeMb ?? '?'} MB). Maximum allowed size is ${d?.maxMb ?? 25} MB.`,
    DIMENSIONS_TOO_LARGE: (d) => `Image dimensions (${d?.width ?? '?'}×${d?.height ?? '?'} px) exceed the ${d?.maxDimension ?? 8192} px side limit.`,
    TOO_MANY_PIXELS: (d) => `Image pixel count (${d?.width ?? '?'}×${d?.height ?? '?'}) exceeds the 36 MP memory safety limit.`,
    UNREADABLE_IMAGE: () => 'Could not decode this image. The file may be corrupted or truncated.',
  },
  invalidCoordsError: 'Enter positive dimensions inside the image bounds.',
  exportSuccess: 'Exported flat PNG as pixelcover-redacted.png.',
  languageLabel: 'FR',
};

const fr: Translations = {
  appName: 'PixelCover',
  offlineBadge: 'Hors ligne • En mémoire',
  openImage: 'Ouvrir',
  loadDemo: 'Démo',
  clearImage: 'Effacer',
  exportPng: 'Exporter PNG',
  undo: 'Annuler',
  redo: 'Rétablir',
  toolMode: 'Outil',
  toolDraw: 'Tracer',
  toolMove: 'Déplacer',
  coverColor: 'Couleur du masque',
  black: 'Noir',
  white: 'Blanc',
  zoomOut: 'Dézoomer',
  zoomIn: 'Zoomer',
  zoomFit: 'Ajuster',
  zoomActual: '100%',
  viewOriginal: 'Vue originale',
  viewPreview: "Aperçu d'exportation",
  originalViewBadge: 'Vue originale — Tracer, déplacer ou redimensionner les masques',
  previewViewBadge: "Aperçu d'exportation — PNG aplati exact (0 métadonnée)",
  inspectorTitle: 'Coordonnées et masques',
  inspectorToggle: 'Inspecteur',
  demoHintTitle: 'Démo synthétique en 30 s',
  demoHintBody: "Tracez 3 masques opaques sur l'e-mail fictif, le code appareil et le chemin local, vérifiez l'aperçu puis exportez en PNG.",
  dropPromptTitle: 'Aucune image chargée',
  dropPromptBody: 'Ouvrez, déposez ou collez (Ctrl/Cmd+V) un PNG, JPEG ou WebP local, ou rechargez la démo synthétique.',
  dropOverlayText: 'Déposez un PNG, JPEG ou WebP pour le charger en mémoire',
  coversHeading: 'Masques',
  noCoversYet: 'Glissez sur l’image ou saisissez des coordonnées ci-dessous pour ajouter un masque opaque.',
  selectedCoverHeading: 'Masque sélectionné',
  addByCoordsHeading: 'Ajouter par coordonnées',
  labelX: 'X (px)',
  labelY: 'Y (px)',
  labelW: 'Largeur (px)',
  labelH: 'Hauteur (px)',
  labelColor: 'Couleur',
  applyCoords: 'Appliquer',
  addCoverBtn: 'Ajouter',
  deleteCover: 'Supprimer',
  shortcutsHeading: 'Clavier',
  shortcutsBody: 'D/V : tracer/déplacer • Flèches : déplacer 1px • Maj+Flèches : 10px • Alt+Flèches : redimensionner • B/W : couleur • P : aperçu • Ctrl/Cmd+Z/Y : annuler/rétablir • Suppr : retirer',
  previewNotice: 'PNG RVBA aplati aux dimensions d’origine. Fichier source, miniatures, calques et métadonnées exclus.',
  imageCleared: 'Image effacée et historique réinitialisé.',
  canvasAriaLabel: 'Zone de masquage de capture d’écran',
  selectCoverLabel: (index) => `Sélectionner le masque n°${index}`,
  coverSummary: (index, colorLabel, x, y, w, h) => `n°${index} ${colorLabel} (${x}, ${y}, ${w}×${h})`,
  statusSummary: (w, h, format, count, zoomPct) => `${w}×${h} px • ${format} • ${count} masque${count <= 1 ? '' : 's'} • ${zoomPct}%`,
  previewMetaStatus: (w, h, count) => `${w}×${h} px • ${count} masque${count <= 1 ? '' : 's'} opaque${count <= 1 ? '' : 's'} • PNG aplati • 0 métadonnée`,
  errorMessages: {
    EMPTY_FILE: () => 'Le fichier sélectionné est vide (0 octet). Choisissez une image PNG, JPEG ou WebP valide.',
    UNSUPPORTED_TYPE: () => 'Format non pris en charge. Choisissez une image locale PNG, JPEG ou WebP.',
    FILE_TOO_LARGE: (d) => `Fichier trop volumineux (${d?.sizeMb ?? '?'} Mo). La limite est de ${d?.maxMb ?? 25} Mo.`,
    DIMENSIONS_TOO_LARGE: (d) => `Les dimensions (${d?.width ?? '?'}×${d?.height ?? '?'} px) dépassent la limite de ${d?.maxDimension ?? 8192} px par côté.`,
    TOO_MANY_PIXELS: (d) => `Le nombre de pixels (${d?.width ?? '?'}×${d?.height ?? '?'}) dépasse la limite mémoire de 36 Mpx.`,
    UNREADABLE_IMAGE: () => 'Impossible de décoder cette image. Le fichier est peut-être corrompu ou tronqué.',
  },
  invalidCoordsError: 'Saisissez des dimensions positives à l’intérieur de l’image.',
  exportSuccess: 'PNG aplati exporté sous pixelcover-redacted.png.',
  languageLabel: 'EN',
};

export const TRANSLATIONS: Record<Language, Translations> = { en, fr };
