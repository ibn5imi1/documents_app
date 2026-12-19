import {
  state,
  DEPARTMENTS,
  CLOSING_TYPES,
  CLOSING_START_TYPES,
} from "./state.js";
import { loadRows, visibleScopes } from "./storage.js";
import { todayISO } from "./dates.js";
import { showToast } from "./toast.js";
import { showNotice } from "./confirm.js";

// ===== السنة المالية =====
// - السنة المالية = سنة تاريخ المستند (من 1/1 إلى 12/31).
// - القائمة بجانب «الجهة المستفيدة» تعرض السنوات التي فيها حركات فقط،
//   مع السنة الحالية، والسنة التي تلي آخر سنة مُغلقة (لبدء القيد الافتتاحي الجديد)،
//   والسنة التي قبل أقدم سنة (لإدخال سنة سابقة).
// - السنة تُغلق عندما يكون فيها: قيد غلق المصروفات + قيد غلق الإيرادات
//   + قيد غلق النشاط + القيد الختامي. السنة المغلقة للعرض فقط.

const DOC_STORES = ["payment-vouchers", "journal-vouchers", "receipt-vouchers"];
const JOURNAL_STORE = "journal-vouchers";

export const yearOf = (date) => String(date ?? "").slice(0, 4);
const isYear = (y) => /^\d{4}$/.test(y);
const currentYear = () => String(new Date().getFullYear());

// السنوات التي فيها حركات (كل الجهات المستفيدة)
function yearsWithMovements() {
  const years = new Set();
  for (const store of DOC_STORES) {
    for (const scope of Object.keys(DEPARTMENTS)) {
      for (const doc of loadRows(store, scope)) {
        const y = yearOf(doc.date);
        if (isYear(y)) years.add(y);
      }
    }
  }
  return years;
}

// هل السنة مغلقة؟ (قيود الغلق الأربعة موجودة وغير بطالة، فيما يظهر في هذه الجهة)
export function isYearClosed(year = state.year, dept = state.dept) {
  const types = new Set();
  for (const scope of visibleScopes(dept)) {
    for (const doc of loadRows(JOURNAL_STORE, scope)) {
      if (!doc.cancelled && yearOf(doc.date) === String(year))
        types.add(doc.type);
    }
  }
  return CLOSING_TYPES.every((type) => types.has(type));
}

// قائمة السنوات (الأحدث أولاً)
export function fiscalYears() {
  const years = yearsWithMovements();
  years.add(currentYear());
  // بعد غلق سنة تظهر السنة التي بعدها حتى يبدأ فيها القيد الافتتاحي
  for (const y of [...years]) {
    if (isYearClosed(y)) years.add(String(Number(y) + 1));
  }
  if (isYear(state.year)) years.add(state.year);
  // السنة التي قبل أقدم سنة: لإضافة قيد افتتاحي أو مستندات لسنة سابقة
  // (بعد أول حفظ فيها تصبح سنة بحركات، وتظهر التي قبلها، وهكذا)
  years.add(String(Math.min(...[...years].map(Number)) - 1));
  return [...years].sort((a, b) => b.localeCompare(a));
}

// أنواع القيود المستخدمة في السنة المختارة (غير البطالة) فيما يظهر في الجهة dept.
// exceptId: المستند الجاري تعديله لا يُحسب
export function usedEntryTypes(dept = state.dept, exceptId = null) {
  const types = new Set();
  for (const scope of visibleScopes(dept)) {
    for (const doc of loadRows(JOURNAL_STORE, scope)) {
      if (doc.cancelled || doc.id === exceptId) continue;
      if (yearOf(doc.date) === String(state.year)) types.add(doc.type);
    }
  }
  return types;
}

// بدأ الغلق؟ (فيها قيد غلق المصروفات أو قيد غلق الإيرادات): لا يُضاف بعدها أي مستند
// جديد (صرف أو قبض أو قيد) إلا قيود الغلق الباقية
export function closingStarted(dept = state.dept) {
  const used = usedEntryTypes(dept);
  return CLOSING_START_TYPES.some((type) => used.has(type));
}

export const closingStartedText = () =>
  `بدأ غلق السنة المالية ${state.year} (تم قيد غلق المصروفات أو الإيرادات): لا يمكن إضافة مستند جديد`;

