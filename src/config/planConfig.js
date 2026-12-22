export const PLAN_ORDER = ['essential', 'boutique', 'signature', 'elite', 'enterprise'];
export const DEFAULT_PLAN_ID = 'essential';

export const STARTUP_PLANS = [
  {
    id: 'essential',
    name: 'Essential',
    tagline: 'For cafes, lounges & single-stand properties',
    price: '$79',
    period: '/mo',
    badge: null,
    highlight: false,
    ctaLabel: 'Apply for Essential',
    features: [
      '1 valet stand & single arrival entrance',
      'Instant digital QR Valet Pass (no app required)',
      '4-angle arrival inspection photos & notes',
      'Anti-theft 4-digit Handover PIN security',
      'Live Dispatch queue & real-time guest status',
    ],
    i18n: {
      ar: {
        tagline: 'للمقاهي واللاونجات والمنشآت ذات المدخل الواحد',
        period: '/شهرياً',
        ctaLabel: 'تقديم لباقة Essential',
        features: [
          'منصة صف واحدة ومدخل وصول واحد',
          'بطاقة صف رقمية فورية عبر QR (بدون تطبيق)',
          'تصوير فحص استلام من 4 زوايا مع الملاحظات',
          'حماية ضد السرقة برمز تسليم سري من 4 أرقام',
          'لوحة توزيع مباشرة وحالة حية للضيف',
        ],
      },
      he: {
        tagline: 'לבתי קפה, לאונג׳ים ונכסים עם כניסה אחת',
        period: '/חודש',
        ctaLabel: 'בקשה למסלול Essential',
        features: [
          'עמדת ואלה אחת וכניסת הגעה אחת',
          'כרטיס ואלה דיגיטלי מיידי ב-QR (ללא אפליקציה)',
          'צילומי בדיקת קבלה מ-4 זוויות והערות',
          'קוד מסירה סודי בן 4 ספרות נגד גניבה',
          'תור הפעלה חי וסטטוס בזמן אמת לאורח',
        ],
      },
    },
    gates: {
      liveParkingMap: false,
      floorMapEditor: false,
      staffRatings: false,
      washEvPipeline: false,
      vipBlackCard: false,
      analyticsReports: false,
      hostessSync: false,
      multiEntranceRouting: false,
      customBranding: false,
      multiProperty: false,
    },
  },
  {
    id: 'boutique',
    name: 'Boutique',
    tagline: 'For fine dining & boutique hotels',
    price: '$149',
    period: '/mo',
    badge: null,
    highlight: false,
    ctaLabel: 'Apply for Boutique',
    features: [
      'Everything in Essential',
      'Live Visual Parking Map & Floor Map Editor',
      'Multi-shift valet attendant tracking',
      'Guest Valet Ratings & staff leaderboard',
      '12-language guest experience with full RTL',
    ],
    i18n: {
      ar: {
        tagline: 'للمطاعم الفاخرة وفنادق البوتيك',
        period: '/شهرياً',
        ctaLabel: 'تقديم لباقة Boutique',
        features: [
          'كل مزايا باقة Essential',
          'خريطة مواقف مرئية مباشرة ومحرر مخطط الطوابق',
          'تتبع ورديات موظفي الصف المتعددة',
          'تقييمات الضيوف ولوحة تميّز فريق الصف',
          'تجربة ضيف بـ 12 لغة مع دعم كامل للعربية',
        ],
      },
      he: {
        tagline: 'למסעדות שף ומלונות בוטיק',
        period: '/חודש',
        ctaLabel: 'בקשה למסלול Boutique',
        features: [
          'כל היכולות של מסלול Essential',
          'מפת חניון ויזואלית חיה ועורך מפת אזורים',
          'מעקב משמרות צוות ואלה מרובה',
          'דירוגי אורחים וטבלת ביצועי צוות',
          'חוויית אורח ב-12 שפות כולל תמיכת RTL מלאה',
        ],
      },
    },
    gates: {
      liveParkingMap: true,
      floorMapEditor: true,
      staffRatings: true,
      washEvPipeline: false,
      vipBlackCard: false,
      analyticsReports: false,
      hostessSync: false,
      multiEntranceRouting: false,
      customBranding: false,
      multiProperty: false,
    },
  },
  {
    id: 'signature',
    name: 'Signature',
    tagline: 'For luxury hotels & busy destinations',
    price: '$249',
    period: '/mo',
    badge: 'Most Popular',
    highlight: true,
    ctaLabel: 'Apply for Signature',
    features: [
      'Everything in Boutique',
      '1-Tap Wash & EV Charging upsell pipeline',
      'VIP & Black Card priority arrival desk',
      'Executive Analytics, speed & revenue reports',
      'Hostess table-to-curb vehicle pre-staging',
    ],
    i18n: {
      ar: {
        tagline: 'للفنادق الفاخرة والوجهات عالية الإقبال',
        period: '/شهرياً',
        badge: 'الأكثر طلباً',
        ctaLabel: 'تقديم لباقة Signature',
        features: [
          'كل مزايا باقة Boutique',
          'مسار مبيعات الغسيل وشحن EV بلمسة واحدة',
          'مكتب أولوية VIP وحاملي البطاقة السوداء',
          'تقارير إدارية للسرعة والعوائد والأداء',
          'تجهيز مسبق للسيارة بالتزامن مع طاولة المطعم',
        ],
      },
      he: {
        tagline: 'למלונות יוקרה ויעדים עמוסים',
        period: '/חודש',
        badge: 'הפופולרי ביותר',
        ctaLabel: 'בקשה למסלול Signature',
        features: [
          'כל היכולות של מסלול Boutique',
          'מערך שטיפה וטעינת EV בלחיצה אחת להגדלת הכנסות',
          'דלפק עדיפות ל-VIP ובעלי כרטיס Black',
          'דוחות מנהלים, מהירות הגשה והכנסות',
          'סנכרון מארחת לקידום הרכב מראש לפני החשבון',
        ],
      },
    },
    gates: {
      liveParkingMap: true,
      floorMapEditor: true,
      staffRatings: true,
      washEvPipeline: true,
      vipBlackCard: true,
      analyticsReports: true,
      hostessSync: true,
      multiEntranceRouting: false,
      customBranding: false,
      multiProperty: false,
    },
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'For 5-star resorts & multi-zone towers',
    price: '$449',
    period: '/mo',
    badge: '5-Star Standard',
    highlight: false,
    ctaLabel: 'Apply for Elite',
    features: [
      'Everything in Signature',
      'Multi-zone garage & multi-entrance routing',
      'Unlimited valet, hostess & wash bay staff',
      'Custom property branding on guest passes',
      'Priority white-glove launch onboarding',
    ],
    i18n: {
      ar: {
        tagline: 'لمنتجعات الـ 5 نجوم والأبراج متعددة المناطق',
        period: '/شهرياً',
        badge: 'معيار 5 نجوم',
        ctaLabel: 'تقديم لباقة Elite',
        features: [
          'كل مزايا باقة Signature',
          'توجيه متعدد المداخل ومناطق المواقف',
          'عدد غير محدود من موظفي الصف والاستقبال والغسيل',
          'هوية منشأتك المخصصة على بطاقات الضيوف',
          'إعداد وإطلاق خاص بأولوية قصوى',
        ],
      },
      he: {
        tagline: 'לריזורטים 5 כוכבים ומגדלים מרובי אזורים',
        period: '/חודש',
        badge: 'סטנדרט 5 כוכבים',
        ctaLabel: 'בקשה למסלול Elite',
        features: [
          'כל היכולות של מסלול Signature',
          'ניתוב מרובה אזורים ומרובה כניסות',
          'ללא הגבלת אנשי ואלה, מארחות ושטיפה',
          'מיתוג מותאם של הנכס על כרטיסי האורחים',
          'הטמעה והשקה מועדפת בליווי צמוד',
        ],
      },
    },
    gates: {
      liveParkingMap: true,
      floorMapEditor: true,
      staffRatings: true,
      washEvPipeline: true,
      vipBlackCard: true,
      analyticsReports: true,
      hostessSync: true,
      multiEntranceRouting: true,
      customBranding: true,
      multiProperty: false,
    },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'For hotel groups, casinos & portfolios',
    price: 'Custom',
    period: '',
    badge: 'Portfolio',
    highlight: false,
    ctaLabel: 'Contact Sales',
    features: [
      'Everything in Elite across multiple properties',
      'Group-wide executive reporting & SLA',
      'Bespoke concierge & arrival workflows',
      'Dedicated hospitality account manager',
      'Tailored portfolio billing & onboarding',
    ],
    i18n: {
      ar: {
        tagline: 'لمجموعات الفنادق والمنتجعات والمحافظ العقارية',
        price: 'حسب الطلب',
        period: '',
        badge: 'للمجموعات',
        ctaLabel: 'تواصل مع المبيعات',
        features: [
          'كل مزايا باقة Elite عبر منشآت متعددة',
          'تقارير تنفيذية موحدة للمجموعة واتفاقية SLA',
          'تخصيص كامل لتجربة الكونسيرج والوصول',
          'مدير حساب ضيافة مخصص لمنشآتك',
          'فوترة وإعداد مخصص حسب حجم المجموعة',
        ],
      },
      he: {
        tagline: 'לרשתות מלונות, מתחמים ופורטפוליו נכסים',
        price: 'בהתאמה אישית',
        period: '',
        badge: 'רשתות',
        ctaLabel: 'צור קשר למכירות',
        features: [
          'כל היכולות של Elite במספר נכסים במקביל',
          'דוחות הנהלה רוחביים והתחייבות SLA',
          'התאמת תהליכי קונסיירז׳ והגעה ייחודיים',
          'מנהל לקוח ייעודי לענף האירוח',
          'תמחור והטמעה מותאמים לכל הרשת',
        ],
      },
    },
    gates: {
      liveParkingMap: true,
      floorMapEditor: true,
      staffRatings: true,
      washEvPipeline: true,
      vipBlackCard: true,
      analyticsReports: true,
      hostessSync: true,
      multiEntranceRouting: true,
      customBranding: true,
      multiProperty: true,
    },
  },
];

export function getLocalizedPlan(plan, lang) {
  const loc = plan.i18n?.[lang];
  if (!loc) return { ...plan, isLocalized: lang === 'en' };
  return {
    ...plan,
    ...loc,
    isLocalized: true,
  };
}

export function getPlanById(planId) {
  return STARTUP_PLANS.find((p) => p.id === (planId || DEFAULT_PLAN_ID)) || STARTUP_PLANS[0];
}

export function hasPlanFeature(planId, featureKey) {
  const plan = getPlanById(planId);
  return Boolean(plan.gates?.[featureKey]);
}

export function isPlanAtLeast(currentPlanId, requiredPlanId) {
  const currentIdx = PLAN_ORDER.indexOf(currentPlanId || DEFAULT_PLAN_ID);
  const requiredIdx = PLAN_ORDER.indexOf(requiredPlanId || DEFAULT_PLAN_ID);
  return currentIdx >= requiredIdx;
}