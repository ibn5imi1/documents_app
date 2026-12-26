// كشف التدفق النقدي — من «القوائم المالية»
// من ورقة «كشف التدفق النقدي» في ملف التنظيم وفق المعايير الدولية
// الأعمدة: رقم الدليل | اسم الحساب | دينار (البند) | دينار (المجموع) | دينار (الصافي)
//
// الطريقة المباشرة من حركة النقود فعلاً: كل مستند (صرف أو قيد) فيه حساب نقود (134 وتوابعه)
// يُوزَّع مبلغ النقد الداخل أو الخارج فيه على الحسابات المقابلة في نفس المستند (بنسبة مبالغها)،
// ثم يذهب كل حساب مقابل إلى بنده في الكشف حسب رقمه (قائمة BUCKETS).
// لذلك: رصيد النقد آخر المدة = رصيد أول المدة (القيد الافتتاحي) + صافي التدفقات، ويطابق رصيد 134.
// التحويل بين حسابات النقود نفسها لا يُعد تدفقاً.
import {
  createFinancialStatementPage,
  gridStatement,
} from "../../core/financialStatement.js";
import { state } from "../../core/state.js";
import {
  yearLedger,
  toDinar,
  fmt,
  range,
  startsWithAny,
  CASH_ACCOUNT,
} from "./ledgerData.js";

const GAP = null;

/* ================== بنود الكشف ==================
   لكل بند: الحسابات المقابلة التي تدخل فيه (codes)، وما يُستثنى (exclude)،
   و dir: "in" بنود النقد المستلم (الموجب = داخل)، "out" بنود المدفوعات (الموجب = خارج)،
   و only: "in"/"out" إذا كان البند لاتجاه واحد فقط (مثل القروض: المستلمة والمسددة).
   الترتيب مهم: أول بند يطابق الحساب هو الذي يأخذه. */
const BUCKETS = [
  // الأنشطة الاستثمارية والتمويلية أولاً (أرقام أدق)
  { key: "invSalePpe", codes: ["111", "113", "116", "117"], dir: "in", only: "in" },
  { key: "invSaleProperty", codes: ["112"], dir: "in", only: "in" },
  { key: "invSaleBio", codes: ["114"], dir: "in", only: "in" },
  { key: "invLoansBack", codes: ["1151"], dir: "in", only: "in" },
  { key: "invSaleInvest", codes: ["1152"], dir: "in", only: "in" },
  { key: "invFairGain", codes: ["4392"], dir: "in" },
  { key: "invCapGain", codes: ["491"], dir: "in" },
  { key: "invSaleCapex", codes: ["12", "15"], dir: "in", only: "in" },
  { key: "invNonCurDebtors", codes: ["1325"], dir: "in" },
  { key: "invCapex", codes: ["11", "12", "15"], dir: "out", only: "out" },
  { key: "invNonCurCreditors", codes: ["2325"], dir: "out" },
  { key: "invShortLoans", codes: ["1351"], dir: "out" },
  { key: "invShortInvest", codes: ["1352"], dir: "out" },
  { key: "invCapLoss", codes: ["393"], dir: "out" },
  { key: "finGrants", codes: ["482"], dir: "in" },
  { key: "finShares", codes: ["261"], dir: "in", only: "in" },
  { key: "finLoans", codes: ["2351", "215", "234"], dir: "in", only: "in" },
  { key: "finCentral", codes: ["382"], dir: "out" },
  { key: "finSharesBack", codes: ["261"], dir: "out", only: "out" },
  { key: "finLoansBack", codes: ["2351", "215", "234"], dir: "out", only: "out" },
  { key: "finDividends", codes: ["2328"], dir: "out" },
  { key: "finReserves", codes: ["262"], dir: "out" },
  { key: "fx", codes: ["4395"], dir: "in" },
  // الأنشطة التشغيلية
  { key: "opRevenue", codes: range(41, 45), dir: "in" },
  { key: "opTransferRev", codes: ["48"], dir: "in" },
  { key: "opOtherRev", codes: ["49"], dir: "in" },
  { key: "opDebtors", codes: ["13", "14", "18", "19", "2"], exclude: ["131", "23", "24", "25", "28", "29"], dir: "in" },
  { key: "opUses", codes: ["31", "32", "33", "34", "35", "36", "37"], dir: "out" },
  { key: "opTransferExp", codes: ["38", "39"], exclude: ["384"], dir: "out" },
  { key: "opStock", codes: ["131"], dir: "out" },
  { key: "opTaxes", codes: ["384"], dir: "out" },
  { key: "opCreditors", codes: ["23", "24", "25", "28", "29"], dir: "out" },
];

// بند الحساب المقابل حسب رقمه واتجاه النقد ("in" داخل / "out" خارج)
function bucketOf(acc, flowDir) {
  for (const b of BUCKETS) {
    if (b.only && b.only !== flowDir) continue;
    if (!startsWithAny(acc, b.codes)) continue;
    if (b.exclude && startsWithAny(acc, b.exclude)) continue;
    return b;
  }
  return null;
}

