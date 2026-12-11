import React, { useState } from 'react';
import { GpsStoreVerification, ProductItem } from '../types.ts';
import { auditComplianceText } from './SariZeroBanEngine.tsx';
import { SariGpsStoreLinker } from './SariFieldVerifiedBadge.tsx';
import {
  MerchantOfferSectorId,
  SECTOR_TO_PRODUCT_CATEGORY,
  savePublishedMarketOffer,
} from '../data/marketUserOffers.ts';
import { audioService } from '../services/audioService.ts';

interface SariMerchantOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublished?: (product: ProductItem, sectorId: MerchantOfferSectorId, customSectorLabel: string) => void;
  onNotify?: (message: string) => void;
}

export const SariMerchantOfferModal: React.FC<SariMerchantOfferModalProps> = ({
  isOpen,
  onClose,
  onPublished,
  onNotify,
}) => {
  const [form, setForm] = useState({
    sector: 'automotive' as MerchantOfferSectorId,
    realEstateSub: 'houses' as 'houses' | 'land' | 'apartments',
    customSector: '',
    dealerName: '',
    model: '',
    priceSAR: '',
    details: '',
    location: '',
    contact: '',
  });
  const [gpsLocation, setGpsLocation] = useState<GpsStoreVerification | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.model.trim() || !form.priceSAR.trim()) {
      setFormError('يرجى إدخال عنوان العرض وسعره.');
      return;
    }

    if (form.sector === 'custom' && !form.customSector.trim()) {
      setFormError('يرجى كتابة اسم مجالك المخصص.');
      return;
    }

    for (const fieldVal of [form.model, form.customSector, form.dealerName, form.details]) {
      if (fieldVal.trim()) {
        const audit = auditComplianceText(fieldVal, true);
        if (!audit.ok) {
          setFormError(audit.reason || 'العنوان يحتوي على اسم علامة مصنّعة أو عبارة محظورة.');
          return;
        }
      }
    }

    const sectorMeta = SECTOR_TO_PRODUCT_CATEGORY[form.sector];
    const realEstateLabelMap = {
      houses: 'العقارات · بيوت',
      land: 'العقارات · أراضي',
      apartments: 'العقارات · شقق',
    } as const;
    const resolvedCategoryLabel =
      form.sector === 'custom'
        ? form.customSector.trim()
        : form.sector === 'realestate'
        ? form.customSector.trim() || realEstateLabelMap[form.realEstateSub]
        : form.customSector.trim() || sectorMeta.label;
    const resolvedImage =
      form.sector === 'realestate' && form.realEstateSub !== 'houses'
        ? '/src/assets/images/realestate_residential_tower_1797015459459.jpg'
        : sectorMeta.image;

    const resolvedStoreName =
      form.dealerName.trim() || 'متجر أو معرض مستقل — ساري X';
    const resolvedPrice = Math.max(1, Number(form.priceSAR) || 0);
    const resolvedCity =
      form.location.trim() || (gpsLocation ? 'موقع ميداني موثّق عبر GPS' : 'الرياض / جميع المدن');
    const resolvedPhone = form.contact.trim() || '730344734';
    const isFieldVerified = Boolean(gpsLocation);

    const newProduct: ProductItem = {
      id: `merchant-offer-${Date.now()}`,
      title: form.model.trim(),
      price: resolvedPrice,
      currency: 'ر.س',
      category: sectorMeta.category,
      ...(form.sector === 'realestate' ? { subCategory: form.realEstateSub } : {}),
      categoryLabel: resolvedCategoryLabel,
      image: resolvedImage,
      seller: {
        name: resolvedStoreName,
        verified: true,
        verifiedBadge: 'متجر موثّق في ساري X',
        fieldVerified: isFieldVerified,
        gpsVerification: gpsLocation || undefined,
        rating: 4.9,
        phone: resolvedPhone,
      },
      description:
        form.details.trim() ||
        `عرض مباشر ومستقل من (${resolvedStoreName}) في قطاع ${resolvedCategoryLabel} عبر سوق ساري X المفتوح.`,
      condition: 'جديد',
      availabilityStatus: 'متوفر الآن',
      city: resolvedCity,
      sortOrder: Math.floor(Date.now() / 1000),
      inStock: true,
      featured: true,
      specs: {
        'القطاع': resolvedCategoryLabel,
        'التواجد': resolvedCity,
        'التواصل': resolvedPhone,
        'التوثيق الميداني': isFieldVerified
          ? `موثق ميدانياً (${gpsLocation!.lat.toFixed(4)}, ${gpsLocation!.lng.toFixed(4)})`
          : 'متجر مستقل معتمد',
      },
    };

    savePublishedMarketOffer(newProduct);
    onPublished?.(newProduct, form.sector, resolvedCategoryLabel);
    audioService.playCelebrationSound();

    onNotify?.(
      isFieldVerified
        ? `تم نشر "${newProduct.title}" مع شارة «موثق ميدانياً» عبر GPS بنجاح!`
        : `تم نشر "${newProduct.title}" في السوق المفتوح بنجاح!`
    );

    setForm({
      sector: 'automotive',
      realEstateSub: 'houses',
      customSector: '',
      dealerName: '',
      model: '',
      priceSAR: '',
      details: '',
      location: '',
      contact: '',
    });
    setGpsLocation(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-70 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto no-scrollbar bg-neutral-950 border border-neutral-800 rounded-3xl p-5 shadow-2xl text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
          <div>
            <h3 className="text-sm font-black text-white">نشر عرض جديد في السوق المفتوح</h3>
            <p className="text-[10px] text-neutral-400 mt-0.5">
              أضف تفاصيل عرضك واربط موقع المتجر عبر GPS لتفعيل شارة «موثق ميدانياً»
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
            aria-label="إغلاق نافذة نشر العرض"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/50 text-[11px] font-bold text-rose-200">
              {formError}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">المجال أو النشاط:</label>
            <select
              value={form.sector}
              onChange={(e) => setForm({ ...form, sector: e.target.value as MerchantOfferSectorId })}
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
            >
              <option value="automotive">السيارات والمركبات</option>
              <option value="realestate">العقارات (بيوت، أراضي، شقق)</option>
              <option value="electronics">الإلكترونيات والاتصالات</option>
              <option value="medical">أجهزة طبية</option>
              <option value="parts_gear">التجهيزات والقطع</option>
              <option value="retail_stores">المتاجر والمنتجات</option>
              <option value="services_biz">الخدمات والأعمال</option>
              <option value="creative_media">المحتوى والإبداع</option>
              <option value="custom">مجال مخصص (اكتب نشاطك)</option>
            </select>
          </div>

          {form.sector === 'realestate' && (
            <div>
              <label className="text-xs font-bold text-neutral-300 block mb-1">تصنيف العقار:</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'houses', label: 'بيوت' },
                  { id: 'land', label: 'أراضي' },
                  { id: 'apartments', label: 'شقق' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, realEstateSub: sub.id as 'houses' | 'land' | 'apartments' })
                    }
                    className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      form.realEstateSub === sub.id
                        ? 'bg-cyan-500 text-black border-cyan-400'
                        : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">
              اسم المجال المخصص (اختياري أو عند اختيار مخصص):
            </label>
            <input
              type="text"
              value={form.customSector}
              onChange={(e) => setForm({ ...form, customSector: e.target.value })}
              placeholder="مثال: عقارات، عطور، أجهزة ذكية، صيانة..."
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">
              اسم النشاط، المتجر، أو المعرض المستقل:
            </label>
            <input
              type="text"
              value={form.dealerName}
              onChange={(e) => setForm({ ...form, dealerName: e.target.value })}
              placeholder="مثال: متجر النخبة / معرض القمة المستقل..."
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">
              عنوان العرض أو الفئة والمواصفات (دون أسماء علامات مصنّعة):
            </label>
            <input
              type="text"
              required
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder="مثال: سيارة رياضية كوبيه فئة V8 / هاتف ذكي / خدمة تصميم..."
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">السعر (بالريال السعودي):</label>
            <input
              type="number"
              required
              min={1}
              value={form.priceSAR}
              onChange={(e) => setForm({ ...form, priceSAR: e.target.value })}
              placeholder="1500"
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono focus:border-cyan-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-neutral-300 block mb-1">تفاصيل ومواصفات العرض:</label>
            <input
              type="text"
              value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
              placeholder="أبرز المواصفات أو المزايا..."
              className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-bold text-neutral-300 block mb-1">المدينة / النطاق:</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="الرياض / جدة"
                className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-neutral-300 block mb-1">رقم التواصل السريع:</label>
              <input
                type="text"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="730344734"
                className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 font-mono focus:border-cyan-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* GPS Store Geolocation Linker */}
          <SariGpsStoreLinker value={gpsLocation} onChange={setGpsLocation} />

          <button
            type="submit"
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer shadow-md mt-2 transition-transform active:scale-[0.99]"
          >
            {gpsLocation
              ? 'نشر العرض مع شارة «موثق ميدانياً» في السوق'
              : 'حفظ ونشر العرض في السوق المفتوح'}
          </button>
        </form>
      </div>
    </div>
  );
};
