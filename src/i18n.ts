import type { Language, ValidationErrorCode } from './core/types';

export interface Translations {
  readonly dir: 'ltr' | 'rtl';
  readonly appName: string;
  readonly toolbarLabel: string;
  readonly zoomLabel: string;
  readonly viewLabel: string;
  readonly languageLabel: string;
  readonly dismissAlert: string;
  readonly stageLabel: string;
  readonly dismissHint: string;
  readonly demoFormat: string;
  readonly exportChanged: string;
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
  readonly viewCompare: string;
  readonly viewPreview: string;
  readonly originalViewBadge: string;
  readonly compareViewBadge: string;
  readonly previewViewBadge: string;
  readonly inspectorTitle: string;
  readonly inspectorToggle: string;
  readonly demoHintTitle: string;
  readonly demoHintBody: string;
  readonly demoCompareBtn: string;
  readonly applySampleCovers: string;
  readonly compareBeforeBadge: string;
  readonly compareAfterBadge: string;
  readonly compareSliderLabel: string;
  readonly compareSampleNotice: string;
  readonly compareActiveNotice: string;
  readonly compareBeforeBtn: string;
  readonly compareSplitBtn: string;
  readonly compareAfterBtn: string;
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
  readonly compareMetaStatus: (w: number, h: number, count: number, isSample: boolean) => string;
  readonly previewMetaStatus: (w: number, h: number, count: number) => string;
  readonly errorMessages: Record<ValidationErrorCode, (details?: Record<string, string | number>) => string>;
  readonly invalidCoordsError: string;
  readonly exportSuccess: string;
  readonly sampleAppliedSuccess: string;
}

const en: Translations = {
  toolbarLabel: 'PixelCover controls',
  zoomLabel: 'Zoom',
  viewLabel: 'View mode',
  languageLabel: 'Language',
  dismissAlert: 'Dismiss',
  stageLabel: 'Redaction stage',
  dismissHint: 'Dismiss hint',
  demoFormat: 'PNG (Demo)',
  exportChanged: 'Covers changed during export. Check the preview and export again.',
  dir: 'ltr',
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
  viewCompare: 'Before / After',
  viewPreview: 'Export Preview',
  originalViewBadge: 'Original View — Draw, move, or resize opaque covers',
  compareViewBadge: 'Before / After — Drag split handle to inspect baked redactions',
  previewViewBadge: 'Export Preview — Exact flat PNG output (0 metadata)',
  inspectorTitle: 'Coordinates & Covers',
  inspectorToggle: 'Inspector',
  demoHintTitle: '30-second synthetic demo',
  demoHintBody: 'Draw 3 opaque covers over the fake email, device code, and local path, or open Before / After to inspect an example redaction.',
  demoCompareBtn: 'Interactive Before / After',
  applySampleCovers: 'Apply 3 sample covers to editor',
  compareBeforeBadge: 'BEFORE (Original)',
  compareAfterBadge: 'AFTER (Redacted PNG)',
  compareSliderLabel: 'Before and after comparison split position',
  compareSampleNotice: 'Previewing 3 suggested sample covers on the demo screenshot. Apply them to customize, preview, or export.',
  compareActiveNotice: 'Drag the split divider or use arrow keys to verify your original screenshot against the flattened redacted PNG.',
  compareBeforeBtn: '0% Before',
  compareSplitBtn: '50% Split',
  compareAfterBtn: '100% After',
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
  compareMetaStatus: (w, h, count, isSample) =>
    `${w}×${h} px • ${count} ${isSample ? 'sample ' : ''}cover${count === 1 ? '' : 's'} • Before / After`,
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
  sampleAppliedSuccess: 'Applied 3 sample covers to the editor.',
};

