export type DirectorCategoryId = 'all' | 'camera_moves' | 'transitions' | 'optics_lens' | 'master_styles';

export interface DirectorToolDescriptor {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<DirectorCategoryId, 'all'>;
  motionClass?: string;
  filterCss?: string;
  overlayType?: 'letterbox' | 'anamorphic_flare' | 'chromatic_split' | 'film_burn' | 'vignette_pro' | 'none';
  recommendedSpeed?: string;
  clipTransition?: 'cut' | 'fade' | 'zoom' | 'whip' | 'glitch';
}

export const DIRECTOR_CATEGORIES: { id: DirectorCategoryId; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'camera_moves', label: 'حركات الكاميرا' },
  { id: 'transitions', label: 'انتقالات المخرجين' },
  { id: 'optics_lens', label: 'العدسات والسينما' },
  { id: 'master_styles', label: 'أنماط عالمية' },
];

const BUILTIN_DIRECTOR_TOOLS: DirectorToolDescriptor[] = [
  // 1. حركات الكاميرا (Camera Moves)
  {
    id: 'dir-dolly-zoom',
    name: 'Dolly Zoom (Vertigo)',
    subtitle: 'تقريب بصري درامي للتركيز على العنصر',
    category: 'camera_moves',
    motionClass: 'animate-director-dolly',
  },
  {
    id: 'dir-handheld',
    name: 'اهتزاز كاميرا الأكشن',
    subtitle: 'واقعية التصوير اليدوي للمطاردات',
    category: 'camera_moves',
    motionClass: 'animate-director-handheld',
  },
  {
    id: 'dir-drone-orbit',
    name: 'طيران درون دائري',
    subtitle: 'حركة انسيابية تحاكي تصوير الدرون 360',
    category: 'camera_moves',
    motionClass: 'animate-director-orbit',
  },
  {
    id: 'dir-crane-reveal',
    name: 'كشف رافعة سينمائي',
    subtitle: 'صعود تدريجي مهيب لافتتاحية المشهد',
    category: 'camera_moves',
    motionClass: 'animate-director-crane',
  },
  {
    id: 'dir-fpv-tilt',
    name: 'ميلان FPV السريع',
    subtitle: 'ديناميكية الأداء الرياضي العالي والحركة السريعة',
    category: 'camera_moves',
    motionClass: 'animate-director-fpv',
  },

  // 2. انتقالات المخرجين (Cinema Transitions)
  {
    id: 'dir-tr-flash',
    name: 'قطع ومضة الفلاش',
    subtitle: 'انتقال خاطف متزامن مع نبض الإيقاع',
    category: 'transitions',
    clipTransition: 'glitch',
    motionClass: 'animate-studio-zoom',
  },
  {
    id: 'dir-tr-film-burn',
    name: 'احتراق فيلم 35mm',
    subtitle: 'توهج كلاسيكي دافئ بين اللقطات',
    category: 'transitions',
    clipTransition: 'fade',
    overlayType: 'film_burn',
  },
  {
    id: 'dir-tr-whip-pan',
    name: 'تدوير الكاميرا الخاطف',
    subtitle: 'انتقال Whip Pan بسرعة الحركة',
    category: 'transitions',
    clipTransition: 'whip',
    motionClass: 'animate-studio-whip',
  },
  {
    id: 'dir-tr-zoom-punch',
    name: 'اختراق العدسة (Zoom In)',
    subtitle: 'انتقال هجومي سريع للمشاهد الحماسية',
    category: 'transitions',
    clipTransition: 'zoom',
    motionClass: 'animate-studio-zoom',
  },

  // 3. العدسات والسينما (Optics & Lens FX)
  {
    id: 'dir-opt-letterbox',
    name: 'إطار سينما IMAX 2.39:1',
    subtitle: 'أشرطة سينمائية علوية وسفلية احترافية',
    category: 'optics_lens',
    overlayType: 'letterbox',
    filterCss: 'contrast(1.16) saturate(1.12)',
  },
  {
    id: 'dir-opt-anamorphic',
    name: 'توهج عدسة أنامورفيك',
    subtitle: 'شعاع أزرق أفقي يعكس أضواء الليل',
    category: 'optics_lens',
    overlayType: 'anamorphic_flare',
    filterCss: 'contrast(1.22) brightness(1.04)',
  },
  {
    id: 'dir-opt-chromatic',
    name: 'انزياح طيفي RGB',
    subtitle: 'فصل الألوان البصري لمؤثرات الأكشن',
    category: 'optics_lens',
    overlayType: 'chromatic_split',
    filterCss: 'contrast(1.25) saturate(1.35)',
  },
  {
    id: 'dir-opt-depth',
    name: 'تركيز عمق الميدان',
    subtitle: 'تعتيم ناعم للأطراف وإبراز الهدف بالمركز',
    category: 'optics_lens',
    overlayType: 'vignette_pro',
    filterCss: 'contrast(1.15) saturate(1.18)',
  },

  // 4. أنماط عالمية (Global Master Styles)
  {
    id: 'dir-style-imax',
    name: 'وثائقي IMAX للسيارات',
    subtitle: 'أبعاد سينمائية + حركة بطيئة 0.5x وتباين فخم',
    category: 'master_styles',
    overlayType: 'letterbox',
    motionClass: 'animate-director-orbit',
    filterCss: 'contrast(1.24) saturate(1.18) brightness(1.02)',
    recommendedSpeed: '0.5x',
  },
  {
    id: 'dir-style-hypercut',
    name: 'كليب سرعة Hyper-Cut',
    subtitle: 'إيقاع خاطف مع تسريع 1.5x وتوهج أنامورفيك',
    category: 'master_styles',
    overlayType: 'anamorphic_flare',
    motionClass: 'animate-director-fpv',
    filterCss: 'contrast(1.28) saturate(1.42)',
    recommendedSpeed: '1.5x',
  },
  {
    id: 'dir-style-noir',
    name: 'أبيض وأسود فاخر Noir',
    subtitle: 'تباين كلاسيكي درامي لإبراز خطوط الهيكل',
    category: 'master_styles',
    overlayType: 'vignette_pro',
    filterCss: 'grayscale(1) contrast(1.42) brightness(0.98)',
  },
  {
    id: 'dir-style-arabian',
    name: 'الساعة الذهبية الصحراوية',
    subtitle: 'تدرج كهرماني فخم يناسب الغروب والتطعيس',
    category: 'master_styles',
    overlayType: 'film_burn',
    motionClass: 'animate-director-crane',
    filterCss: 'sepia(0.28) saturate(1.4) contrast(1.16) brightness(1.05)',
  },
];

