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
export const BUILT_IN_ENTRY_TYPES = [
  "قيد يومية عامة",
  OPENING_TYPE,
  REVENUE_TYPE,
  "قيد ختامي",
  "قيد غلق المصروفات",
  "قيد غلق إيرادات",
  "قيد غلق النشاط التجاري",
];

// قيود الغلق: لا تدخل في «ميزان المراجعة السنوي (قبل الغلق)»
export const CLOSING_TYPES = [
  "قيد ختامي",
  "قيد غلق المصروفات",
  "قيد غلق إيرادات",
  "قيد غلق النشاط التجاري",
];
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
