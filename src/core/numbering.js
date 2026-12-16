import { loadRows, saveRows, loadVisible, visibleScopes } from "./storage.js";
import { state } from "./state.js";

// ترقيم متسلسل لأي نوع مستند، لكل سنة مالية على حدة:
// - كل سنة مالية تبدأ من 1 (في مستند القيد: رقم 1 = القيد الافتتاحي لتلك السنة).
// - الرقم القادم = أول رقم بعد آخر رقم حُفظ، غير محفوظ مسبقاً.
//   مثال: حُفظ 1..5، ثم كتب المستخدم 9 وحفظه ← القادم 10.
//         ثم كتب 6 وحفظه ← القادم 7 ثم 8، وعند 9 (محفوظ) يتخطاه إلى 10.
// - الأرقام المحذوفة لا تعود تلقائياً.
// - المستندات التي تظهر معاً في قسم واحد (قسمه + "الكل") لا يتكرر رقمها.
// العداد يُحفظ لكل قسم ولكل سنة: docs:<counterStore>-y<السنة>:<القسم>
export function createNumbering({ docsStore, counterStore }) {
  const yearKey = (year) => `${counterStore}-y${year}`;
  const counterOf = (scope, year) => loadRows(yearKey(year), scope)[0]?.last;

  // أرقام المستندات المحفوظة في السنة المختارة (الظاهرة في هذا القسم)
  const usedNumbers = (scope) =>
    new Set(
      loadVisible(docsStore, scope).map((doc) => parseInt(doc.number, 10) || 0),
    );

  // آخر رقم حُفظ في هذه السنة. السنة التي لم يُسجَّل لها عداد بعد
  // (بيانات قديمة قبل هذا التعديل): نبدأ من أكبر رقم موجود فيها
  function lastSaved(scope, used) {
    const counters = visibleScopes(scope)
      .map((s) => counterOf(s, state.year))
      .filter((n) => Number.isFinite(Number(n)))
      .map(Number);
    if (counters.length) return Math.max(...counters);
    return Math.max(0, ...used);
  }

  return {
    // الرقم القادم في القسم scope (للسنة المالية المختارة)
    next(scope) {
      const used = usedNumbers(scope);
      let n = lastSaved(scope, used) + 1;
      while (used.has(n)) n++; // الرقم محفوظ سابقاً: نتخطاه
      return n;
    },

    // حفظ مستند جديد بالرقم number: يصبح هو «آخر رقم»، فيكمل الاقتراح بعده
    // (حتى لو كان أصغر من الرقم السابق، كما في المثال أعلاه)
    markSaved(scope, number) {
      const n = parseInt(number, 10);
      if (Number.isFinite(n) && n > 0)
        saveRows(yearKey(state.year), scope, [{ last: n }]);
    },

    // عند الحذف أو التعديل: الرقم الأكبر من آخر رقم يرفعه (حتى لا يعود الرقم المحذوف)
    reserve(scope, number) {
      const n = parseInt(number, 10);
      const last = lastSaved(scope, usedNumbers(scope));
      if (Number.isFinite(n) && n > last)
        saveRows(yearKey(state.year), scope, [{ last: n }]);
    },
  };
}