const isCash = (acc) => acc.startsWith(CASH_ACCOUNT);

/* ================== حساب التدفقات ================== */
function computeFlows(L) {
  const v = Object.fromEntries(BUCKETS.map((b) => [b.key, 0]));
  let unmatched = 0;
  for (const doc of L.docs) {
    if (doc.phase === "opening") continue; // الرصيد الافتتاحي ليس تدفقاً
    const cashNet = doc.lines
      .filter((l) => isCash(l.acc))
      .reduce((s, l) => s + l.d - l.c, 0); // موجب = نقد داخل
    if (!cashNet) continue;
    const flowDir = cashNet > 0 ? "in" : "out";
    // الحسابات المقابلة: الدائنة عند دخول النقد، والمدينة عند خروجه
    const others = doc.lines
      .filter((l) => !isCash(l.acc))
      .map((l) => ({ acc: l.acc, w: flowDir === "in" ? l.c - l.d : l.d - l.c }))
      .filter((l) => l.w > 0);
    const weight = others.reduce((s, l) => s + l.w, 0);
    if (!weight) {
      unmatched += cashNet;
      continue;
    }
    let left = cashNet;
    others.forEach((l, i) => {
      // آخر سطر يأخذ الباقي حتى لا يضيع شيء من التقريب
      const part = i === others.length - 1 ? left : Math.round((cashNet * l.w) / weight);
      left -= part;
      const b = bucketOf(l.acc, flowDir);
      if (!b) {
        unmatched += part;
        return;
      }
      // بنود المستلم: الموجب داخل، وبنود المدفوعات: الموجب خارج
      v[b.key] += b.dir === "in" ? part : -part;
    });
  }
  v.unmatched = unmatched;

  const sum = (...keys) => keys.reduce((s, k) => s + v[k], 0);
  v.opIn = sum("opRevenue", "opTransferRev", "opOtherRev", "opDebtors");
  v.opOut = sum("opUses", "opTransferExp", "opStock", "opTaxes", "opCreditors");
  v.opNet = v.opIn - v.opOut;
  v.invIn = sum(
    "invSalePpe", "invSaleProperty", "invSaleBio", "invLoansBack", "invSaleInvest",
    "invFairGain", "invCapGain", "invSaleCapex", "invNonCurDebtors",
  );
  v.invOut = sum("invCapex", "invNonCurCreditors", "invShortLoans", "invShortInvest", "invCapLoss");
  v.invNet = v.invIn - v.invOut;
  v.finIn = sum("finGrants", "finShares", "finLoans");
  v.finOut = sum("finReserves", "finCentral", "finSharesBack", "finLoansBack", "finDividends");
  v.finNet = v.finIn - v.finOut;
  v.allNet = v.opNet + v.invNet + v.finNet + unmatched;
  v.cashOpen = L.bal(CASH_ACCOUNT, { phases: ["opening"] });
  v.cashClose = v.allNet + v.fx + v.cashOpen;
  v.cashBooks = L.bal(CASH_ACCOUNT);
  return v;
}

/* ================== صفوف الكشف ==================
   [النوع, رقم الدليل, الاسم, مفتاح عمود البند, مفتاح عمود المجموع, مفتاح عمود الصافي] */