// Extensible Plugin Registry (O(1) lookup, infinite future tool registration with zero bundle overhead)
class DirectorToolRegistryEngine {
  private registryMap = new Map<string, DirectorToolDescriptor>();
  private listeners = new Set<() => void>();

  constructor(initialTools: DirectorToolDescriptor[]) {
    initialTools.forEach((t) => this.registryMap.set(t.id, t));
  }

  register(tool: DirectorToolDescriptor): void {
    this.registryMap.set(tool.id, tool);
    this.listeners.forEach((cb) => cb());
  }

  registerBatch(tools: DirectorToolDescriptor[]): void {
    tools.forEach((t) => this.registryMap.set(t.id, t));
    this.listeners.forEach((cb) => cb());
  }

  getById(id?: string | null): DirectorToolDescriptor | null {
    if (!id) return null;
    return this.registryMap.get(id) || null;
  }

  query(category: DirectorCategoryId, searchQuery: string): DirectorToolDescriptor[] {
    const q = searchQuery.trim().toLowerCase();
    const out: DirectorToolDescriptor[] = [];
    for (const item of this.registryMap.values()) {
      if (category !== 'all' && item.category !== category) continue;
      if (q && !item.name.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) {
        continue;
      }
      out.push(item);
    }
    return out;
  }

  getCount(): number {
    return this.registryMap.size;
  }
}

export const directorRegistry = new DirectorToolRegistryEngine(BUILTIN_DIRECTOR_TOOLS);
