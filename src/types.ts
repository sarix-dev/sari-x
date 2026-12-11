import type {
  SariPlatformCategoryId,
  SariPostVisibilityId,
} from './config/sariPlatformConfig.ts';

export type SariPostCategory = SariPlatformCategoryId;
export type { SariPostVisibilityId };

export interface VoiceCommentPayload {
  audioUrl: string;
  durationSec: number;
  peaks?: number[];
}

export interface CommentReplyRef {
  commentId: string;
  author: string;
  handle: string;
  text: string;
}

export interface CommentItem {
  id: string;
  author: string;
  handle: string;
  avatar: string;
  text: string;
  time: string;
  likes: number;
  isLiked: boolean;
  commentType?: 'text' | 'voice';
  audioUrl?: string;
  audioDurationSec?: number;
  audioPeaks?: number[];
  replyTo?: CommentReplyRef;
}

export interface Creator {
  name: string;
  handle: string;
  avatar: string;
  verified: boolean;
  isFollowing: boolean;
  bio: string;
  badgeText?: string;
}

export interface CarSpecs {
  model: string;
  engine: string;
  horsepower: string;
  acceleration: string;
  topSpeed: string;
  priceEstimate: string;
}

export interface TextOverlayItem {
  id: string;
  text: string;
  fontFamily: string;
  color: string;
  bgStyle: 'transparent' | 'pill_dark' | 'pill_cyan' | 'outline';
  animation: 'none' | 'slide' | 'fade' | 'shake' | 'glow' | 'bounce' | 'zoom_pulse';
  fontSize: number;
  rotation: number;
  align: 'right' | 'center' | 'left';
  xPercent: number;
  yPercent: number;
  zIndex?: number;
  bubbleStyle?: 'none' | 'speech' | 'neon_box' | 'badge_vip' | 'racing';
}

export interface CanvasElementItem {
  id: string;
  kind: 'sticker' | 'hud';
  label: string;
  icon?: string;
  imageUrl?: string;
  color?: string;
  hudStyle?: 'amg_hud' | 'porsche_chrono' | 'lambo_corsa';
  xPercent: number;
  yPercent: number;
  scale: number;
  opacity?: number;
  rotation: number;
  animation: 'none' | 'slide' | 'fade' | 'shake' | 'glow' | 'bounce' | 'zoom_pulse';
  zIndex: number;
}

export interface VisualEffectLayer {
  id: string;
  effectId: string;
  label: string;
  icon: string;
  accentColor: string;
  category?: 'in' | 'out' | 'loop';
  xPercent: number;
  yPercent: number;
  scale: number;
  opacity: number;
  rotation: number;
  zIndex: number;
}

export interface AutoCaptionItem {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  style?: 'cyan' | 'gold' | 'minimal';
}

export interface KeyframeNode {
  id: string;
  timeSec: number; // local time offset within the clip
  xPercent: number; // -40..40 horizontal offset
  yPercent: number; // -40..40 vertical offset
  scale: number; // 40..220%
  rotation: number; // -180..360 deg
  opacity: number; // 0..100%
}

export interface SpeedCurvePoint {
  t: number; // 0..1 normalized position within clip
  speed: number; // 0.2..5.0
}

export interface SpeedCurveConfig {
  presetId: 'normal' | 'montage' | 'hero' | 'bullet' | 'jump_cut' | 'flash_in' | 'custom';
  points: SpeedCurvePoint[];
}

export interface ChromaKeyConfig {
  enabled: boolean;
  keyColor: 'green' | 'blue' | 'white' | 'custom';
  customHex: string;
  similarity: number; // 10..100
  smoothness: number; // 0..100
  spillSuppression: number; // 0..100
  opacity: number; // 10..100
}

export interface ColorWheelTone {
  hue: number; // 0..360
  intensity: number; // 0..100
  level: number; // -50..50
}

export interface ColorGradingConfig {
  shadows: ColorWheelTone;
  midtones: ColorWheelTone;
  highlights: ColorWheelTone;
  lutId: string;
}

export interface StudioClip {
  id: string;
  title: string;
  url: string;
  posterUrl?: string;
  mediaType: 'image' | 'video';
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  transitionAfter?: 'cut' | 'fade' | 'zoom' | 'whip' | 'glitch';
  isMerged?: boolean;
  rotationDeg?: number;
  flipX?: boolean;
  keyframes?: KeyframeNode[];
  speedCurve?: SpeedCurveConfig;
  fileSizeBytes?: number;
  fileFormat?: string;
  codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover';
}

export interface PipOverlayConfig {
  url: string;
  mediaType?: 'image' | 'video';
  xPercent: number;
  yPercent: number;
  scale: number;
  rotation: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  opacity: number;
  blur: number;
  brightness: number;
  contrast: number;
  shadow: boolean;
  blendMode?: 'normal' | 'screen' | 'overlay';
  startSec?: number;
  endSec?: number;
}

