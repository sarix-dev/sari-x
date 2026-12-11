export interface WalletCoinPackage {
  id: number;
  coins: number;
  amount: number;
  bonus: string;
}

export interface WalletCurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export interface OwnerWalletPricingConfig {
  currencyCode: string;
  currencySymbol: string;
  currencyLabel: string;
  packages: WalletCoinPackage[];
  gatewayNote: string;
  updatedAt?: string;
}

export const WALLET_CONFIG_STORAGE_KEY = 'sari_x_wallet_pricing_v1';
export const WALLET_CONFIG_UPDATED_EVENT = 'sari_x_wallet_config_updated';

export const WALLET_CURRENCY_OPTIONS: WalletCurrencyOption[] = [
  { code: 'SAR', symbol: 'ر.س', label: 'ريال سعودي (SAR)' },
  { code: 'USD', symbol: '$', label: 'دولار أمريكي (USD)' },
  { code: 'YER', symbol: 'ر.ي', label: 'ريال يمني (YER)' },
  { code: 'AED', symbol: 'د.إ', label: 'درهم إماراتي (AED)' },
  { code: 'KWD', symbol: 'د.ك', label: 'دينار كويتي (KWD)' },
  { code: 'QAR', symbol: 'ر.ق', label: 'ريال قطري (QAR)' },
  { code: 'EUR', symbol: '€', label: 'يورو (EUR)' },
];

export const DEFAULT_COIN_PACKAGES: WalletCoinPackage[] = [
  { id: 1, coins: 70, amount: 3.99, bonus: '' },
  { id: 2, coins: 350, amount: 19.99, bonus: '+15 مجاناً' },
  { id: 3, coins: 700, amount: 39.99, bonus: '+40 مجاناً' },
  { id: 4, coins: 1400, amount: 79.99, bonus: '+100 مجاناً' },
  { id: 5, coins: 3500, amount: 199.99, bonus: '+300 مجاناً' },
  { id: 6, coins: 17500, amount: 999.0, bonus: '+2,000 VIP' },
];

export const DEFAULT_WALLET_PRICING_CONFIG: OwnerWalletPricingConfig = {
  currencyCode: 'SAR',
  currencySymbol: 'ر.س',
  currencyLabel: 'ريال سعودي (SAR)',
  packages: DEFAULT_COIN_PACKAGES,
  gatewayNote: 'جاهز للربط المباشر مع بوابات الدفع المعتمدة لاحقاً',
};

export function readWalletPricingConfig(): OwnerWalletPricingConfig {
  try {
    const raw = localStorage.getItem(WALLET_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_WALLET_PRICING_CONFIG;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_WALLET_PRICING_CONFIG;
    const pkgs: WalletCoinPackage[] = Array.isArray(parsed.packages) && parsed.packages.length > 0
      ? parsed.packages.map((p: Partial<WalletCoinPackage>, idx: number) => {
          const fallback = DEFAULT_COIN_PACKAGES[idx] || DEFAULT_COIN_PACKAGES[0];
          return {
            id: typeof p.id === 'number' ? p.id : fallback.id,
            coins: Math.max(1, Number(p.coins) || fallback.coins),
            amount: Math.max(0.1, Number(p.amount) || fallback.amount),
            bonus: typeof p.bonus === 'string' ? p.bonus : fallback.bonus,
          };
        })
      : DEFAULT_COIN_PACKAGES;

    return {
      currencyCode:
        typeof parsed.currencyCode === 'string' && parsed.currencyCode.trim()
          ? parsed.currencyCode.trim()
          : DEFAULT_WALLET_PRICING_CONFIG.currencyCode,
      currencySymbol:
        typeof parsed.currencySymbol === 'string' && parsed.currencySymbol.trim()
          ? parsed.currencySymbol.trim()
          : DEFAULT_WALLET_PRICING_CONFIG.currencySymbol,
      currencyLabel:
        typeof parsed.currencyLabel === 'string' && parsed.currencyLabel.trim()
          ? parsed.currencyLabel.trim()
          : DEFAULT_WALLET_PRICING_CONFIG.currencyLabel,
      packages: pkgs,
      gatewayNote:
        typeof parsed.gatewayNote === 'string' && parsed.gatewayNote.trim()
          ? parsed.gatewayNote.trim()
          : DEFAULT_WALLET_PRICING_CONFIG.gatewayNote,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return DEFAULT_WALLET_PRICING_CONFIG;
  }
}

export function saveWalletPricingConfig(next: OwnerWalletPricingConfig): OwnerWalletPricingConfig {
  const payload: OwnerWalletPricingConfig = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(WALLET_CONFIG_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage error
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WALLET_CONFIG_UPDATED_EVENT, { detail: payload }));
  }
  return payload;
}

export function formatWalletPrice(amount: number, symbol: string): string {
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString('en-US')
    : amount.toFixed(2);
  if (symbol === '$' || symbol === '€') {
    return `${symbol}${formatted}`;
  }
  return `${formatted} ${symbol}`;
}
