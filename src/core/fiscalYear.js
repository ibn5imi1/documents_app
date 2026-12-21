import {
  state,
  CLOSING_TYPES,
  CLOSING_START_TYPES,
  ACTIVITY_CLOSE_TYPE,
} from "./state.js";
import { loadRows, saveRows, visibleScopes } from "./storage.js";
import { todayISO } from "./dates.js";
import { showToast } from "./toast.js";
import { showNotice, showDialog } from "./confirm.js";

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

// السنوات التي فيها حركات (في الجهة المستفيدة المختارة فقط)
export function yearsWithMovements(dept = state.dept) {
  const years = new Set();
  for (const store of DOC_STORES) {
    for (const scope of visibleScopes(dept)) {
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
  // قيد غلق النشاط الجاري هو آخر خطوة في الغلق (ولا يُضاف إلا بعد ما قبله بالترتيب،
  // وفي حالة العجز أو الإيراد الصفر قد لا يوجد القيد الختامي أو قيد غلق الإيرادات)
  return types.has(ACTIVITY_CLOSE_TYPE);
}

/* ================== السنوات المضافة يدوياً (إضافات ← سنة مالية جديدة) ================== */
// تُحفظ لكل جهة مستفيدة على حدة، مثل بقية بياناتها
const ADDED_STORE = "setting-fiscal-years";

export const addedYears = (dept = state.dept) =>
  loadRows(ADDED_STORE, dept)
    .map((row) => String(row.year))
    .filter(isYear);

// إضافة سنة مالية للجهة المختارة. لا تُقبل سنة موجودة مسبقاً في قائمتها
export function addFiscalYear(rawYear, dept = state.dept) {
  const year = String(rawYear ?? "")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .trim();
  if (!year) return { ok: false, error: "اكتب السنة المالية أولاً" };
  if (!isYear(year) || Number(year) < 1900 || Number(year) > 2200) {
    return {
      ok: false,
      error: "السنة المالية يجب أن تكون 4 أرقام (مثال: 2027)",
    };
  }
  if (fiscalYears(dept).includes(year)) {
    return { ok: false, error: `السنة المالية ${year} موجودة مسبقاً` };
  }
  const rows = loadRows(ADDED_STORE, dept);
  rows.push({ year, addedAt: todayISO() });
  saveRows(ADDED_STORE, dept, rows);
  refreshFiscalYear();
  return { ok: true, year };
}

// حذف سنة مضافة يدوياً: فقط إذا لم يُحفظ فيها أي مستند
export function removeFiscalYear(year, dept = state.dept) {
  year = String(year);
  if (dept === state.dept && year === state.year) {
    return {
      ok: false,
      error: `السنة المالية ${year} مختارة الآن: اختر سنة أخرى من الأعلى ثم احذفها`,
    };
  }
  if (yearsWithMovements(dept).has(year)) {
    return {
      ok: false,
      error: `لا يمكن حذف السنة المالية ${year} لأن فيها مستندات محفوظة`,
    };
  }
  saveRows(
    ADDED_STORE,
    dept,
    loadRows(ADDED_STORE, dept).filter((row) => String(row.year) !== year),
  );
  refreshFiscalYear();
  return { ok: true, year };
}

// قائمة السنوات (الأحدث أولاً)
export function fiscalYears(dept = state.dept) {
  const years = yearsWithMovements(dept);
  for (const y of addedYears(dept)) years.add(y);
  years.add(currentYear());
  // بعد غلق سنة تظهر السنة التي بعدها حتى يبدأ فيها القيد الافتتاحي
  for (const y of [...years]) {
    if (isYearClosed(y, dept)) years.add(String(Number(y) + 1));
  }
  if (dept === state.dept && isYear(state.year)) years.add(state.year);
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
  banner.replaceChildren();
  const label = document.createElement("span");
  label.textContent = `🔒 السنة المالية ${state.year} مغلقة — للعرض فقط (لا إضافة ولا تعديل ولا حذف)`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-unlock-year";
  button.textContent = "فتح الغلق";
  button.addEventListener("click", reopenYear);
  banner.append(label, button);
}

/* ================== فتح الغلق ================== */
// قيود الغلق في السنة المختارة (فيما يظهر في هذه الجهة)، غير البطالة
function closingDocs() {
  const docs = [];
  for (const scope of visibleScopes(state.dept)) {
    for (const doc of loadRows(JOURNAL_STORE, scope)) {
      if (
        !doc.cancelled &&
        yearOf(doc.date) === String(state.year) &&
        CLOSING_TYPES.includes(doc.type)
      )
        docs.push({ ...doc, scope });
    }
  }
  // بترتيب الغلق: المصروفات والإيرادات ثم الختامي ثم النشاط الجاري
  const order = (doc) =>
    doc.type === CLOSING_TYPES[0] ? 2 : doc.type === CLOSING_TYPES[3] ? 3 : 1;
  return docs.sort(
    (a, b) =>
      order(a) - order(b) || parseInt(a.number, 10) - parseInt(b.number, 10),
  );
}

const describe = (doc) => `${doc.type} (مستند قيد رقم ${doc.number})`;

// زر «فتح الغلق»: تحذير بما سيُحذف ← موافق ← حذف قيود الغلق ← تأكيد بما حُذف
async function reopenYear() {
  const docs = closingDocs();
  if (!docs.length) return applyLock();
  const year = state.year;

  const ok = await showDialog({
    title: "تحذير: فتح غلق السنة المالية",
    big: year,
    text: "سيتم فتح السنة المالية وحذف قيود الغلق التالية نهائياً:",
    items: docs.map(describe),
    okText: "موافق",
    cancelText: "إلغاء",
    warn: true,
  });
  if (!ok) return;

  // الحذف من كل جهة حُفظ فيها القيد
  const ids = new Set(docs.map((doc) => doc.id));
  for (const scope of new Set(docs.map((doc) => doc.scope))) {
    const rows = loadRows(JOURNAL_STORE, scope);
    saveRows(
      JOURNAL_STORE,
      scope,
      rows.filter(
        (doc) =>
          !(
            ids.has(doc.id) &&
            !doc.cancelled &&
            yearOf(doc.date) === String(year) &&
            CLOSING_TYPES.includes(doc.type)
          ),
      ),
    );
  }
  refreshFiscalYear();
  // تحديث الصفحة المفتوحة بالبيانات الجديدة
  window.dispatchEvent(new Event("data-refreshed"));

  await showDialog({
    title: "تم فتح الغلق",
    big: year,
    text: "تم فتح السنة المالية وحذف:",
    items: docs.map(describe),
  });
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