// صفحة إدخال (صرف / قبض): بعد بدء الغلق تُقفل الصفحة للمستند الجديد
// (الصفحة رمادية والمؤشر دائرة عليها خط). editing = true عند تعديل مستند محفوظ
export function applyClosingBlock(pageEl, editing) {
  const blocked = !editing && closingStarted();
  pageEl.classList.toggle("closing-blocked", blocked);
  let banner = pageEl.querySelector(".closing-banner");
  if (!blocked) return banner?.remove();
  if (!banner) {
    banner = document.createElement("div");
    banner.className = "closing-banner";
    pageEl.querySelector(".page-title")?.after(banner) ??
      pageEl.prepend(banner);
  }
  banner.textContent = `🔒 ${closingStartedText()}`;
}

// السنة المختارة مغلقة؟ (للعرض فقط)
export const isLocked = () => isYearClosed(state.year, state.dept);

// يُستدعى قبل أي إضافة/تعديل/حذف: يرجع true ويُظهر تنبيهاً إذا كانت السنة مغلقة
export function blockIfLocked() {
  if (!isLocked()) return false;
  showToast(
    `السنة المالية ${state.year} مغلقة (فيها قيود الغلق والقيد الختامي): للعرض فقط`,
    "delete",
  );
  return true;
}

// التاريخ الافتراضي للمستند الجديد: اليوم إذا كان ضمن السنة المختارة،
// وإلا أول يوم في السنة (سنة قادمة) أو آخر يوم فيها (سنة سابقة)
export function defaultDate() {
  const today = todayISO();
  if (yearOf(today) === state.year) return today;
  return state.year > yearOf(today)
    ? `${state.year}-01-01`
    : `${state.year}-12-31`;
}

// تاريخ المستند يجب أن يكون داخل السنة المالية المختارة (يرجع نص الخطأ أو "")
export function dateYearError(date, label = "المستند") {
  if (!date || yearOf(date) === state.year) return "";
  return `تاريخ ${label} (${yearOf(date)}) خارج السنة المالية المختارة ${state.year}. غيّر التاريخ أو اختر السنة ${yearOf(date)} من الأعلى`;
}

/* ================== القائمة في الشريط العلوي + الطبقة الرمادية ================== */
let select = null;

function fill() {
  const years = fiscalYears();
  if (!years.includes(state.year)) state.year = years[0];
  select.replaceChildren(
    ...years.map((y) => new Option(isYearClosed(y) ? `${y} (مغلقة)` : y, y)),
  );
  select.value = state.year;
}

// السنة المغلقة: طبقة رمادية على الصفحات وشريط «للعرض فقط»
export function applyLock() {
  const locked = isLocked();
  document.body.classList.toggle("year-locked", locked);
  let banner = document.getElementById("year-lock-banner");
  if (!locked) return banner?.remove();
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "year-lock-banner";
    document.getElementById("content")?.prepend(banner);
  }
  banner.textContent = `🔒 السنة المالية ${state.year} مغلقة — للعرض فقط (لا إضافة ولا تعديل ولا حذف)`;
}

export function refreshFiscalYear() {
  if (!select) return;
  fill();
  applyLock();
}

// onChange: ما يحدث بعد تغيير السنة (تحديث الصفحات)
export function initFiscalYear(selectEl, onChange) {
  select = selectEl;
  fill();
  applyLock();
  select.addEventListener("change", () => {
    state.year = select.value;
    applyLock();
    window.dispatchEvent(new Event("year-changed"));
    onChange?.();
    // البيانات الجديدة تظهر بحركة ناعمة
    const content = document.getElementById("content");
    if (content) {
      content.classList.remove("year-fade");
      void content.offsetWidth; // إعادة تشغيل الحركة
      content.classList.add("year-fade");
    }
    // تنبيه: أنت الآن في السنة المالية المختارة
    showNotice(
      "تغيير السنة المالية",
      isLocked()
        ? "أنت الآن في هذه السنة المالية (مغلقة: للعرض فقط)"
        : "أنت الآن في هذه السنة المالية",
      state.year,
    );
  });
  // أي حفظ أو حذف قد يضيف سنة جديدة أو يغلق سنة
  for (const name of [
    "data-refreshed",
    "settings-changed",
    "dept-changed",
    "docs-changed",
  ]) {
    window.addEventListener(name, refreshFiscalYear);
  }
}