const fr: Translations = {
  toolbarLabel: 'Commandes de PixelCover',
  zoomLabel: 'Zoom',
  viewLabel: 'Mode d’affichage',
  languageLabel: 'Langue',
  dismissAlert: 'Fermer l’alerte',
  stageLabel: 'Zone de masquage',
  dismissHint: 'Fermer le conseil',
  demoFormat: 'PNG (démo)',
  exportChanged: 'Les masques ont changé pendant l’export. Vérifiez l’aperçu et relancez l’export.',
  dir: 'ltr',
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
  viewCompare: 'Avant / Après',
  viewPreview: "Aperçu d'exportation",
  originalViewBadge: 'Vue originale — Tracer, déplacer ou redimensionner les masques',
  compareViewBadge: 'Avant / Après — Glissez le curseur pour comparer l’image originale et le PNG aplati',
  previewViewBadge: "Aperçu d'exportation — PNG aplati exact (0 métadonnée)",
  inspectorTitle: 'Coordonnées et masques',
  inspectorToggle: 'Inspecteur',
  demoHintTitle: 'Démo synthétique en 30 s',
  demoHintBody: "Tracez 3 masques opaques sur l'e-mail fictif, le code appareil et le chemin local, ou ouvrez la comparaison Avant / Après.",
  demoCompareBtn: 'Avant / Après interactif',
  applySampleCovers: 'Appliquer 3 masques d’exemple',
  compareBeforeBadge: 'AVANT (Original)',
  compareAfterBadge: 'APRÈS (PNG aplati)',
  compareSliderLabel: 'Position du séparateur avant et après',
  compareSampleNotice: 'Aperçu de 3 masques d’exemple sur la démo. Appliquez-les à l’éditeur pour les modifier ou les exporter.',
  compareActiveNotice: 'Faites glisser le séparateur ou utilisez les flèches pour comparer l’original et le PNG aplati.',
  compareBeforeBtn: '0% Avant',
  compareSplitBtn: '50% Partagé',
  compareAfterBtn: '100% Après',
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
  compareMetaStatus: (w, h, count, isSample) =>
    `${w}×${h} px • ${count} masque${count <= 1 ? '' : 's'}${isSample ? ' (exemple)' : ''} • Avant / Après`,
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
  sampleAppliedSuccess: '3 masques d’exemple appliqués dans l’éditeur.',
};