const ROWS = [
  ["h", "", "التدفقات النقدية من النشاطات التشغيلية :"],
  ["h", "", "النقد المستلم من :-"],
  ["", "41– 45", "إيرادات النشاط الجاري (عدا حـ/4384، 4385، 439)", "opRevenue"],
  ["", "48", "إيرادات التحويلية (عدا حـ/482، 487)", "opTransferRev"],
  ["", "49", "إيرادات أخرى (عدا حـ/ 493)", "opOtherRev"],
  ["", "132", "المدينون (عدا حـ/1325)", "opDebtors"],
  ["t", "", "", "", "opIn"],
  ["h", "", "تنزل : المدفوعات النقدية عن :-"],
  ["", "31- 35", "الاستخدامات", "opUses"],
  ["", "38", "المصروفات التحويلية (عدا حـ/382، 384، 385، 387)", "opTransferExp"],
  ["", "131", "المخزون (رصيد آخر الفترة – رصيد أول الفترة)", "opStock"],
  ["", "384", "الضرائب والرسوم", "opTaxes"],
  ["", "232", "الدائنون (عدا حـ/2325 ، 2328)", "opCreditors"],
  ["t", "", "", "", "opOut"],
  GAP,
  ["t", "", "صافي التدفق النقدي عن الأنشطة التشغيلية", "", "", "opNet"],
  ["h", "", "التدفق النقدي عن الأنشطة الاستثمارية :"],
  ["h", "", "النقد المستلم من :-"],
  ["", "111", "بيع الممتلكات والآلات والمعدات (القيمة البيعية المستلمة)", "invSalePpe"],
  ["", "112", "بيع العقارات الاستثمارية", "invSaleProperty"],
  ["", "114", "بيع الأصول الحية", "invSaleBio"],
  ["", "1151", "استرداد القروض الممنوحة والسلف المقدمة", "invLoansBack"],
  ["", "1152", "القيمة النقدية لبيع الاستثمارات", "invSaleInvest"],
  ["", "4392", "أرباح الاستثمارات المالية المصنفة بالقيمة العادلة من خلال الأرباح والخسائر", "invFairGain"],
  ["", "491", "المكاسب الرأسمالية", "invCapGain"],
  ["", "12", "بيع الإنفاق الرأسمالي", "invSaleCapex"],
  ["", "1325", "مدينو النشاط غير الجاري", "invNonCurDebtors"],
  ["t", "", "", "", "invIn"],
  ["h", "", "تنزل: المدفوعات النقدية عن:-"],
  ["", "12", "الإنفاق الرأسمالي", "invCapex"],
  ["", "2325", "دائنو النشاط غير الجاري", "invNonCurCreditors"],
  ["", "1351", "قروض ممنوحة قصيرة الأجل", "invShortLoans"],
  ["", "1352", "الاستثمارات في الأسهم والسندات والأوراق التجارية", "invShortInvest"],
  ["", "393", "الخسائر الرأسمالية", "invCapLoss", "invOut"],
  ["t", "", "صافي التدفق النقدي عن الأنشطة الاستثمارية", "", "", "invNet"],
  GAP,
  ["h", "", "التدفق النقدي عن الأنشطة التمويلية :"],
  ["h", "", "النقد المستلم من :-"],
  ["", "482", "منح تمويلية", "finGrants"],
  ["", "2611", "المتحصلات النقدية من إصدار أسهم وأدوات حقوق الملكية", "finShares"],
  ["", "2351", "قروض مستلمة", "finLoans", "finIn"],
  ["h", "", "تنزل: المدفوعات النقدية عن:-"],
  ["", "", "التدفقات النقدية عن المبالغ المحتجزة في حساب الاحتياطيات", "finReserves"],
  ["", "382", "المساهمة في نفقات الوحدات المركزية", "finCentral"],
  ["", "2611", "المدفوعات النقدية من استرداد الأسهم وأدوات حقوق الملكية", "finSharesBack"],
  ["", "2351", "تسديد القروض المستلمة", "finLoansBack"],
  ["", "2328", "الأرباح الموزعة", "finDividends", "finOut"],
  ["t", "", "صافي التدفق النقدي عن الأنشطة التمويلية", "", "", "finNet"],
  GAP,
  ["t", "", "صافي التدفق النقدي عن الأنشطة الثلاث(التشغيلية ، الاستثمارية ، التمويلية)", "", "", "allNet"],
  ["", "4395", "أثر التغيرات في سعر الصرف على النقد ومعادلاته", "", "", "fx"],
  ["", "", "يضاف : رصيد النقد كما في 1/1", "", "", "cashOpen"],
  ["t", "", "رصيد النقد كما في 31/12", "", "", "cashClose"],
];

function buildTable({ dept }) {
  const year = Number(state.year) || new Date().getFullYear();
  const L = yearLedger(year, dept);
  const v = computeFlows(L);
  const cell = (key) => (key ? toDinar(v[key]) : "");

  const rows = ROWS.map((row) => {
    if (!row) return GAP;
    const [kind, code, name, f = "", h = "", j = ""] = row;
    return [kind, code, name, cell(f), cell(h), cell(j)];
  });

  const notes = [`السنة المالية ${year}`];
  if (!L.hasData) notes.push(`لا توجد قيود في سنة ${year} لهذه الجهة المستفيدة.`);
  if (v.unmatched)
    notes.push(
      `مبلغ ${fmt(v.unmatched)} من حركة النقد لم يُعرف بنده (حسابه المقابل خارج البنود) وأُضيف إلى صافي التدفق للأنشطة الثلاث.`,
    );
  if (v.cashClose !== v.cashBooks)
    notes.push(
      `تنبيه: رصيد النقد المحسوب (${fmt(v.cashClose)}) يختلف عن رصيد حساب النقود 134 في الدفاتر (${fmt(v.cashBooks)}).`,
    );

  return gridStatement({
    notes,
    head: [["رقم الدليل\nالمحاسبي", "اسم الحساب", "دينار", "دينار", "دينار"]],
    rows,
    nameCol: 1,
    widths: [14, 62, 16, 16, 16],
  });
}

export default createFinancialStatementPage({
  id: "page-fs-cash-flow",
  title: "كشف التدفق النقدي",
  filter: "none",
  buildTable,
});
