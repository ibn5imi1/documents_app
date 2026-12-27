// بيان العمليات الجارية — من «القوائم المالية»
// من ورقة «بيان العمليات الجارية»: قائمة الدخل الشامل حسب التبويب الوظيفي للمصاريف
//
// القيم من قيود السنة المالية المختارة (والسنة السابقة) في الجهة المستفيدة:
//  - إيراد النشاط الجاري = حسابات 41–45 (دائن ناقص مدين) عدا إيرادات «تغير المخزون» و417.
//  - كلفة الإنتاج المباشرة / غير المباشرة / التسويقية / الإدارية = المصروفات (المجموعة 3 عدا
//    35 و38 و39) حسب مركز الكلفة في سطر القيد: يبدأ بـ 5 أو 6 أو 7 أو 8.
//    المصروف بلا مركز كلفة (مثل مستند الصرف) يُحسب في الخدمات الإدارية والتمويلية (8).
//  - المخزون أول المدة من القيد الافتتاحي، وآخر المدة رصيد آخر السنة.
//  - ضريبة الدخل = المسجلة في القيد الختامي (2585)، أو تقديرية 15% إن لم يُسجَّل.
//
// صف الجدول: [رقم الكشف, رقم الدليل, الاسم, النوع, المفتاح]
import {
  createFinancialStatementPage,
  statementFromRows,
} from "../../core/financialStatement.js";
import { state } from "../../core/state.js";
import { yearLedger, fmt } from "./ledgerData.js";
import {
  activityRevenue,
  costOfSales,
  revenue,
  expense,
  incomeTax,
  oci,
  OCI_CODES,
  incomeNotes,
  keyedValues,
} from "./incomeData.js";

const ROWS = [
  ["", "", "الإيرادات الجارية", "h"],
  ["16", "41 – 45", "إيرادات النشاط الجاري", "", "rev"],
  ["", "", "ينزل كلفة البضاعة المباعة", "h"],
  ["", "5", "كلفة الإنتاج (مباشرة)", "", "cc5"],
  ["", "6", "كلفة الإنتاج (غير مباشرة)", "", "cc6"],
  ["", "", "مخزون إنتاج غير تام أول المدة", "", "wipOpen"],
  ["", "417", "ينزل عوائد مخلفات الإنتاج", "", "scrap"],
  ["", "", "ينزل: مخزون إنتاج غير تام آخر المدة", "", "wipClose"],
  ["", "", "صافي كلفة الإنتاج خلال الفترة", "t", "netProd"],
  ["", "", "مخزون إنتاج تام أول المدة", "", "fgOpen"],
  ["", "", "كلفة الإنتاج المعد للبيع", "t", "prodForSale"],
  ["", "35", "مشتريات بضائع وأراضي بغرض البيع خلال الفترة", "", "purchases"],
  ["", "", "مخزون بضائع وأراضي بغرض البيع أول المدة", "", "goodsOpen"],
  ["", "", "كلفة البضاعة المعدة للبيع", "t", "goodsForSale"],
  ["", "", "كلفة الإنتاج والبضائع والأراضي المعدة للبيع", "t", "allForSale"],
  ["", "", "ينزل: مخزون إنتاج تام آخر المدة", "", "fgClose"],
  ["", "", "ينزل: مخزون بضائع وأراضي بغرض البيع آخر المدة", "", "goodsClose"],
  ["", "36", "كلفة البضاعة المباعة", "t", "cogs"],
  ["", "7", "يضاف : كلفة الخدمات التسويقية", "", "cc7"],
  ["", "", "كلفة النشاط الجاري", "t", "activityCost"],
  ["", "", "فائض (عجز) الإنتاج والمتاجرة", "t", "gross"],
  ["", "8", "ينزل الكلف الخدمات الإدارية والتمويلية", "", "cc8"],
  ["", "", "فائض (عجز) النشاط التشغيلي", "t", "operating"],
  ["", "48 و49", "تضاف الإيرادات التحويلية والاخرى", "", "otherRev"],
  ["", "38 و39", "تنزل: المصروفات التحويلية والاخرى (عدا حـ/ 3851 وحـ/3852)", "", "otherExp"],
  ["", "", "الربح أو (الخسارة) قبل الضريبة", "t", "pbt"],
  ["", "2585", "مصروف ضريبة الدخل", "", "tax"],
  ["", "", "الربح أو (الخسارة) بعد الضريبة", "t", "pat"],
  ["", "264", "الدخل الشامل الآخر", "h"],
  ["", "2641", "مكاسب وخسائر حيازة الاستثمارات المالية غير المحققة", "", "2641"],
  ["", "2642", "مكاسب وخسائر إعادة تصنيف الاستثمارات المالية", "", "2642"],
  ["", "2643", "مكاسب وخسائر إعادة تقييم الأصول", "", "2643"],
  ["", "2644", "مكاسب وخسائر فروقات أسعار الصرف للعمليات الأجنبية", "", "2644"],
  ["", "2645", "مكاسب وخسائر تدوير الوفر الضريبي", "", "2645"],
  ["", "", "مجموع الدخل الشامل الآخر", "t", "totOci"],
  ["", "", "إجمالي الدخل الشامل", "t", "totalIncome"],
  ["", "", "** ربح الفترة موزع إلى:", "h"],
  ["", "", "- حصة أسهم الشركة الأم", "", "pat"],
  ["", "", "- حصة الحقوق غير المسيطر عليها", "", "zero"],
  ["", "", "** الدخل الشامل موزع إلى:", "h0", "totalIncome"],
  ["", "", "- حصة أسهم الشركة الأم", "", "totalIncome"],
  ["", "", "- حصة الحقوق غير المسيطر عليها", "", "zero"],
];

