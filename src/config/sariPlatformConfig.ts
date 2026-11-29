export type SariPlatformCategoryId =
  | 'general_feed'
  | 'science_and_technology'
  | 'stories_and_novels'
  | 'entertainment_videos'
  | 'wisdom_and_quotes'
  | 'general_talents'
  | 'accessories_and_stores'
  | 'exclusive_partner_hub';

export interface SariCategoryMeta {
  id: SariPlatformCategoryId;
  label: string;
  shortLabel: string;
  icon: string;
  accentClass: string;
  description: string;
  isPartnerHub: boolean;
}

export const SariPlatformConfig = {
  platformName: 'Sari X',
  platformType: 'Open Social & Creative Super App',

  // الأقسام والمجالات المفتوحة لجميع المستخدمين لنشر ما يحلو لهم بناءً على إبداعهم
  allowedCategories: [
    'science_and_technology',
    'stories_and_novels',
    'entertainment_videos',
    'wisdom_and_quotes',
    'general_talents',
    'accessories_and_stores',
    'general_feed',
  ] as const,

  // بوابة اشتراكات السوق المفتوحة لجميع المجالات والأنشطة في منصة ساري X
  exclusivePartnerHub: {
    sectionName: 'بوابة اشتراكات السوق المفتوحة — ساري X',
    isVerifiedPartner: true,
    features: ['HUD_Display', 'Open_Market_Hub', 'Direct_Partner_Chat', 'Secured_Commission'] as const,
  },
} as const;

export const SARI_PLATFORM_CATEGORIES: SariCategoryMeta[] = [
  {
    id: 'general_feed',
    label: 'الموجز العام',
    shortLabel: 'عام',
    icon: 'fa-solid fa-sparkles',
    accentClass: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300',
    description: 'كل ما ينشره المبدعون في منصة ساري إكس',
    isPartnerHub: false,
  },
  {
    id: 'science_and_technology',
    label: 'العلوم والتكنولوجيا والابتكار',
    shortLabel: 'علوم وتقنية',
    icon: 'fa-solid fa-atom',
    accentClass: 'bg-sky-500/20 border-sky-400/60 text-sky-300',
    description: 'الذكاء الاصطناعي، الفضاء، البرمجة، وأحدث الابتكارات',
    isPartnerHub: false,
  },
  {
    id: 'stories_and_novels',
    label: 'القصص والروايات',
    shortLabel: 'قصص وروايات',
    icon: 'fa-solid fa-book-open',
    accentClass: 'bg-violet-500/20 border-violet-400/60 text-violet-300',
    description: 'حكايات ملهمة، روايات قصيرة، وسرد إبداعي',
    isPartnerHub: false,
  },
  {
    id: 'entertainment_videos',
    label: 'الفيديوهات الممتعة والترفيهية',
    shortLabel: 'ترفيه',
    icon: 'fa-solid fa-clapperboard',
    accentClass: 'bg-pink-500/20 border-pink-400/60 text-pink-300',
    description: 'تحديات، رحلات، ومقاطع ترفيهية ممتعة للجميع',
    isPartnerHub: false,
  },
  {
    id: 'wisdom_and_quotes',
    label: 'الحكم والعبارات والخواطر',
    shortLabel: 'حكم وخواطر',
    icon: 'fa-solid fa-feather-pointed',
    accentClass: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300',
    description: 'اقتباسات راقية، تجارب حياة، وخواطر مؤثرة',
    isPartnerHub: false,
  },
  {
    id: 'general_talents',
    label: 'المواهب والإبداعات الفردية',
    shortLabel: 'مواهب وإبداع',
    icon: 'fa-solid fa-palette',
    accentClass: 'bg-indigo-500/20 border-indigo-400/60 text-indigo-300',
    description: 'التصميم، التصوير، الفنون، والمهارات الشخصية',
    isPartnerHub: false,
  },
  {
    id: 'accessories_and_stores',
    label: 'متاجر الإكسسوارات والمنتجات',
    shortLabel: 'متاجر ومنتجات',
    icon: 'fa-solid fa-store',
    accentClass: 'bg-orange-500/20 border-orange-400/60 text-orange-300',
    description: 'إكسسوارات، ساعات، تقنية، وعروض المتاجر المعتمدة',
    isPartnerHub: false,
  },
  {
    id: 'exclusive_partner_hub',
    label: 'بوابة اشتراكات السوق المفتوحة',
    shortLabel: 'السوق المفتوح',
    icon: 'fa-solid fa-store',
    accentClass: 'bg-amber-500/20 border-amber-400/70 text-amber-300',
    description: 'بوابة مفتوحة للاشتراك والترويج لجميع المجالات والأنشطة والمتاجر والخدمات في ساري X',
    isPartnerHub: true,
  },
];

export function getCategoryMeta(category?: SariPlatformCategoryId): SariCategoryMeta {
  return (
    SARI_PLATFORM_CATEGORIES.find((c) => c.id === category) || SARI_PLATFORM_CATEGORIES[0]
  );
}

const PROHIBITED_KEYWORDS = [
  'explicit_content',
  'inappropriate_media',
  'harmful_behavior',
  'nsfw',
  'porn',
  'xxx',
  'إباحي',
  'إباحية',
  'عري',
  'محتوى غير أخلاقي',
  'تحريض على العنف',
  'مخدرات',
];