export interface VoiceoverTrackItem {
  id: string;
  title: string;
  audioUrl: string;
  startSec: number;
  durationSec: number;
  volume: number;
  peaks: number[];
}

export interface AudioLayerTrack {
  id: string;
  title: string;
  sourceType: 'music' | 'sfx' | 'voiceover' | 'extracted';
  audioUrl?: string;
  engineKey?: 'mercedes' | 'bmw' | 'toyota' | 'volkswagen';
  startSec: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number; // 0..1000
  boost?: boolean;
  fadeInSec: number; // 0..3
  fadeOutSec: number; // 0..3
  muted?: boolean;
  lane: number; // Supports stacked overlapping audio layers
}

export interface StudioAudioEngineering {
  originalMuted: boolean;
  originalVolume: number;
  addedAudioVolume: number;
  extractedAudioTrackName?: string | null;
  voiceEnhanced: boolean;
  noiseReduction: boolean;
  voiceoverVolume?: number;
  voiceoverTracks?: VoiceoverTrackItem[];
  audioLayers?: AudioLayerTrack[];
  beatSyncEnabled?: boolean;
  beatSyncMode?: 'v8_exhaust' | 'music';
  aiIsolationMode?: 'off' | 'engine_boost' | 'vocal_clean';
}

export interface VideoPost {
  id: string;
  creator: Creator;
  caption: string;
  tags: string[];
  carSpecs: CarSpecs;
  musicTitle: string;
  mediaUrl: string;
  posterUrl?: string;
  mediaType?: 'image' | 'video';
  fileSizeBytes?: number;
  fileFormat?: string;
  codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover';
  likes: number;
  commentsCount: number;
  savesCount: number;
  sharesCount: number;
  isLiked: boolean;
  isSaved: boolean;
  isFollowing: boolean;
  comments: CommentItem[];
  createdTime: string;
  aspectRatio?: string;
  filterStyle?: string;
  filterIntensity?: number;
  transformStyle?: string;
  motionClass?: string;
  isAnimatedVideo?: boolean;
  stickers?: string[];
  textOverlays?: TextOverlayItem[];
  canvasElements?: CanvasElementItem[];
  visualEffectLayers?: VisualEffectLayer[];
  autoCaptions?: AutoCaptionItem[];
  pipOverlay?: PipOverlayConfig | null;
  originalVolume?: number;
  addedAudioVolume?: number;
  audioEngineering?: StudioAudioEngineering;
  privacy?: SariPostVisibilityId;
  clipsCount?: number;
  totalDurationSec?: number;
  category?: SariPostCategory;
  isPartnerHub?: boolean;
  postTitle?: string;
  createdAt?: string;
  isGlobalExplore?: boolean;
  taggedUsers?: string[];
  locationName?: string;
  fieldVerified?: boolean;
  gpsVerification?: GpsStoreVerification;
  storeName?: string;
  offerPriceSAR?: number;
  allowDuet?: boolean;
  isPinned?: boolean;
  playbackRate?: number;
  allowComments?: boolean;
  allowDownload?: boolean;
  boostTier?: string | null;
  scheduledAt?: string | null;
  isEducational?: boolean;
  signLanguageVideoUrl?: string;
}

export type ActiveTab = 'home' | 'discover' | 'create' | 'inbox' | 'profile';
export type FeedType = 'tech' | 'community' | 'following' | 'foryou';

export type ProductCategory =
  | 'all'
  | 'cars'
  | 'realestate'
  | 'electronics'
  | 'medical'
  | 'watches'
  | 'fashion'
  | 'parts'
  | 'services'
  | 'appliances'
  | 'lifestyle';

export type RealEstateSubCategory = 'all' | 'houses' | 'land' | 'apartments';

export interface GpsStoreVerification {
  lat: number;
  lng: number;
  accuracyMeters: number;
  verifiedAt: string;
  source: 'gps';
}

export interface ProductItem {
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  currency: string;
  category: ProductCategory;
  subCategory?: 'houses' | 'land' | 'apartments' | string;
  categoryLabel: string;
  image: string;
  seller: {
    name: string;
    verified: boolean;
    verifiedBadge?: string;
    fieldVerified?: boolean;
    gpsVerification?: GpsStoreVerification;
    rating: number;
    phone: string;
    avatar?: string;
  };
  description: string;
  condition: 'جديد' | 'مستعمل فاخر' | 'إصدار محدود VIP';
  availabilityStatus: 'متوفر الآن' | 'كمية محدودة';
  city: string;
  sortOrder: number;
  inStock: boolean;
  featured?: boolean;
  specs?: Record<string, string>;
}

export interface UserProfile {
  name: string;
  handle: string;
  avatar: string;
  coverImage?: string;
  bio: string;
  phone: string;
  email: string;
  website: string;
  instagram: string;
  youtube: string;
  twitter: string;
  tiktok: string;
  verified: boolean;
  badgeText: string;
  location: string;
}
