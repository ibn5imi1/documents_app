// ledgerData — قراءة القيود لـ«القوائم المالية»
// كل قائمة تُحسب من مستندات الصرف ومستندات القيد المحفوظة في الجهة المستفيدة المختارة،
// لسنة مالية واحدة (كانون الثاني إلى كانون الأول). المستندات البطالة لا تدخل.
// وصولات القبض لا تدخل مباشرة (تدخل عن طريق «قيد إثبات الإيرادات») — مثل سجل الأستاذ والموازين.
//
// كل سطر يُصنَّف إلى مرحلة:
//   opening = القيد الافتتاحي (أرصدة أول المدة)
//   move    = حركة السنة (مستندات الصرف وكل قيود اليومية عدا الافتتاحي والغلق)
//   close   = قيود الغلق الأربعة (غلق المصروفات، غلق الإيرادات، الضريبة، غلق النشاط الجاري)
import { loadRows } from "../../core/storage.js";
import {
  OPENING_TYPE,
  CLOSING_TYPES,
  TAX_TYPE,
  ACTIVITY_CLOSE_TYPE,
} from "../../core/state.js";
import { STORE_KEY as PAYMENT_STORE } from "../documents/payment.js";
import { STORE_KEY as JOURNAL_STORE } from "../documents/journal.js";

// المبالغ بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
export const toMilli = (n) => Math.round((Number(n) || 0) * 1000);
export const toDinar = (m) => m / 1000 || 0; // || 0 حتى لا يظهر «-0»

export const TAX_ACCOUNT = "2585"; // مخصص ضريبة الدخل (القيد الختامي)
export const ACTIVITY_ACCOUNT = "2691"; // النشاط الجاري
export const SURPLUS_ACCOUNT = "2631"; // الفائض المتراكم
export const DEFICIT_ACCOUNT = "2632"; // العجز المتراكم
export const LEGAL_RESERVE_ACCOUNT = "2625"; // الاحتياطي القانوني
export const CASH_ACCOUNT = "134"; // النقود
export const TAX_RATE = 15; // نفس نسبة القيد الختامي في مستند القيد

const yearOf = (date) => String(date ?? "").slice(0, 4);

// رقم الدليل (أو قائمة أرقام) يشمل كل الحسابات التابعة له
const codesOf = (code) => (Array.isArray(code) ? code : [code]).map(String);
export const startsWithAny = (number, codes) =>
  codesOf(codes).some((c) => c && number.startsWith(c));

// من 41 إلى 45 مثلاً: ["41","42","43","44","45"]
export const range = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

function phaseOf(doc, isJournal) {
  if (!isJournal) return "move";
  if (doc.type === OPENING_TYPE) return "opening";
  if (CLOSING_TYPES.includes(doc.type)) return "close";
  return "move";
}

// كل مستندات سنة واحدة في جهة واحدة (بدون الاعتماد على السنة المختارة في الشريط العلوي)
function yearDocs(year, dept) {
  const docs = [];
  for (const [store, isJournal] of [
    [PAYMENT_STORE, false],
    [JOURNAL_STORE, true],
  ]) {
    for (const doc of loadRows(store, dept)) {
      if (!doc || doc.cancelled || yearOf(doc.date) !== String(year)) continue;
      const phase = phaseOf(doc, isJournal);
      const lines = (doc.lines ?? [])
        .map((line) => ({
          acc: String(line.accountNumber ?? "").trim(),
          name: line.accountName ?? "",
          d: toMilli(line.debit),
          c: toMilli(line.credit),
          cc: String(line.costCenter ?? "").trim(), // رقم مركز الكلفة (مستند القيد فقط)
        }))
        .filter((line) => line.acc && (line.d || line.c));
      if (lines.length) docs.push({ type: doc.type ?? "", phase, lines });
    }
  }
  return docs;
}

/**
 * دفتر سنة واحدة لجهة واحدة.
 * bal(code, { phases, side, exclude, only, where }) يرجع رصيداً بالألف:
 *   code    رقم أو قائمة أرقام (تشمل الحسابات التابعة)
 *   phases  المراحل الداخلة (الافتراضي: الكل = رصيد آخر السنة بعد الغلق)
 *   side    "d" مدين ناقص دائن (الافتراضي) أو "c" دائن ناقص مدين
 *   exclude حسابات تابعة لا تدخل
 *   only    "d" مجموع المدين فقط، "c" مجموع الدائن فقط
 *   where   شرط إضافي على السطر (مثل مركز الكلفة)
 */
export function yearLedger(year, dept) {
  const docs = yearDocs(year, dept);
  const lines = docs.flatMap((doc) =>
    doc.lines.map((line) => ({ ...line, phase: doc.phase, type: doc.type })),
  );

  function bal(code, { phases, side = "d", exclude = [], only, where } = {}) {
    let sum = 0;
    for (const line of lines) {
      if (phases && !phases.includes(line.phase)) continue;
      if (!startsWithAny(line.acc, code)) continue;
      if (exclude.length && startsWithAny(line.acc, exclude)) continue;
      if (where && !where(line)) continue;
      if (only === "d") sum += line.d;
      else if (only === "c") sum += line.c;
      else sum += line.d - line.c;
    }
    return side === "c" && !only ? -sum : sum;
  }

  const typeLines = (type) => lines.filter((line) => line.type === type);
  const creditTo = (list, acc) =>
    list.filter((l) => l.acc.startsWith(acc)).reduce((s, l) => s + l.c - l.d, 0);

  // قيد غلق النشاط الجاري: ما وُزّع فعلاً (الفائض 2631، الاحتياطي 2625، العجز 2632)
  const activityLines = typeLines(ACTIVITY_CLOSE_TYPE);
  const activity = activityLines.length
    ? {
        surplus: creditTo(activityLines, SURPLUS_ACCOUNT),
        reserve: creditTo(activityLines, LEGAL_RESERVE_ACCOUNT),
        deficit: -creditTo(activityLines, DEFICIT_ACCOUNT),
      }
    : null;

  // القيد الختامي: مبلغ ضريبة الدخل المسجَّل فعلاً (دائن 2585)
  const taxLines = typeLines(TAX_TYPE);
  const tax = taxLines.length ? creditTo(taxLines, TAX_ACCOUNT) : null;

  // نتيجة السنة التي لم تُغلق بعد: رصيد المصروفات والإيرادات والنشاط الجاري (دائن ناقص مدين)
  // بعد الغلق الكامل تصبح صفراً لأنها انتقلت إلى 2631 / 2625 / 2632
  const unclosedResult = bal(["3", "4", ACTIVITY_ACCOUNT], { side: "c" });

  // الحسابات التي لها رصيد آخر السنة (للتدقيق: هل لكل رصيد مكان في القائمة؟)
  function balancesByAccount(phases) {
    const map = new Map();
    for (const line of lines) {
      if (phases && !phases.includes(line.phase)) continue;
      const row = map.get(line.acc) ?? { name: line.name, net: 0 };
      row.net += line.d - line.c;
      map.set(line.acc, row);
    }
    return map;
  }

  return {
    year: String(year),
    docs,
    lines,
    hasData: lines.length > 0,
    closed: Boolean(activity),
    activity,
    tax,
    unclosedResult,
    bal,
    balancesByAccount,
  };
}

// تنسيق رقم للملاحظات: 1,234.5
export const fmt = (m) =>
  toDinar(m).toLocaleString("en-US", { maximumFractionDigits: 3 });
