// incomeData — أرقام قوائم الدخل (بيان العمليات الجارية، كشف العمليات الجارية، عمليات جارية)
// كلها من حركة السنة قبل الغلق (قيود الغلق تُصفّر المصروفات والإيرادات فلا تدخل)،
// والمخزون أول المدة من القيد الافتتاحي وآخر المدة من رصيد آخر السنة.
import {
  range,
  fmt,
  TAX_RATE,
} from "./ledgerData.js";

const MOVE = ["move"]; // حركة السنة فقط (بدون الافتتاحي وقيود الغلق)

// حسابات المخزون (حسب الدليل المحاسبي)
export const STOCK = {
  wip: ["13162", "13163"], // مخزون الإنتاج غير التام + أعمال تحت التنفيذ
  finished: ["13161"], // مخزون الإنتاج التام
  goods: ["1317"], // مخزون البضائع والأراضي بغرض البيع
};

// إيرادات «تغير المخزون» في الدليل: لا تدخل في إيراد النشاط في القوائم التي تحسب
// كلفة البضاعة المباعة من المخزون أول وآخر المدة (حتى لا يُحسب التغير مرتين)
export const STOCK_CHANGE_REVENUES = [
  "4112", "4113", "4122", "4123", "4132", "4142", "4143", "4152", "4153", "422",
];
export const SCRAP_REVENUE = "417"; // إيراد بيع مخلفات (ينزل من كلفة الإنتاج)
export const PRODUCTION_FEES = "3841"; // رسوم إنتاج

// إيراد / مصروف حركة السنة
export const revenue = (L, code, exclude = []) =>
  L.bal(code, { phases: MOVE, side: "c", exclude });
export const expense = (L, code, exclude = []) =>
  L.bal(code, { phases: MOVE, side: "d", exclude });

// المخزون: أول المدة (القيد الافتتاحي) وآخر المدة (رصيد آخر السنة)
export const stockOpen = (L, codes) => L.bal(codes, { phases: ["opening"] });
export const stockClose = (L, codes) => L.bal(codes);

// كلفة البضاعة المباعة بالطريقة الموجودة في الملف:
// كلفة الإنتاج + غير تام أول المدة − المخلفات − غير تام آخر المدة = صافي كلفة الإنتاج
// + تام أول المدة = المعد للبيع، ومشتريات البضائع + بضائع أول المدة = البضاعة المعدة للبيع
// والمجموع − تام آخر المدة − بضائع آخر المدة = كلفة البضاعة المباعة
export function costOfSales(L, productionCost) {
  const v = {
    prodCost: productionCost,
    wipOpen: stockOpen(L, STOCK.wip),
    scrap: revenue(L, SCRAP_REVENUE),
    wipClose: stockClose(L, STOCK.wip),
    fgOpen: stockOpen(L, STOCK.finished),
    purchases: expense(L, "35"),
    goodsOpen: stockOpen(L, STOCK.goods),
    fgClose: stockClose(L, STOCK.finished),
    goodsClose: stockClose(L, STOCK.goods),
  };
  v.netProd = v.prodCost + v.wipOpen - (v.scrap + v.wipClose);
  v.prodForSale = v.netProd + v.fgOpen;
  v.goodsForSale = v.purchases + v.goodsOpen;
  v.allForSale = v.prodForSale + v.goodsForSale;
  v.cogs = v.allForSale - (v.fgClose + v.goodsClose);
  return v;
}

// إيراد النشاط الجاري 41–45 (بدون تغير المخزون والمخلفات)
export const activityRevenue = (L) =>
  revenue(L, range(41, 45), [...STOCK_CHANGE_REVENUES, SCRAP_REVENUE]);

// ضريبة الدخل: المسجلة فعلاً في «قيد ختامي / إثبات ضريبة الدخل» (دائن 2585)،
// وإن لم يُسجَّل بعد: تقديرية 15% من الربح قبل الضريبة (مثل الاحتساب التلقائي)
export function incomeTax(L, profitBeforeTax) {
  if (L.tax !== null) return { tax: L.tax, estimated: false };
  if (L.closed || profitBeforeTax <= 0) return { tax: 0, estimated: false };
  return {
    tax: Math.round((profitBeforeTax * TAX_RATE) / 100),
    estimated: true,
  };
}

// الدخل الشامل الآخر: حركة حسابات 264 في السنة (دائن ناقص مدين)
export const OCI_CODES = ["2641", "2642", "2643", "2644", "2645"];
export const oci = (L, code) => L.bal(code, { phases: MOVE, side: "c" });

// توزيع الفائض: الفعلي من «قيد غلق النشاط الجاري» إن وُجد،
// وإلا يُحسب مثل الاحتساب التلقائي: 5% احتياطي قانوني و95% فائض متراكم، أو عجز
export function distribution(L, profitAfterTax) {
  if (L.activity) return { ...L.activity, actual: true };
  if (profitAfterTax > 0) {
    const reserve = Math.round((profitAfterTax * 5) / 100 / 1000) * 1000;
    return { reserve, surplus: profitAfterTax - reserve, deficit: 0, actual: false };
  }
  return { reserve: 0, surplus: 0, deficit: -profitAfterTax, actual: false };
}

// ملاحظات مشتركة تحت عنوان القائمة
export function incomeNotes(L, { tax, estimated }, dist, profitAfterTax) {
  const notes = [];
  if (!L.hasData) notes.push(`لا توجد قيود في سنة ${L.year} لهذه الجهة المستفيدة.`);
  if (estimated)
    notes.push(
      `ضريبة الدخل تقديرية (${TAX_RATE}% من الربح قبل الضريبة = ${fmt(tax)}) لأن القيد الختامي لسنة ${L.year} لم يُسجَّل بعد.`,
    );
  if (dist && !dist.actual && L.hasData)
    notes.push(`التوزيع محسوب (5% و95%) لأن قيد غلق النشاط الجاري لسنة ${L.year} لم يُسجَّل بعد.`);
  if (dist?.actual) {
    const total = dist.reserve + dist.surplus - dist.deficit;
    if (total !== profitAfterTax)
      notes.push(
        `تنبيه: ما وُزّع فعلاً في قيد غلق النشاط الجاري (${fmt(total)}) يختلف عن الربح بعد الضريبة في هذه القائمة (${fmt(profitAfterTax)}) — غالباً بسبب تغير المخزون أو حسابات لم تدخل في الغلق.`,
      );
  }
  return notes;
}

// قيمة صف من مفتاحه (الصف: [.., .., .., النوع, المفتاح]) للسنتين الحالية والسابقة
export const keyedValues = (cur, prev) => (row) => {
  const key = row[4];
  const pick = (v) => (key && key in v ? v[key] / 1000 || 0 : 0);
  return [pick(cur), pick(prev)];
};
