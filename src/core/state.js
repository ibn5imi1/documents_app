// الأقسام: «الكل» أساسي، وبقية الأقسام تُضاف من «إضافات ← قسم جديد»
// (القاموس يُعدَّل في مكانه، فكل الملفات ترى آخر نسخة)
export const DEPARTMENTS = { all: "الكل" };

// العملات: «دينار» أساسية دائمة، وبقية العملات تُضاف من «إضافات ← عملة جديدة»
export const BUILT_IN_CURRENCIES = ["دينار"];
export const DEFAULT_CURRENCY = "دينار";
export const CURRENCIES = [...BUILT_IN_CURRENCIES];

// أنواع القيد الأساسية. القيد الافتتاحي له قواعد خاصة (المستند رقم 1)
export const OPENING_TYPE = "قيد افتتاحي";
// قيد إثبات الإيرادات: يُملأ من وصولات القبض في فترة (من / إلى)
export const REVENUE_TYPE = "قيد إثبات الإيرادات";
// القيد الختامي: إثبات ضريبة الدخل (فيه «احتساب تلقائي» من رصيد 2691)
export const TAX_TYPE = "قيد ختامي / إثبات ضريبة الدخل";
export const EXPENSES_CLOSE_TYPE = "قيد غلق المصروفات";
export const REVENUES_CLOSE_TYPE = "قيد غلق إيرادات";
export const ACTIVITY_CLOSE_TYPE = "قيد غلق النشاط الجاري";
export const BUILT_IN_ENTRY_TYPES = [
  "قيد يومية عامة",
  OPENING_TYPE,
  REVENUE_TYPE,
  TAX_TYPE,
  EXPENSES_CLOSE_TYPE,
  REVENUES_CLOSE_TYPE,
  ACTIVITY_CLOSE_TYPE,
];

// قيود الغلق: لا تدخل في «ميزان المراجعة السنوي (قبل الغلق)»
export const CLOSING_TYPES = [
  TAX_TYPE,
  EXPENSES_CLOSE_TYPE,
  REVENUES_CLOSE_TYPE,
  ACTIVITY_CLOSE_TYPE,
];

// أنواع لا تتكرر: مرة واحدة فقط في السنة المالية (القيد الافتتاحي وقيود الغلق)
export const ONCE_PER_YEAR_TYPES = [OPENING_TYPE, ...CLOSING_TYPES];

// بعد «قيد غلق المصروفات» أو «قيد غلق إيرادات» لا يُضاف أي مستند جديد
// (صرف أو قبض أو قيد) إلا قيود الغلق الباقية
export const CLOSING_START_TYPES = [EXPENSES_CLOSE_TYPE, REVENUES_CLOSE_TYPE];

// الأسماء القديمة للأنواع: المستندات المحفوظة بها تُقرأ بالاسم الجديد
export const RENAMED_TYPES = {
  "قيد ختامي": TAX_TYPE,
  "قيد غلق النشاط التجاري": ACTIVITY_CLOSE_TYPE,
};
// الأساسية + المضافة من «إضافات ← نوع قيد جديد»
export const ENTRY_TYPES = [...BUILT_IN_ENTRY_TYPES];

// المناصب (خانات التوقيع في مستند الصرف ومستند القيد):
// «المحاسب» أساسي، وبقية المناصب تُضاف من «إضافات ← منصب جديد»
export const BUILT_IN_POSITIONS = ["المحاسب"];
export const POSITIONS = [...BUILT_IN_POSITIONS];

export const state = {
  dept: "all", // القسم الحالي
  // السنة المالية المختارة (كانون الثاني إلى كانون الأول): كل المستندات والكشوفات
  // تعرض حركات هذه السنة فقط، والترقيم يبدأ من 1 في كل سنة
  year: String(new Date().getFullYear()),
  user: null, // المستخدم الحالي { username, name }
};