const ar: Translations = {
  toolbarLabel: 'أدوات PixelCover',
  zoomLabel: 'التكبير والتصغير',
  viewLabel: 'وضع العرض',
  languageLabel: 'اللغة',
  dismissAlert: 'إغلاق التنبيه',
  stageLabel: 'مساحة التغطية',
  dismissHint: 'إغلاق التلميح',
  demoFormat: 'PNG (مثال)',
  exportChanged: 'تغيّرت الأغطية أثناء التصدير. راجع المعاينة ثم أعد التصدير.',
  dir: 'rtl',
  appName: 'PixelCover',
  offlineBadge: 'دون اتصال • في الذاكرة',
  openImage: 'فتح',
  loadDemo: 'عرض تجريبي',
  clearImage: 'مسح',
  exportPng: 'تصدير PNG',
  undo: 'تراجع',
  redo: 'إعادة',
  toolMode: 'الأداة',
  toolDraw: 'رسم',
  toolMove: 'تحريك',
  coverColor: 'لون الغطاء',
  black: 'أسود',
  white: 'أبيض',
  zoomOut: 'تصغير',
  zoomIn: 'تكبير',
  zoomFit: 'ملاءمة',
  zoomActual: '100%',
  viewOriginal: 'العرض الأصلي',
  viewCompare: 'قبل / بعد',
  viewPreview: 'معاينة التصدير',
  originalViewBadge: 'العرض الأصلي — ارسم الأغطية المعتمة أو حرّكها أو غيّر حجمها',
  compareViewBadge: 'مقارنة تفاعلية — اسحب الفاصل للمقارنة بين الأصل وملف PNG المسطّح',
  previewViewBadge: 'معاينة التصدير — ملف PNG مسطّح مطابق (0 بيانات وصفية)',
  inspectorTitle: 'الإحداثيات والأغطية',
  inspectorToggle: 'المفتش',
  demoHintTitle: 'عرض تجريبي في 30 ثانية',
  demoHintBody: 'ارسم 3 أغطية معتمة فوق البريد الوهمي ورمز الجهاز والمسار المحلي، أو افتح مقارنة قبل / بعد لمعاينة التنقيح.',
  demoCompareBtn: 'مقارنة قبل / بعد',
  applySampleCovers: 'تطبيق 3 أغطية تجريبية في المحرر',
  compareBeforeBadge: 'قبل (الأصل)',
  compareAfterBadge: 'بعد (PNG مسطّح)',
  compareSliderLabel: 'موضع فاصل المقارنة بين قبل وبعد',
  compareSampleNotice: 'تُظهر المقارنة 3 أغطية تجريبية مقترحة على لقطة العرض. طبّقها في المحرر لتعديلها أو تصديرها.',
  compareActiveNotice: 'اسحب الفاصل أو استخدم مفاتيح الأسهم للتحقق من اللقطة الأصلية مقابل ملف PNG المنقّح.',
  compareBeforeBtn: '0% قبل',
  compareSplitBtn: '50% منتصف',
  compareAfterBtn: '100% بعد',
  dropPromptTitle: 'لا توجد صورة محمّلة',
  dropPromptBody: 'افتح أو أسقط أو الصق (Ctrl/Cmd+V) صورة PNG أو JPEG أو WebP محلية، أو أعد تحميل العرض التجريبي.',
  dropOverlayText: 'أسقط صورة PNG أو JPEG أو WebP لفتحها في الذاكرة',
  coversHeading: 'الأغطية',
  noCoversYet: 'اسحب فوق الصورة أو أدخل الإحداثيات أدناه لإضافة غطاء معتم.',
  selectedCoverHeading: 'الغطاء المحدّد',
  addByCoordsHeading: 'إضافة بالإحداثيات',
  labelX: 'س (بكسل)',
  labelY: 'ص (بكسل)',
  labelW: 'العرض (بكسل)',
  labelH: 'الارتفاع (بكسل)',
  labelColor: 'اللون',
  applyCoords: 'تطبيق',
  addCoverBtn: 'إضافة غطاء',
  deleteCover: 'حذف الغطاء',
  shortcutsHeading: 'اختصارات لوحة المفاتيح',
  shortcutsBody: 'D/V: رسم/تحريك • الأسهم: 1 بكسل • Shift+الأسهم: 10 بكسل • Alt+الأسهم: تغيير الحجم • B/W: اللون • P: معاينة • Ctrl/Cmd+Z/Y: تراجع/إعادة • Del: حذف',
  previewNotice: 'ملف PNG مسطّح بنظام RGBA بالأبعاد الأصلية. يتم استبعاد الملف الأصلي والصور المصغرة والطبقات والبيانات الوصفية.',
  imageCleared: 'تم مسح الصورة وإعادة ضبط السجل.',
  canvasAriaLabel: 'لوحة تحرير تنقيح لقطة الشاشة',
  selectCoverLabel: (index) => `تحديد الغطاء رقم ${index}`,
  coverSummary: (index, colorLabel, x, y, w, h) => `#${index} ${colorLabel} (${x}, ${y}, ${w}×${h})`,
  statusSummary: (w, h, format, count, zoomPct) => `${w}×${h} px • ${format} • عدد الأغطية ${count} • ${zoomPct}%`,
  compareMetaStatus: (w, h, count, isSample) =>
    `${w}×${h} px • عدد الأغطية${isSample ? ' التجريبية' : ''} ${count} • قبل / بعد`,
  previewMetaStatus: (w, h, count) => `${w}×${h} px • عدد الأغطية المعتمة ${count} • PNG مسطّح • بلا بيانات وصفية`,
  errorMessages: {
    EMPTY_FILE: () => 'الملف المحدد فارغ (0 بايت). اختر صورة PNG أو JPEG أو WebP صالحة.',
    UNSUPPORTED_TYPE: () => 'تنسيق الملف غير مدعوم. اختر صورة محلية بصيغة PNG أو JPEG أو WebP.',
    FILE_TOO_LARGE: (d) => `حجم الملف كبير جداً (${d?.sizeMb ?? '?'} م.ب). الحد الأقصى المسموح به هو ${d?.maxMb ?? 25} م.ب.`,
    DIMENSIONS_TOO_LARGE: (d) => `أبعاد الصورة (${d?.width ?? '?'}×${d?.height ?? '?'} بكسل) تتجاوز الحد الأقصى (${d?.maxDimension ?? 8192} بكسل).`,
    TOO_MANY_PIXELS: (d) => `عدد وحدات البكسل (${d?.width ?? '?'}×${d?.height ?? '?'}) يتجاوز حد الذاكرة الآمن البالغ 36 ميجابكسل.`,
    UNREADABLE_IMAGE: () => 'تعذّر فك ترميز هذه الصورة. قد يكون الملف تالفاً أو غير مكتمل.',
  },
  invalidCoordsError: 'أدخل أبعاداً موجبة داخل حدود الصورة.',
  exportSuccess: 'تم تصدير ملف PNG المسطّح باسم pixelcover-redacted.png.',
  sampleAppliedSuccess: 'تم تطبيق 3 أغطية تجريبية في المحرر.',
};

export const TRANSLATIONS: Record<Language, Translations> = { en, fr, ar };
