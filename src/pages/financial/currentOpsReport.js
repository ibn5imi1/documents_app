// كشف العمليات الجارية — من «القوائم المالية»
// من ورقة «كشف العمليات الجارية العام»: قائمة الدخل الشامل حسب التبويب الطبيعي للمصاريف
//
// القيم من قيود السنة المالية المختارة (والسنة السابقة) في الجهة المستفيدة:
//  - إيراد النشاط الجاري = 41–45 عدا إيرادات «تغير المخزون» و417 (لأن المخزون يُحسب في الكلفة).
//  - كل مصروف = رصيد حسابه في حركة السنة (مدين ناقص دائن) قبل قيود الغلق.
//  - رسوم الإنتاج = 3841 (رسوم إنتاج في الدليل). المصروفات التحويلية والأخرى = 36 و38 و39 عدا 3841،
//    والإيرادات التحويلية والأخرى = 48 و49.
//  - ضريبة الدخل = المسجلة في القيد الختامي (2585)، أو تقديرية 15%.
//  - التوزيع: الفعلي من قيد غلق النشاط الجاري (2625 / 2631 / 2632)، أو محسوب 5% و95%.
import {
  createFinancialStatementPage,
  statementFromRows,
} from "../../core/financialStatement.js";
import { state } from "../../core/state.js";
import { yearLedger } from "./ledgerData.js";
import {
  activityRevenue,
  costOfSales,
  revenue,
  expense,
  incomeTax,
  oci,
  OCI_CODES,
  distribution,
  incomeNotes,
  keyedValues,
  PRODUCTION_FEES,
} from "./incomeData.js";

const GAP = null;
const ROWS = [
  ["", "41- 45", "إيرادات النشاط الجاري", "", "rev"],
  ["", "", "تنزل: كلفة البضاعة المباعة", "h"],
  ["", "31", "الرواتب والأجور", "", "31"],
  ["", "32", "المستلزمات السلعية", "", "32"],
  ["", "33", "المستلزمات الخدمية", "", "33"],
  ["", "34", "مقاولات وخدمات", "", "34"],
  ["", "37", "الاندثارات", "", "37"],
  ["", "3841", "رسوم الإنتاج", "", "fees"],
  ["", "", "مخزون إنتاج غير تام أول المدة", "", "wipOpen"],
  ["", "417", "ينزل: إيرادات بيع مخلفات الإنتاج", "", "scrap"],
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
  ["", "", "مجمل الفائض (العجز) الإنتاج والمتاجرة للنشاط التشغيلي", "t", "gross"],
  ["", "48", "تضاف الإيرادات التحويلية والاخرى", "", "otherRev"],
  ["", "38", "تنزل: المصروفات التحويلية والاخرى(عدا حـ/ 3841)", "", "otherExp"],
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
  ["", "", "** الدخل الشامل موزع إلى:", "h"],
  ["", "", "- حصة أسهم الشركة الأم", "", "totalIncome"],
  ["", "", "- حصة الحقوق غير المسيطر عليها", "", "zero"],
  GAP,
  ["", "", "موزع كما يلي:", "h"],
  ["", "2625", "احتياطي الزامي 5%", "", "reserve"],
  ["", "2631", "فائض متراكم 95%", "", "surplus"],
  ["", "2632", "العجز المتراكم", "", "deficit"],
  ["", "", "المجموع", "t", "distTotal"],
];

function compute(year, dept) {
  const L = yearLedger(year, dept);
  const v = { zero: 0 };
  v.rev = activityRevenue(L);
  for (const code of ["31", "32", "33", "34", "37"]) v[code] = expense(L, code);
  v.fees = expense(L, PRODUCTION_FEES);
  Object.assign(
    v,
    costOfSales(L, v["31"] + v["32"] + v["33"] + v["34"] + v["37"] + v.fees),
  );
  v.gross = v.rev - v.cogs;
  v.otherRev = revenue(L, ["48", "49"]);
  v.otherExp = expense(L, ["36", "38", "39"], [PRODUCTION_FEES]);
  v.pbt = v.gross + v.otherRev - v.otherExp;
  const taxInfo = incomeTax(L, v.pbt);
  v.tax = taxInfo.tax;
  v.pat = v.pbt - v.tax;
  for (const code of OCI_CODES) v[code] = oci(L, code);
  v.totOci = OCI_CODES.reduce((s, c) => s + v[c], 0);
  v.totalIncome = v.pat + v.totOci;

  const dist = distribution(L, v.pat);
  Object.assign(v, { reserve: dist.reserve, surplus: dist.surplus, deficit: dist.deficit });
  v.distTotal = dist.reserve + dist.surplus - dist.deficit;
  return { v, notes: incomeNotes(L, taxInfo, dist, v.pat) };
}

function buildTable({ dept }) {
  const year = Number(state.year) || new Date().getFullYear();
  const cur = compute(year, dept);
  const prev = compute(year - 1, dept);
  return statementFromRows(ROWS, {
    withNo: false,
    nameHeader: "التفاصيل",
    years: [year, year - 1],
    notes: cur.notes,
    values: keyedValues(cur.v, prev.v),
  });
}

export default createFinancialStatementPage({
  id: "page-fs-current-ops-report",
  title: "كشف العمليات الجارية",
  filter: "none",
  buildTable,
});