export interface SafetyFilterInput {
  text?: string;
  title?: string;
  tags?: string[];
}

// خوارزمية الأمان والفلترة الأخلاقية (حماية القيم والأعراف مع السماح بحرية الإبداع)
export function contentSafetyFilter(postData: SafetyFilterInput): string {
  const combinedText = [postData.text || '', postData.title || '', ...(postData.tags || [])]
    .join(' ')
    .toLowerCase();

  const isClean = !PROHIBITED_KEYWORDS.some((word) =>
    combinedText.includes(word.toLowerCase())
  );

  if (!isClean) {
    throw new Error('عذراً، هذا المحتوى مخالف لسياسة الأمان والقيم الأخلاقية لمنصة ساري إكس.');
  }

  return 'Content Approved - Safe and Creative';
}

export function checkPostSafety(postData: SafetyFilterInput): {
  approved: boolean;
  message: string;
} {
  try {
    const message = contentSafetyFilter(postData);
    return { approved: true, message };
  } catch (err) {
    return {
      approved: false,
      message:
        err instanceof Error
          ? err.message
          : 'عذراً، هذا المحتوى مخالف لسياسة الأمان والقيم الأخلاقية لمنصة ساري إكس.',
    };
  }
}

export interface DynamicPostSchemaRecord {
  postId: string;
  userId: string;
  category: SariPlatformCategoryId;
  mediaUrl: string;
  caption: string;
  isPartnerHub: boolean;
  visibility?: SariPostVisibilityId;
  createdAt: string;
}

export type SariPostVisibilityId = 'global_explore' | 'public' | 'friends' | 'private';

export interface SariVisibilityOption {
  id: SariPostVisibilityId;
  name: string;
  icon: string;
  description?: string;
}

export const SariPostCreationConfig = {
  platformName: 'Sari X',

  // 1. الأقسام والمجلات المتاحة للمستخدمين بحرية تامة
  categories: [
    { id: 'general_feed' as const, shortId: 'general', name: 'عام' },
    { id: 'science_and_technology' as const, shortId: 'science_tech', name: 'علوم وتقنية' },
    { id: 'stories_and_novels' as const, shortId: 'stories_novels', name: 'قصص وروايات' },
    { id: 'entertainment_videos' as const, shortId: 'entertainment', name: 'ترفيه' },
    { id: 'wisdom_and_quotes' as const, shortId: 'wisdom_quotes', name: 'حكم وخواطر' },
    { id: 'general_talents' as const, shortId: 'talents', name: 'مواهب وإبداع' },
    { id: 'accessories_and_stores' as const, shortId: 'accessories', name: 'متاجر ومنتجات' },
    {
      id: 'exclusive_partner_hub' as const,
      shortId: 'car_hub',
      name: 'شريك السيارات VIP',
      isExclusivePartner: true,
    },
  ],

  // 2. خيارات الوصول والخصوصية + زر النشر العام (اكسبلور للجميع)
  visibilityOptions: [
    {
      id: 'global_explore',
      name: 'النشر العام (اكسبلور للجميع)',
      icon: 'fa-solid fa-fire-flame-curved',
      description:
        'يظهر الفيديو لكل الناس في كل الصفحات بغض النظر عن التخصص لزيادة الانتشار',
    },
    {
      id: 'public',
      name: 'عام للجميع',
      icon: 'fa-solid fa-globe',
    },
    {
      id: 'friends',
      name: 'المتابعون فقط',
      icon: 'fa-solid fa-user-group',
    },
    {
      id: 'private',
      name: 'خاص بي',
      icon: 'fa-solid fa-lock',
    },
  ] as SariVisibilityOption[],

  // 3. الإضافات الذكية المتقدمة لواجهة النشر
  advancedPostFeatures: {
    enableTagging: true,
    enableLocation: true,
    enableDuet: true,
    enableScheduling: true,
  },
} as const;

export interface ValidateAndPublishInput {
  description?: string;
  title?: string;
  tags?: string[];
  visibility?: SariPostVisibilityId;
  scheduledAt?: string | null;
}

export interface ValidateAndPublishResult {
  status: 'Success';
  routedToGlobalExplore: boolean;
  message: string;
}

// 4. خوارزمية الأمان والفلترة + توجيه النشر العام (اكسبلور للجميع)
export function validateAndPublishPost(
  postData: ValidateAndPublishInput
): ValidateAndPublishResult {
  contentSafetyFilter({
    text: postData.description || '',
    title: postData.title || '',
    tags: postData.tags || [],
  });

  const routedToGlobalExplore = postData.visibility === 'global_explore';

  return {
    status: 'Success',
    routedToGlobalExplore,
    message: routedToGlobalExplore
      ? 'تم توجيه المنشور إلى الموجز العام (اكسبلور) ليصل إلى كافة مستخدمي المنصة 🚀'
      : postData.scheduledAt
      ? 'تمت جدولة المنشور بنجاح على منصة ساري إكس ⏰'
      : 'تم نشر الإبداع بنجاح على منصة ساري إكس 🚀',
  };
}