// مركز الكلفة الوظيفي للسطر: أول رقم من رقم المركز (5 إنتاج مباشر، 6 غير مباشر،
// 7 تسويقي، 8 إداري وتمويلي)؛ بلا مركز أو بمركز آخر → 8
const CENTERS = ["5", "6", "7", "8"];
const centerOf = (line) => (CENTERS.includes(line.cc[0]) ? line.cc[0] : "8");
const FUNCTIONAL_EXCLUDE = ["35", "38", "39"]; // لها صفوف خاصة

function compute(year, dept) {
  const L = yearLedger(year, dept);
  const v = { zero: 0 };
  let unassigned = 0;
  for (const c of CENTERS) {
    v[`cc${c}`] = L.bal("3", {
      phases: ["move"],
      exclude: FUNCTIONAL_EXCLUDE,
      where: (line) => centerOf(line) === c,
    });
  }
  unassigned = L.bal("3", {
    phases: ["move"],
    exclude: FUNCTIONAL_EXCLUDE,
    where: (line) => !CENTERS.includes(line.cc[0]),
  });

  v.rev = activityRevenue(L);
  Object.assign(v, costOfSales(L, v.cc5 + v.cc6));
  v.activityCost = v.cogs + v.cc7;
  v.gross = v.rev - v.activityCost;
  v.operating = v.gross - v.cc8;
  v.otherRev = revenue(L, ["48", "49"]);
  v.otherExp = expense(L, ["38", "39"]);
  v.pbt = v.operating + v.otherRev - v.otherExp;
  const taxInfo = incomeTax(L, v.pbt);
  v.tax = taxInfo.tax;
  v.pat = v.pbt - v.tax;
  for (const code of OCI_CODES) v[code] = oci(L, code);
  v.totOci = OCI_CODES.reduce((s, c) => s + v[c], 0);
  v.totalIncome = v.pat + v.totOci;

  const notes = incomeNotes(L, taxInfo, null, v.pat);
  if (unassigned)
    notes.push(
      `مصروفات بلا مركز كلفة (5–8) بمبلغ ${fmt(unassigned)} حُسبت ضمن الخدمات الإدارية والتمويلية (8).`,
    );
  return { v, notes };
}

function buildTable({ dept }) {
  const year = Number(state.year) || new Date().getFullYear();
  const cur = compute(year, dept);
  const prev = compute(year - 1, dept);
  return statementFromRows(ROWS, {
    years: [year, year - 1],
    notes: cur.notes,
    values: keyedValues(cur.v, prev.v),
  });
}

export default createFinancialStatementPage({
  id: "page-fs-current-ops-statement",
  title: "بيان العمليات الجارية",
  filter: "none",
  buildTable,
});
