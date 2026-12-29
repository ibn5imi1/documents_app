// journal.js - صفحة مستند قيد يومية
import {
  state,
  DEPARTMENTS,
  ENTRY_TYPES,
  OPENING_TYPE,
  REVENUE_TYPE,
  TAX_TYPE,
  EXPENSES_CLOSE_TYPE,
  REVENUES_CLOSE_TYPE,
  ACTIVITY_CLOSE_TYPE,
  CLOSING_TYPES,
  ONCE_PER_YEAR_TYPES,
  DEFAULT_CURRENCY,
} from "../../core/state.js";
import { printVoucher } from "../../core/voucherPrint.js";
import { fillCurrencySelect, fillTypeSelect } from "../../core/lists.js";
import { signersHTML, createSigners } from "../../core/signers.js";
import {
  loadRows,
  saveRows,
  loadVisible,
  visibleScopes,
} from "../../core/storage.js";
import { $, toLatin, compareNumbers } from "../../core/utils.js";
import { formatDate } from "../../core/dates.js";
import { createDateField } from "../../core/datePicker.js";
import { navigate } from "../../core/nav.js";
import { createNumbering } from "../../core/numbering.js";
import {
  blockIfLocked,
  usedEntryTypes,
  closingStarted,
  closingStartedText,
  dateYearError,
  defaultDate,
  isYearClosed,
  yearOf,
} from "../../core/fiscalYear.js";
import { showToast } from "../../core/toast.js";
import { amountToWords } from "../../core/amountWords.js";

export const STORE_KEY = "journal-vouchers"; // المستندات تُحفظ لكل قسم على حدة
const ACCOUNTS_STORE = "accounts"; // الدليل المحاسبي (مشترك لكل الأقسام)
const COSTCENTERS_STORE = "costcenters"; // مراكز التكلفة (لكل قسم على حدة)

// الأنواع والقيد الافتتاحي معرَّفة في state.js (والأنواع تُضاف من «إضافات ← نوع قيد جديد»)
export { ENTRY_TYPES, OPENING_TYPE };

// ترقيم المستندات: يقترح الرقم التالي ويمكن تغييره، والمحذوف لا يُقترح مجدداً
export const numbering = createNumbering({
  docsStore: STORE_KEY,
  counterStore: "journal-counter",
});

/* ================== أدوات ================== */
// المبالغ تُحسب بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
const toMilli = (text) => {
  const n = parseFloat(toLatin(text).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
};
const fmtMilli = (m) =>
  (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-journal";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">مستند قيد يومية / <span class="dept-name"></span></h2>

  <div class="edit-banner hidden">
    وضع التعديل: المستند رقم <b class="edit-number"></b>
  </div>

  <div class="voucher-form">
    <p class="opening-note span-4 hidden">
        المستند رقم 1 هو القيد الافتتاحي: نوعه «قيد افتتاحي».
    </p>

    <label class="field span-2"><span>النوع</span>
      <select class="f-type"></select></label>
    <label class="field"><span>رقم المستند <em class="req">*</em>
        <em class="opening-badge hidden">(القيد الافتتاحي)</em></span>
      <input class="f-number" type="text" inputmode="numeric" autocomplete="off" /></label>
    <div class="field"><span>تاريخ المستند <em class="req">*</em></span>
      <div class="host-date"></div></div>

    <label class="check span-4 auto-close hidden">
      <input class="f-auto-close" type="checkbox" /> <span class="auto-close-label">غلق تلقائي</span>
    </label>
    <label class="check span-4 skip-opening hidden">
      <input class="f-skip-opening" type="checkbox" /> <span>تجاوز الافتتاحي</span>
    </label>

    <!-- قيد إثبات الإيرادات: يُملأ من وصولات القبض في الفترة المحددة -->
    <div class="revenue-box span-4 hidden">
      <p class="revenue-title">استيراد وصولات القبض</p>
      <div class="revenue-fields">
        <div class="field"><span>من تاريخ <em class="req">*</em></span>
          <div class="host-rev-from"></div></div>
        <div class="field"><span>إلى تاريخ <em class="req">*</em></span>
          <div class="host-rev-to"></div></div>
        <div class="field revenue-action">
          <button class="btn btn-primary btn-rev-fetch" type="button">استيراد وصولات القبض</button>
        </div>
      </div>
      <p class="revenue-hint">تُجمع مبالغ وصولات القبض (بعملة المستند) لكل حساب في الدائن، ويُكتب البيان ورقم السند وتاريخه تلقائياً. اكتب الحسابات المدينة (حساب أو أكثر) في الجدول بالأسفل، وتبقى كما هي عند إعادة الاستيراد.</p>
    </div>

    <label class="field"><span>رقم السند</span>
      <input class="f-bond-number" type="text" autocomplete="off" /></label>
    <div class="field"><span>تاريخ السند</span>
      <div class="host-bond-date"></div></div>
    <label class="field"><span>العملة</span>
      <select class="f-currency"></select></label>
    <label class="field"><span>رقم اليومية</span>
      <input class="f-journal" type="text" autocomplete="off" /></label>

    ${signersHTML()}

    <label class="field span-4"><span>البيان</span>
      <textarea class="f-statement"></textarea></label>

    <label class="check span-4">
      <input class="f-cancelled" type="checkbox" /> بطال
    </label>
  </div>

  <div class="lines-wrap">
    <table class="lines-table">
      <thead>
        <tr>
          <th class="c-debit">مدين</th>
          <th class="c-credit">دائن</th>
          <th class="c-acc">رقم الدليل</th>
          <th class="c-cc">مركز التكلفة</th>
          <th class="c-name">اسم الدليل</th>
          <th class="c-del"></th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
  </div>
  <button class="btn btn-light btn-add-line" type="button">+ إضافة سطر</button>

  <div class="totals">
    <div class="total-box"><span>مجموع المدين</span><strong class="sum-debit">0</strong></div>
    <div class="total-box"><span>مجموع الدائن</span><strong class="sum-credit">0</strong></div>
    <p class="balance-note"></p>
    <p class="amount-words"></p>
  </div>

  <div class="voucher-actions">
    <button class="btn btn-primary btn-save" type="button">حفظ المستند</button>
    <button class="btn btn-primary btn-save-print" type="button">حفظ وطباعة</button>
    <button class="btn btn-light btn-new" type="button">مستند جديد</button>
  </div>
  <p class="form-error error"></p>
`;

const tbody = $("tbody", el);
let accountMap = new Map(); // رقم الدليل -> اسم الدليل
let costCenters = []; // مراكز التكلفة المتاحة في القسم الحالي
let formDept = null;
let editingId = null; // null = مستند جديد
let editingScope = null; // القسم الذي حُفظ فيه المستند الجاري تعديله
let numberTouched = false; // هل غيّر المستخدم رقم المستند بيده؟
let messageTimer = null;

// حقلا التاريخ (تقويم عربي)
const docDate = createDateField();
const bondDate = createDateField();
$(".host-date", el).appendChild(docDate.el);
$(".host-bond-date", el).appendChild(bondDate.el);

// قائمتا النوع والعملة: تُؤخذان من «إضافات»
const typeSelect = $(".f-type", el);
const autoClose = $(".f-auto-close", el);
const skipOpening = $(".f-skip-opening", el);
const currencySelect = $(".f-currency", el);
currencySelect.addEventListener("change", () => updateTotals());
const signers = createSigners(el);
fillTypeSelect(typeSelect);
fillCurrencySelect(currencySelect);
window.addEventListener("settings-changed", () => {
  fillTypeSelect(typeSelect);
  syncTypeOptions();
  fillCurrencySelect(currencySelect);
});

/* ================== الأنواع التي لا تتكرر ================== */
// القيد الافتتاحي والقيد الختامي وقيود الغلق: مرة واحدة فقط في السنة المالية.
// النوع المستخدم يظهر رمادياً في القائمة والمؤشر عليه دائرة عليها خط (لا يمكن اختياره).
// وبعد قيد غلق المصروفات أو الإيرادات: المستند الجديد لا يكون إلا من قيود الغلق الباقية
// ترتيب الغلق: غلق المصروفات وغلق الإيرادات (بأي ترتيب، والاثنان مطلوبان)
// ← القيد الختامي / إثبات ضريبة الدخل ← قيد غلق النشاط الجاري
function typeBlockReason(type, scope, exceptId, isNew) {
  const used = usedEntryTypes(scope, exceptId);
  if (ONCE_PER_YEAR_TYPES.includes(type) && used.has(type))
    return `«${type}» موجود مسبقاً في السنة المالية ${state.year} (مرة واحدة فقط في السنة)`;
  if (isNew && closingStarted(scope) && !CLOSING_TYPES.includes(type))
    return closingStartedText();
  // الإيرادات صفر: لا حاجة لقيد غلق الإيرادات
  const closedBoth =
    used.has(EXPENSES_CLOSE_TYPE) &&
    (used.has(REVENUES_CLOSE_TYPE) || !hasRevenues());
  if (type === TAX_TYPE && !closedBoth)
    return `«${TAX_TYPE}» يأتي بعد «${EXPENSES_CLOSE_TYPE}» و«${REVENUES_CLOSE_TYPE}»`;
  // عجز (الإيراد صفر أو أقل من المصروفات): لا ضريبة دخل، فيُفتح قيد غلق النشاط الجاري
  // مباشرة بعد غلق المصروفات والإيرادات
  if (
    type === ACTIVITY_CLOSE_TYPE &&
    !used.has(TAX_TYPE) &&
    !(closedBoth && activityBalance(exceptId) > 0)
  )
    return `«${ACTIVITY_CLOSE_TYPE}» يأتي بعد «${TAX_TYPE}»`;
  return "";
}

function syncTypeOptions() {
  const isNew = editingId === null;
  const scope = isNew ? state.dept : editingScope;
  for (const option of typeSelect.options) {
    const reason = typeBlockReason(option.value, scope, editingId, isNew);
    // نوع المستند المحفوظ نفسه (عند التعديل) يبقى متاحاً
    option.title = reason;
    option.disabled = Boolean(reason);
  }
  // النوع المختار صار غير متاح (مستند جديد): ننتقل لأول نوع متاح
  const selected = typeSelect.options[typeSelect.selectedIndex];
  if (isNew && selected?.disabled && !typeSelect.disabled) {
    const first = [...typeSelect.options].find((o) => !o.disabled);
    if (first) typeSelect.value = first.value;
  }
}
window.addEventListener("docs-changed", () => syncTypeOptions());
window.addEventListener("year-changed", () => syncTypeOptions());

/* ================== رقم المستند ================== */
const numberInput = $(".f-number", el);

// المستند رقم 1 هو القيد الافتتاحي: نوعه «قيد افتتاحي» (بأي تاريخ)
function applyOpeningRule() {
  const isOpening = parseInt(numberInput.value, 10) === 1;

  if (isOpening && typeSelect.value !== OPENING_TYPE) {
    // كان الجدول مملوءاً بغلق/احتساب تلقائي لنوع آخر: يُلغى الخيار ويُفتح الجدول
    if (autoClose.checked) {
      autoClose.checked = false;
      setTableLocked(false);
    }
    typeSelect.value = OPENING_TYPE;
  }

  typeSelect.disabled = isOpening; // النوع مقفل ما دام الرقم 1
  syncAutoClose();
  syncRevenue();
  $(".opening-badge", el).classList.toggle("hidden", !isOpening);
  $(".opening-note", el).classList.toggle("hidden", !isOpening);
}

/* ================== تجاوز القيد الافتتاحي ================== */
// السنة بلا قيد افتتاحي: عند التجاوز يبدأ الترقيم من 2 (قيد يومية عامة).
// التجاوز يُحفظ مع المستند (skippedOpening) فلا يُقترح الرقم 1 بعده في السنة نفسها،
// وإلغاء التجاوز يرجع إلى الرقم 1 (قيد افتتاحي) في أي وقت
const yearDocs = () => loadVisible(STORE_KEY, state.dept);
const hasOpeningNumber = () =>
  yearDocs().some((doc) => parseInt(doc.number, 10) === 1);
const wasSkipped = () =>
  !hasOpeningNumber() && yearDocs().some((doc) => doc.skippedOpening);

// الرقم المقترح: أصغر رقم غير مستعمل، ومع التجاوز يبدأ من 2
function suggestedNumber() {
  if (!skipOpening.checked) return numbering.next(state.dept);
  const used = new Set(yearDocs().map((doc) => parseInt(doc.number, 10)));
  let n = 2;
  while (used.has(n)) n++;
  return n;
}

// الخيار يظهر للمستند الجديد فقط، ما دام المستند رقم 1 غير موجود في السنة
function syncSkipOpening() {
  const show = editingId === null && !hasOpeningNumber();
  $(".skip-opening", el).classList.toggle("hidden", !show);
  if (!show) skipOpening.checked = false;
}

// الرقم لم يعد 1: نوع المستند يتغير من «قيد افتتاحي» إلى «قيد يومية عامة»
function leaveOpening() {
  if (typeSelect.value !== OPENING_TYPE) return;
  // أرصدة الافتتاح التلقائي وبيانها لا تخص القيد العام: تُحذف (وما كُتب باليد يبقى)
  if (autoClose.checked) {
    autoClose.checked = false;
    setTableLocked(false);
    tbody.replaceChildren();
    addLine();
    addLine();
    updateTotals();
    const statement = $(".f-statement", el);
    if (statement.value === openingStatement()) statement.value = "";
  }
  typeSelect.value = ENTRY_TYPES[0];
}

// يُستدعى بعد تغيير الرقم (بيد المستخدم أو بخيار التجاوز)
function numberChanged() {
  const isOpening = parseInt(numberInput.value, 10) === 1;
  if (isOpening) skipOpening.checked = false;
  // النوع مقفل = كان الرقم 1
  else if (numberInput.value && typeSelect.disabled) leaveOpening();
  applyOpeningRule();
  syncTypeOptions();
  syncAutoClose();
}

skipOpening.addEventListener("change", () => {
  numberTouched = false;
  numberInput.value = suggestedNumber();
  numberChanged();
});

/* ================== الغلق التلقائي (قيد غلق المصروفات) ================== */
// أنواع قيود الغلق التي تدعم الغلق التلقائي: الحسابات التي تُجلب (بأول رقم) واسم ما يُغلق
const CLOSE_RULES = {
  [EXPENSES_CLOSE_TYPE]: {
    prefix: /^3/,
    side: "credit",
    label: "مصروفات (حسابات تبدأ بـ 3)",
  },
  [REVENUES_CLOSE_TYPE]: {
    prefix: /^4/,
    side: "debit",
    label: "إيرادات (حسابات تبدأ بـ 4)",
  },
};
const PAYMENT_STORE = "payment-vouchers"; // مستندات الصرف (نفس مفتاح payment.js)
const EXPENSE_COUNTER_ACCOUNT = "2691"; // الحساب المقابل (مدين)
// الافتتاح التلقائي: الحسابات التي تبدأ بـ 1 أو 2 فقط (المستوى الأحادي: الأصول والالتزامات)
const OPENING_PREFIX = /^[12]/;
const SKIPPED_TYPES = [OPENING_TYPE, ...CLOSING_TYPES];
// القيد الختامي / إثبات ضريبة الدخل: 15% من رصيد 2691 (مدين 2691، دائن 2585)
const TAX_ACCOUNT = "2585";
const TAX_RATE = 15;
// قيد غلق النشاط الجاري: رصيد 2691 (بعد القيد الختامي) في المدين، ويُوزَّع في الدائن:
// 95% للحساب 2631 و5% للحساب 2625 (بأرقام صحيحة بلا كسور).
// وفي حالة العجز (رصيد 2691 مدين): المدين حساب العجز 2632 والدائن 2691
const DEFICIT_ACCOUNT = "2632";
const ACTIVITY_SHARES = [
  { account: "2631", percent: 95 },
  { account: "2625", percent: 5 },
];

// قفل الجدول أثناء الغلق/الاحتساب التلقائي (لا إضافة ولا حذف ولا تعديل)،
// ما عدا المبلغ الذي به فاصلة عشرية (مثل 1,234.5): يبقى مفتوحاً للتعديل.
// الحقول المقفلة تبقى قابلة للتحديد والنسخ بالماوس
let tableLocked = false;

function setTableLocked(locked) {
  tableLocked = locked;
  const wrap = $(".lines-wrap", el);
  wrap.style.opacity = locked ? "0.9" : "";
  wrap
    .querySelectorAll("input, select, button")
    .forEach((node) => (node.disabled = locked));
  $(".btn-add-line", el).disabled = locked;
  tbody.querySelectorAll("tr").forEach((tr) => {
    // جهة السطر تُحفظ عند القفل، فلا تضيع إذا مُسح المبلغ أثناء التعديل
    if (locked) tr.dataset.side = $(".in-debit", tr).value ? "debit" : "credit";
    syncLock(tr); // عند الفتح يعود قفل المدين/الدائن المعتاد
  });
}

const sideInput = (tr) => $(`.in-${tr.dataset.side}`, tr);

// سطر في جدول مقفل: يُفتح مبلغه إذا كانت به فاصلة عشرية، ويبقى مفتوحاً بعد تعديله إلى عدد صحيح
function openFraction(tr) {
  const input = sideInput(tr);
  if (toMilli(input.value) % 1000 === 0) return;
  input.disabled = false;
  input.title = "مبلغ به فاصلة عشرية: يمكن تعديله";
}

// بعد تعديل مبلغ في الجدول المقفل: يتغيّر المبلغ المقابل ليبقى القيد متوازناً.
// المقابل هو السطر الوحيد في الجهة الأخرى، أو السطر الوحيد المفتوح للتعديل فيها
function balanceLocked(edited) {
  const rows = [...tbody.querySelectorAll("tr")];
  const others = rows.filter((tr) => tr.dataset.side !== edited.dataset.side);
  const open = others.filter((tr) => !sideInput(tr).disabled);
  const target = others.length === 1 ? others[0] : open[0];
  if (!target || (others.length > 1 && open.length !== 1)) return;

  const sum = (list) =>
    list.reduce((total, tr) => total + toMilli(sideInput(tr).value), 0);
  const amount =
    sum(rows.filter((tr) => !others.includes(tr))) -
    sum(others.filter((tr) => tr !== target));
  sideInput(target).value = amount > 0 ? fmtMilli(amount) : "";
  openFraction(target);
}

// الخيار يظهر مع «قيد غلق المصروفات» و«قيد غلق إيرادات» (غلق تلقائي)،
// ومع «قيد ختامي / إثبات ضريبة الدخل» (احتساب تلقائي)، ومع «قيد افتتاحي» (افتتاح تلقائي)
function syncAutoClose() {
  const isTax = typeSelect.value === TAX_TYPE;
  const isCalc = isTax || typeSelect.value === ACTIVITY_CLOSE_TYPE;
  const isOpening = typeSelect.value === OPENING_TYPE;
  const show = isCalc || isOpening || Boolean(CLOSE_RULES[typeSelect.value]);
  $(".auto-close", el).classList.toggle("hidden", !show);
  $(".auto-close-label", el).textContent = isOpening
    ? "افتتاح تلقائي"
    : isCalc
      ? "احتساب تلقائي"
      : "غلق تلقائي";
  if (!show && autoClose.checked) {
    autoClose.checked = false;
    setTableLocked(false);
  }
}

// مجموع صافي كل حساب مطابق لقاعدة النوع من 1/1 إلى 12/31 لسنة تاريخ المستند
function collectClosing(year, rule) {
  const sums = new Map(); // رقم الحساب -> { name, net } (net = مدين - دائن بالألف)
  const add = (doc) => {
    if (doc.cancelled || String(doc.date ?? "").slice(0, 4) !== year) return;
    if (SKIPPED_TYPES.includes(doc.type)) return;
    for (const line of doc.lines ?? []) {
      const number = String(line.accountNumber ?? "").trim();
      if (!rule.prefix.test(number)) continue;
      const row = sums.get(number) ?? { name: line.accountName ?? "", net: 0 };
      row.net +=
        Math.round((Number(line.debit) || 0) * 1000) -
        Math.round((Number(line.credit) || 0) * 1000);
      sums.set(number, row);
    }
  };
  loadVisible(PAYMENT_STORE, state.dept).forEach(add);
  loadVisible(STORE_KEY, state.dept).forEach(add);
  return [...sums.entries()]
    .filter(([, row]) => row.net !== 0)
    .sort((a, b) => compareNumbers(a[0], b[0]));
}

// هل في السنة المختارة إيرادات (حسابات تبدأ بـ 4)؟ إذا كانت صفراً لا يلزم قيد غلق الإيرادات
function hasRevenues() {
  return (
    collectClosing(state.year, CLOSE_RULES[REVENUES_CLOSE_TYPE]).length > 0
  );
}

function setLine(tr, number, debit, credit) {
  $(".in-acc", tr).value = number;
  // المبالغ بفاصلة الألف (1,234,567.5)
  $(".in-debit", tr).value = debit ? fmtMilli(debit) : "";
  $(".in-credit", tr).value = credit ? fmtMilli(credit) : "";
  updateName(tr);
  syncLock(tr);
}

function applyAutoClose() {
  const date = docDate.getValue();
  if (!date) {
    autoClose.checked = false;
    return showToast("اختر تاريخ المستند أولاً ليُحسب غلق تلك السنة", "warn");
  }
  const year = String(date).slice(0, 4);
  const rule = CLOSE_RULES[typeSelect.value];
  const rows = collectClosing(year, rule);
  if (!rows.length) {
    autoClose.checked = false;
    return showToast(
      typeSelect.value === REVENUES_CLOSE_TYPE
        ? `لا توجد إيرادات في سنة ${year}: لا حاجة لقيد غلق الإيرادات (يكمل الغلق بقيد غلق النشاط الجاري لإثبات العجز)`
        : `لا توجد ${rule.label} في سنة ${year}`,
      "warn",
    );
  }

  tbody.replaceChildren();
  let debitTotal = 0;
  let creditTotal = 0;
  for (const [number, row] of rows) {
    // كل حساب يوضع كاملاً في جهة النوع: إيرادات بالمدين، مصروفات بالدائن
    const amount = Math.abs(row.net);
    const toDebit = rule.side === "debit";
    if (toDebit) debitTotal += amount;
    else creditTotal += amount;
    setLine(addLine(), number, toDebit ? amount : 0, toDebit ? 0 : amount);
  }

  // السطر الأخير: الدليل 2691 في الجهة المقابلة بمجموع المبالغ ليتوازن المستند
  const diff = creditTotal - debitTotal;
  setLine(
    addLine(),
    EXPENSE_COUNTER_ACCOUNT,
    diff > 0 ? diff : 0,
    diff < 0 ? -diff : 0,
  );
  updateTotals();
  setTableLocked(true);
  showToast(`تم جلب بيانات سنة ${year}: ${rows.length} حساب`, "success");
}

/* ================== الاحتساب التلقائي لضريبة الدخل ================== */
// رصيد الحساب 2691 (وأبنائه) كما في سجل الأستاذ العام للسنة المختارة:
// الرصيد الافتتاحي + حركات مستندات الصرف والقيد (عدا البطالة والمستند الجاري تعديله)
// يرجع رصيداً موقّعاً بالألف: موجب = مدين، سالب = دائن
function activityBalance(exceptId = editingId) {
  let net = 0;
  const add = (doc, isJournal) => {
    if (doc.cancelled || (isJournal && doc.id === exceptId)) return;
    for (const line of doc.lines ?? []) {
      const number = String(line.accountNumber ?? "").trim();
      if (!number.startsWith(EXPENSE_COUNTER_ACCOUNT)) continue;
      net +=
        Math.round((Number(line.debit) || 0) * 1000) -
        Math.round((Number(line.credit) || 0) * 1000);
    }
  };
  loadVisible(PAYMENT_STORE, state.dept).forEach((doc) => add(doc, false));
  loadVisible(STORE_KEY, state.dept).forEach((doc) => add(doc, true));
  return net;
}

function applyAutoTax() {
  const net = activityBalance();
  if (net === 0) {
    autoClose.checked = false;
    return showToast(
      `رصيد الحساب ${EXPENSE_COUNTER_ACCOUNT} صفر في سنة ${state.year}: أضف قيد غلق المصروفات وقيد غلق الإيرادات أولاً`,
      "warn",
    );
  }
  if (net > 0) {
    autoClose.checked = false;
    return showToast(
      `رصيد الحساب ${EXPENSE_COUNTER_ACCOUNT} مدين (عجز) بمبلغ ${fmtMilli(net)}: لا تُحتسب ضريبة دخل. انتقل إلى «${ACTIVITY_CLOSE_TYPE}» لإثبات العجز`,
      "warn",
    );
  }

  const balance = -net;
  const tax = Math.round((balance * TAX_RATE) / 100);
  tbody.replaceChildren();
  setLine(addLine(), EXPENSE_COUNTER_ACCOUNT, tax, 0); // المدين: 2691
  setLine(addLine(), TAX_ACCOUNT, 0, tax); // الدائن: 2585
  updateTotals();
  setTableLocked(true);

  const statement = $(".f-statement", el);
  if (!statement.value.trim()) {
    statement.value = `إثبات ضريبة الدخل بنسبة ${TAX_RATE}% من رصيد الحساب ${EXPENSE_COUNTER_ACCOUNT} البالغ ${fmtMilli(balance)} ${currencySelect.value}`;
  }
  if (!accountMap.has(TAX_ACCOUNT)) {
    return showToast(
      `الحساب ${TAX_ACCOUNT} غير موجود في الدليل المحاسبي: أضفه قبل الحفظ`,
      "warn",
    );
  }
  showToast(
    `ضريبة الدخل ${TAX_RATE}% من ${fmtMilli(balance)} = ${fmtMilli(tax)}`,
    "success",
  );
}

/* ================== الاحتساب التلقائي لقيد غلق النشاط الجاري ================== */
// العجز (الإيراد صفر أو أقل من المصروفات، فرصيد 2691 مدين):
// المدين حساب العجز 2632 والدائن 2691 بكامل الرصيد، فيُغلق 2691
function applyDeficit(deficit) {
  tbody.replaceChildren();
  setLine(addLine(), DEFICIT_ACCOUNT, deficit, 0); // المدين: 2632
  setLine(addLine(), EXPENSE_COUNTER_ACCOUNT, 0, deficit); // الدائن: 2691
  updateTotals();
  setTableLocked(true);

  const statement = $(".f-statement", el);
  if (!statement.value.trim()) {
    statement.value = `إثبات العجز وغلق رصيد النشاط الجاري (${EXPENSE_COUNTER_ACCOUNT}) البالغ ${fmtMilli(deficit)} ${currencySelect.value} في حساب العجز ${DEFICIT_ACCOUNT}`;
  }
  if (!accountMap.has(DEFICIT_ACCOUNT)) {
    return showToast(
      `الحساب ${DEFICIT_ACCOUNT} غير موجود في الدليل المحاسبي: أضفه قبل الحفظ`,
      "warn",
    );
  }
  showToast(
    `عجز بمبلغ ${fmtMilli(deficit)}: ${DEFICIT_ACCOUNT} مدين و${EXPENSE_COUNTER_ACCOUNT} دائن`,
    "success",
  );
}

function applyAutoActivity() {
  const net = activityBalance(); // يشمل القيد الختامي (ضريبة الدخل)
  if (net > 0) return applyDeficit(net);
  if (net === 0) {
    autoClose.checked = false;
    return showToast(
      `رصيد الحساب ${EXPENSE_COUNTER_ACCOUNT} صفر في سنة ${state.year}`,
      "warn",
    );
  }

  const balance = -net;
  // الأرقام تُقرَّب إلى عدد صحيح، والفرق (إن وُجد) يُضاف للحساب الأول حتى يتوازن القيد
  const [main, ...rest] = ACTIVITY_SHARES;
  const parts = rest.map(({ account, percent }) => ({
    account,
    amount: Math.round((balance * percent) / 100 / 1000) * 1000,
  }));
  const restTotal = parts.reduce((sum, p) => sum + p.amount, 0);
  parts.unshift({ account: main.account, amount: balance - restTotal });

  tbody.replaceChildren();
  setLine(addLine(), EXPENSE_COUNTER_ACCOUNT, balance, 0); // المدين: 2691
  for (const { account, amount } of parts)
    setLine(addLine(), account, 0, amount);
  updateTotals();
  setTableLocked(true);

  const statement = $(".f-statement", el);
  if (!statement.value.trim()) {
    statement.value = `غلق رصيد النشاط الجاري (${EXPENSE_COUNTER_ACCOUNT}) البالغ ${fmtMilli(balance)} ${currencySelect.value}: ${ACTIVITY_SHARES.map((s) => `${s.percent}% للحساب ${s.account}`).join(" و")}`;
  }
  const missing = ACTIVITY_SHARES.map((s) => s.account).filter(
    (a) => !accountMap.has(a),
  );
  if (missing.length) {
    return showToast(
      `الحساب ${missing.join(" و")} غير موجود في الدليل المحاسبي: أضفه قبل الحفظ`,
      "warn",
    );
  }
  showToast(
    `رصيد النشاط الجاري ${fmtMilli(balance)}: ${parts.map((p) => `${p.account} = ${fmtMilli(p.amount)}`).join("، ")}`,
    "success",
  );
}

/* ================== الافتتاح التلقائي (القيد الافتتاحي) ================== */
// الرصيد النهائي لكل حساب يبدأ بـ 1 أو 2 في سنة محددة، كما في سجل الأستاذ العام:
// الرصيد الافتتاحي + كل حركات مستندات الصرف والقيد مع قيود الغلق (عدا البطالة).
// يرجع [رقم الحساب, الرصيد بالألف] مرتبة بحسب الدليل: موجب = مدين، سالب = دائن
function finalBalances(year) {
  const sums = new Map();
  for (const store of [PAYMENT_STORE, STORE_KEY]) {
    for (const scope of visibleScopes(state.dept)) {
      for (const doc of loadRows(store, scope)) {
        if (doc.cancelled || yearOf(doc.date) !== year) continue;
        for (const line of doc.lines ?? []) {
          const number = String(line.accountNumber ?? "").trim();
          if (!OPENING_PREFIX.test(number)) continue;
          sums.set(
            number,
            (sums.get(number) ?? 0) +
              Math.round((Number(line.debit) || 0) * 1000) -
              Math.round((Number(line.credit) || 0) * 1000),
          );
        }
      }
    }
  }
  return [...sums.entries()]
    .filter(([, net]) => net !== 0)
    .sort((a, b) => compareNumbers(a[0], b[0]));
}

const previousYear = () => String(Number(state.year) - 1);
const openingStatement = () =>
  `الأرصدة الافتتاحية لسنة ${state.year} (الأرصدة النهائية لسنة ${previousYear()})`;

function applyAutoOpening() {
  const year = previousYear(); // السنة السابقة للسنة المختارة
  const rows = finalBalances(year);
  if (!rows.length) {
    autoClose.checked = false;
    return showToast(`لا توجد أرصدة في السنة السابقة ${year}`, "warn");
  }

  // الرصيد المدين في المدين، والدائن في الدائن
  tbody.replaceChildren();
  let total = 0;
  for (const [number, net] of rows) {
    total += net;
    setLine(addLine(), number, Math.max(net, 0), Math.max(-net, 0));
  }
  updateTotals();
  setTableLocked(true);

  const statement = $(".f-statement", el);
  if (!statement.value.trim()) {
    statement.value = openingStatement();
  }

  // السنة السابقة غير مغلقة: أرصدة المصروفات والإيرادات لم تنتقل بعد إلى حسابات 2
  if (!isYearClosed(year)) {
    return showToast(
      `السنة السابقة ${year} غير مغلقة` +
        (total ? ` (الفرق ${fmtMilli(Math.abs(total))})` : "") +
        `: أكمل قيود غلقها أولاً ثم أعد الافتتاح التلقائي`,
      "warn",
    );
  }
  const missing = rows.map(([n]) => n).filter((n) => !accountMap.has(n));
  if (missing.length) {
    return showToast(
      `الحساب ${missing.join(" و")} غير موجود في الدليل المحاسبي: أضفه قبل الحفظ`,
      "warn",
    );
  }
  showToast(
    `تم جلب الأرصدة النهائية لسنة ${year}: ${rows.length} حساب`,
    "success",
  );
}

autoClose.addEventListener("change", () => {
  if (autoClose.checked) {
    if (typeSelect.value === OPENING_TYPE) return applyAutoOpening();
    if (typeSelect.value === TAX_TYPE) return applyAutoTax();
    if (typeSelect.value === ACTIVITY_CLOSE_TYPE) return applyAutoActivity();
    return applyAutoClose();
  }
  // إلغاء الخيار: يُفتح الجدول ويعود إلى سطرين فارغين
  setTableLocked(false);
  tbody.replaceChildren();
  addLine();
  addLine();
  updateTotals();
});
/* ================== قيد إثبات الإيرادات (من وصولات القبض) ================== */
const RECEIPT_STORE = "receipt-vouchers"; // وصولات القبض (نفس مفتاح receipt.js)
const revFrom = createDateField({ onChange: () => syncRevenueTitle() });
const revTo = createDateField({ onChange: () => syncRevenueTitle() });
$(".host-rev-from", el).appendChild(revFrom.el);
$(".host-rev-to", el).appendChild(revTo.el);

// العنوان يعرض الفترة المختارة: «استيراد وصولات القبض من ... إلى ...»
function syncRevenueTitle() {
  const from = revFrom.getValue();
  const to = revTo.getValue();
  $(".revenue-title", el).textContent =
    "استيراد وصولات القبض" +
    (from ? ` من ${formatDate(from)}` : "") +
    (to ? ` إلى ${formatDate(to)}` : "");
}

const isRevenue = () => typeSelect.value === REVENUE_TYPE;

function clearRevenue() {
  revFrom.setValue("");
  revTo.setValue("");
}

// الصندوق يظهر فقط مع نوع «قيد إثبات الإيرادات»
function syncRevenue() {
  const show = isRevenue();
  $(".revenue-box", el).classList.toggle("hidden", !show);
}

function fetchRevenue() {
  const from = revFrom.getValue();
  const to = revTo.getValue();
  if (!from) return showToast("اختر تاريخ البداية (من تاريخ)", "warn");
  if (!to) return showToast("اختر تاريخ النهاية (إلى تاريخ)", "warn");
  if (from > to)
    return showToast("تاريخ البداية يجب أن يكون قبل تاريخ النهاية", "warn");

  // الوصولات في الفترة وبعملة المستند (الوصل بلا عملة يُعد بالعملة الافتراضية)
  const currency = currencySelect.value;
  const inRange = loadVisible(RECEIPT_STORE, state.dept).filter(
    (doc) => doc.date >= from && doc.date <= to,
  );
  const receipts = inRange.filter(
    (doc) => (doc.currency || DEFAULT_CURRENCY) === currency,
  );
  const otherCurrency = inRange.length - receipts.length;

  // مجموع كل حساب (بالألف)
  const sums = new Map();
  let total = 0;
  for (const doc of receipts) {
    for (const line of doc.lines ?? []) {
      const number = String(line.accountNumber ?? "").trim();
      const amount = Math.round((Number(line.amount) || 0) * 1000);
      if (!number || !amount) continue;
      sums.set(number, (sums.get(number) ?? 0) + amount);
      total += amount;
    }
  }
  if (!total) {
    return showToast(
      otherCurrency
        ? `لا توجد وصولات قبض بعملة «${currency}» في الفترة (يوجد ${otherCurrency} وصل بعملة أخرى)`
        : "لا توجد وصولات قبض في الفترة المحددة",
      "warn",
    );
  }

  // الأسطر المدينة التي كتبها المستخدم تبقى كما هي (حساب أو أكثر)، وتُستبدل الأسطر الدائنة فقط
  const debitRows = [...tbody.querySelectorAll("tr")].filter(
    (tr) =>
      !$(".in-credit", tr).value.trim() &&
      ($(".in-acc", tr).value.trim() || $(".in-debit", tr).value.trim()),
  );
  tbody.replaceChildren();
  const rows = [...sums.entries()].sort((a, b) => compareNumbers(a[0], b[0]));
  for (const [number, amount] of rows) setLine(addLine(), number, 0, amount);

  if (debitRows.length) {
    tbody.append(...debitRows);
    // حساب مدين واحد بلا مبلغ: يأخذ مجموع الإيرادات
    if (debitRows.length === 1 && !$(".in-debit", debitRows[0]).value.trim()) {
      const tr = debitRows[0];
      setLine(tr, $(".in-acc", tr).value.trim(), total, 0);
    }
  } else {
    // لا حساب مدين بعد: سطر فارغ بالمجموع ليكتب المستخدم رقم الدليل (ويضيف أسطراً أخرى إن أراد)
    const tr = addLine();
    $(".in-debit", tr).value = fmtMilli(total);
    syncLock(tr);
  }
  updateTotals();

  // باقي التفاصيل: البيان ورقم السند (أرقام الوصولات) وتاريخه وتاريخ المستند
  const numbers = receipts
    .map((doc) => parseInt(doc.number, 10))
    .filter(Number.isFinite);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const range = numbers.length
    ? min === max
      ? String(min)
      : `${min}-${max}`
    : "";
  $(".f-bond-number", el).value = range;
  bondDate.setValue(to);
  docDate.setValue(to);
  $(".f-statement", el).value =
    `إثبات الإيرادات المقبوضة بموجب وصولات القبض` +
    (range
      ? min === max
        ? ` رقم ${min}`
        : ` من رقم ${min} إلى رقم ${max}`
      : "") +
    ` (عددها ${receipts.length}) للفترة من ${formatDate(from)} إلى ${formatDate(to)}` +
    ` بمبلغ ${fmtMilli(total)} ${currency}`;

  showToast(
    `تم جلب ${receipts.length} وصل قبض: ${rows.length} حساب بمجموع ${fmtMilli(total)}`,
    "success",
  );

  // تنبيه: قيد إثبات إيرادات آخر يغطي جزءاً من نفس الفترة (حتى لا تُسجل الإيرادات مرتين)
  const overlap = loadVisible(STORE_KEY, state.dept).find(
    (doc) =>
      doc.id !== editingId &&
      !doc.cancelled &&
      doc.type === REVENUE_TYPE &&
      doc.revenueFrom &&
      doc.revenueTo &&
      doc.revenueFrom <= to &&
      doc.revenueTo >= from,
  );
  if (overlap) {
    setTimeout(
      () =>
        showToast(
          `تنبيه: قيد إثبات الإيرادات رقم ${overlap.number} يغطي جزءاً من هذه الفترة (${formatDate(overlap.revenueFrom)} - ${formatDate(overlap.revenueTo)})`,
          "warn",
        ),
      1800,
    );
  }
}
$(".btn-rev-fetch", el).addEventListener("click", fetchRevenue);

// تغيير النوع بيد المستخدم: تُحذف كل البيانات المدخلة (الجدول والبيانات الأعلى) ويبدأ من جديد
// (يبقى رقم المستند وتاريخه والعملة)
typeSelect.addEventListener("change", () => {
  autoClose.checked = false;
  setTableLocked(false);

  for (const cls of [".f-bond-number", ".f-journal", ".f-statement"])
    $(cls, el).value = "";
  bondDate.setValue("");
  signers.clear();
  $(".f-cancelled", el).checked = false;

  tbody.replaceChildren();
  addLine();
  addLine();
  updateTotals();
  message("", "");
  clearRevenue();

  syncAutoClose();
  syncRevenue();
});

// أرقام فقط (الأرقام العربية تتحول إلى لاتينية)
numberInput.addEventListener("input", () => {
  numberTouched = true;
  numberInput.value = toLatin(numberInput.value).replace(/\D/g, "");
});

// بعد الانتهاء من كتابة الرقم نطبّق قاعدة القيد الافتتاحي
numberInput.addEventListener("change", numberChanged);

/* ================== الدليل المحاسبي ومراكز التكلفة ================== */
function refreshAccounts() {
  accountMap = new Map(
    loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
  );
}

function refreshCostCenters() {
  costCenters = loadVisible(COSTCENTERS_STORE, state.dept).sort((a, b) =>
    compareNumbers(a.number, b.number),
  );
}

// تعبئة قائمة مراكز التكلفة في سطر. fallback = مركز محفوظ في مستند قديم وحُذف بعدها
function fillCostCenter(select, selectedId = "", fallback = null) {
  select.replaceChildren(new Option("— بدون —", ""));
  for (const cc of costCenters) {
    select.append(new Option(`${cc.number} — ${cc.name}`, String(cc.id)));
  }
  const id = String(selectedId ?? "");
  if (id && !costCenters.some((cc) => String(cc.id) === id) && fallback) {
    select.append(
      new Option(`${fallback.number} — ${fallback.name} (محذوف)`, id),
    );
  }
  select.value = id;
}

function updateName(tr) {
  const number = $(".in-acc", tr).value.trim();
  const span = $(".acc-name", tr);
  if (!number) {
    span.textContent = "";
    span.classList.remove("missing");
    return;
  }
  const name = accountMap.get(number);
  span.textContent = name ?? "غير موجود في الدليل";
  span.classList.toggle("missing", !name);
}

/* ================== أسطر الجدول ================== */
function addLine() {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td class="c-debit"><input class="in-debit amount" inputmode="decimal" autocomplete="off" /></td>
    <td class="c-credit"><input class="in-credit amount" inputmode="decimal" autocomplete="off" /></td>
    <td class="c-acc"><input class="in-acc" type="text" autocomplete="off" /></td>
    <td class="c-cc"><select class="in-cc"></select></td>
    <td class="c-name"><span class="acc-name"></span></td>
    <td class="c-del"><button class="btn btn-small btn-danger btn-del" type="button">حذف</button></td>
  `;
  fillCostCenter($(".in-cc", tr));
  tbody.appendChild(tr);
  return tr;
}

// لا يمكن إدخال مدين ودائن في نفس السطر: عند الكتابة في أحدهما يُقفل الآخر
function syncLock(tr) {
  if (tableLocked) return openFraction(tr); // غلق/احتساب تلقائي
  const debit = $(".in-debit", tr);
  const credit = $(".in-credit", tr);
  const hasDebit = debit.value.trim() !== "";
  const hasCredit = credit.value.trim() !== "";
  debit.disabled = hasCredit && !hasDebit;
  credit.disabled = hasDebit && !hasCredit;
}

function removeLine(tr) {
  if (tbody.children.length > 1) {
    tr.remove();
  } else {
    // آخر سطر: نفرّغه بدل حذفه
    tr.querySelectorAll("input").forEach((i) => (i.value = ""));
    fillCostCenter($(".in-cc", tr));
    updateName(tr);
    syncLock(tr);
  }
}

function updateTotals() {
  let debit = 0;
  let credit = 0;

  tbody.querySelectorAll("tr").forEach((tr) => {
    debit += toMilli($(".in-debit", tr).value);
    credit += toMilli($(".in-credit", tr).value);
  });

  $(".sum-debit", el).textContent = fmtMilli(debit);
  $(".sum-credit", el).textContent = fmtMilli(credit);

  // المبلغ كتابة (تلقائي): مجموع المدين، أو الأكبر إن لم يتطابقا بعد
  const words = Math.max(debit, credit);
  $(".amount-words", el).textContent = words
    ? `المبلغ كتابة: ${amountToWords(words / 1000, currencySelect.value)}`
    : "";

  const note = $(".balance-note", el);
  if (debit === 0 && credit === 0) {
    note.textContent = "";
    note.className = "balance-note";
  } else if (debit === credit) {
    note.textContent = "✓ المدين والدائن متطابقان";
    note.className = "balance-note ok";
  } else {
    note.textContent = `المدين والدائن غير متطابقين، الفرق: ${fmtMilli(Math.abs(debit - credit))}`;
    note.className = "balance-note bad";
  }
}

tbody.addEventListener("input", (e) => {
  const target = e.target;
  const tr = target.closest("tr");
  if (target.classList.contains("amount")) {
    target.value = toLatin(target.value).replace(/[^\d.,]/g, "");
    syncLock(tr);
    // القيد الافتتاحي: كل مبلغ رصيد حساب مستقل، فلا يُعدَّل حساب آخر تلقائياً
    if (tableLocked && typeSelect.value !== OPENING_TYPE) balanceLocked(tr);
  }
  if (target.classList.contains("in-acc")) {
    target.value = toLatin(target.value).replace(/\s/g, "");
    updateName(tr);
  }
  updateTotals();
});

// المبلغ: بدون فواصل أثناء الكتابة، ومع فواصل الآلاف عند الخروج من الحقل
tbody.addEventListener("focusin", (e) => {
  if (e.target.classList.contains("amount")) {
    e.target.value = e.target.value.replace(/,/g, "");
  }
});
tbody.addEventListener("focusout", (e) => {
  if (e.target.classList.contains("amount")) {
    const milli = toMilli(e.target.value);
    e.target.value = milli ? fmtMilli(milli) : "";
    syncLock(e.target.closest("tr"));
  }
});

tbody.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-del");
  if (!btn) return;
  removeLine(btn.closest("tr"));
  updateTotals();
});

$(".btn-add-line", el).addEventListener("click", () => {
  addLine().querySelector(".in-debit").focus();
});

/* ================== رسائل الأخطاء ================== */
function message(type, text) {
  // رسالة منبثقة صغيرة من الأسفل بدل النص الأحمر
  $(".form-error", el).textContent = "";
  if (type === "error" && text) showToast(text, "warn");
}

/* ================== وضع التعديل ================== */
function setEditMode(doc) {
  const on = Boolean(doc);
  $(".edit-banner", el).classList.toggle("hidden", !on);
  $(".edit-number", el).textContent = doc ? doc.number : "";
  $(".btn-save", el).textContent = on ? "حفظ التعديل" : "حفظ المستند";
  $(".btn-new", el).textContent = on ? "إلغاء التعديل" : "مستند جديد";
}

/* ================== مستند جديد ================== */
function resetForm() {
  autoClose.checked = false;
  setTableLocked(false);
  editingId = null;
  editingScope = null;
  numberTouched = false;
  setEditMode(null);

  for (const cls of [".f-bond-number", ".f-journal", ".f-statement"]) {
    $(cls, el).value = "";
  }
  skipOpening.checked = wasSkipped(); // تجاوز سابق في السنة نفسها يبقى
  syncSkipOpening();
  numberInput.value = suggestedNumber(); // الرقم المقترح، ويمكن تعديله
  fillTypeSelect(typeSelect, ENTRY_TYPES[0]);
  docDate.setValue(defaultDate()); // ضمن السنة المالية المختارة
  bondDate.setValue("");
  fillCurrencySelect(currencySelect, "");
  $(".f-cancelled", el).checked = false;
  signers.clear();
  clearRevenue();
  applyOpeningRule(); // أول مستند (رقم 1) يصبح قيداً افتتاحياً بتاريخ 1/1
  syncTypeOptions(); // الأنواع المستخدمة في السنة لا تُختار مرة أخرى
  syncAutoClose();

  tbody.replaceChildren();
  addLine();
  addLine();
  updateTotals();
  message("", "");
}

// يُستدعى من صفحة الكشف: يملأ الحقول بمستند محفوظ
function loadForEdit(doc) {
  autoClose.checked = false;
  setTableLocked(false);
  refreshAccounts();
  refreshCostCenters();
  resetForm();
  editingId = doc.id;
  editingScope = doc.scope;
  formDept = state.dept;
  setEditMode(doc);
  syncSkipOpening();

  fillTypeSelect(typeSelect, doc.type ?? ENTRY_TYPES[0]);
  numberInput.value = doc.number;
  docDate.setValue(doc.date);
  $(".f-bond-number", el).value = doc.bondNumber ?? "";
  bondDate.setValue(doc.bondDate ?? "");
  fillCurrencySelect(currencySelect, doc.currency ?? "");
  $(".f-journal", el).value = doc.journalNumber ?? "";
  signers.set(doc.signers);
  $(".f-statement", el).value = doc.statement ?? "";
  $(".f-cancelled", el).checked = Boolean(doc.cancelled);
  revFrom.setValue(doc.revenueFrom ?? "");
  revTo.setValue(doc.revenueTo ?? "");
  applyOpeningRule();
  syncTypeOptions();

  tbody.replaceChildren();
  for (const line of doc.lines?.length ? doc.lines : [{}]) {
    const tr = addLine();
    $(".in-debit", tr).value = line.debit
      ? fmtMilli(Math.round(line.debit * 1000))
      : "";
    $(".in-credit", tr).value = line.credit
      ? fmtMilli(Math.round(line.credit * 1000))
      : "";
    $(".in-acc", tr).value = line.accountNumber ?? "";

    const select = $(".in-cc", tr);
    const fallback = line.costCenterId
      ? { number: line.costCenter, name: line.costCenterName }
      : null;
    fillCostCenter(select, line.costCenterId ?? "", fallback);
    // نحتفظ ببيانات المركز المحذوف حتى لا تضيع عند حفظ التعديل
    if (fallback) {
      select.dataset.number = fallback.number ?? "";
      select.dataset.name = fallback.name ?? "";
    }

    updateName(tr);
    syncLock(tr);
  }
  updateTotals();
}

/* ================== الحفظ ================== */
function save(andPrint = false) {
  if (blockIfLocked()) return; // السنة المالية مغلقة: للعرض فقط
  const isNew = editingId === null;
  const date = docDate.getValue();
  const cancelled = $(".f-cancelled", el).checked;
  const type = typeSelect.value;

  // رقم المستند: إلزامي، أرقام فقط، وأكبر من صفر
  const rawNumber = toLatin(numberInput.value).replace(/\D/g, "");
  if (!rawNumber) {
    numberInput.focus();
    return message("error", "أدخل رقم المستند (أرقام فقط)");
  }
  const n = parseInt(rawNumber, 10);
  if (!Number.isSafeInteger(n) || n < 1) {
    numberInput.focus();
    return message("error", "رقم المستند يجب أن يكون رقماً أكبر من صفر");
  }
  const number = String(n); // 007 تصبح 7

  if (!date) return message("error", "اختر تاريخ المستند");
  const yearError = dateYearError(date);
  if (yearError) return message("error", yearError);

  // المستند رقم 1 هو القيد الافتتاحي: نوعه «قيد افتتاحي» (والتاريخ حر)
  if (n === 1 && type !== OPENING_TYPE) {
    return message("error", "المستند رقم 1 يجب أن يكون من نوع «قيد افتتاحي»");
  }

  // القيد الافتتاحي والختامي وقيود الغلق مرة واحدة في السنة،
  // وبعد غلق المصروفات أو الإيرادات لا يُضاف إلا قيود الغلق الباقية
  if (!cancelled) {
    const reason = typeBlockReason(
      type,
      isNew ? state.dept : editingScope,
      editingId,
      isNew,
    );
    if (reason) return message("error", reason);
  }

  // المستند الجديد يُحفظ في القسم المختار حالياً (ولا يظهر إلا فيه)
  // والمستند المعدَّل يبقى في قسمه الأصلي
  const scope = isNew ? state.dept : editingScope;
  const docs = loadRows(STORE_KEY, scope);

  // رقم المستند لا يتكرر بين المستندات التي تظهر معاً في هذا القسم
  const duplicate = loadVisible(STORE_KEY, scope).some(
    (d) =>
      d.id !== editingId &&
      (d.number === number || parseInt(d.number, 10) === n),
  );
  if (duplicate) {
    numberInput.focus();
    return message(
      "error",
      `رقم المستند ${number} موجود مسبقاً، اكتب رقماً آخر`,
    );
  }

  // ===== قراءة أسطر الجدول =====
  const lines = [];
  let debit = 0;
  let credit = 0;

  const rows = [...tbody.querySelectorAll("tr")];
  for (let index = 0; index < rows.length; index++) {
    const tr = rows[index];
    const debitText = $(".in-debit", tr).value.trim();
    const creditText = $(".in-credit", tr).value.trim();
    const accNumber = $(".in-acc", tr).value.trim();
    const select = $(".in-cc", tr);

    // سطر فارغ تماماً: نتجاوزه
    if (!debitText && !creditText && !accNumber && !select.value) continue;

    const d = toMilli(debitText);
    const c = toMilli(creditText);
    const accName = accountMap.get(accNumber) ?? "";

    // المستند البطال لا يُفحص جدوله
    if (!cancelled) {
      const row = index + 1;
      if (!accNumber) return message("error", `السطر ${row}: أدخل رقم الدليل`);
      if (!accName)
        return message(
          "error",
          `السطر ${row}: رقم الدليل غير موجود في الدليل المحاسبي`,
        );
      if (d && c)
        return message(
          "error",
          `السطر ${row}: لا يمكن إدخال مدين ودائن في نفس السطر`,
        );
      if (!d && !c)
        return message("error", `السطر ${row}: أدخل مبلغ المدين أو الدائن`);
    }

    // مركز التكلفة (اختياري)
    const cc = costCenters.find((item) => String(item.id) === select.value);
    debit += d;
    credit += c;
    lines.push({
      debit: d / 1000,
      credit: c / 1000,
      accountNumber: accNumber,
      accountName: accName,
      costCenterId: select.value,
      costCenter: cc ? cc.number : (select.dataset.number ?? ""),
      costCenterName: cc ? cc.name : (select.dataset.name ?? ""),
    });
  }

  // ===== فحوصات المستند كله =====
  if (!cancelled) {
    if (lines.length === 0) {
      return message("error", "أضف سطراً واحداً على الأقل في الجدول");
    }

    // المدين يساوي الدائن، وإلا لا يُحفظ المستند
    if (debit !== credit) {
      return message(
        "error",
        `لا يمكن حفظ المستند: المدين والدائن غير متطابقين (الفرق ${fmtMilli(Math.abs(debit - credit))})`,
      );
    }
  }

  const data = {
    type,
    number,
    date,
    bondNumber: toLatin($(".f-bond-number", el).value).trim(),
    bondDate: bondDate.getValue(),
    statement: $(".f-statement", el).value.trim(),
    currency: $(".f-currency", el).value,
    journalNumber: toLatin($(".f-journal", el).value).trim(),
    signers: signers.get(),
    cancelled,
    lines,
    totalDebit: debit / 1000,
    totalCredit: credit / 1000,
    amountWords: amountToWords(debit / 1000, $(".f-currency", el).value),
    // قيد إثبات الإيرادات: الفترة التي جُلبت منها وصولات القبض (لتنبيه التكرار)
    revenueFrom: type === REVENUE_TYPE ? revFrom.getValue() : "",
    revenueTo: type === REVENUE_TYPE ? revTo.getValue() : "",
  };

  // حفظ التعديل
  if (!isNew) {
    const index = docs.findIndex((d) => d.id === editingId);
    if (index === -1) return message("error", "هذا المستند لم يعد موجوداً");
    docs[index] = {
      ...docs[index],
      ...data,
      updatedAt: new Date().toISOString(),
    };
    saveRows(STORE_KEY, scope, docs);
    if (andPrint) printVoucher("journal", data);
    numbering.reserve(scope, number);
    resetForm();
    navigate("page-journal-report"); // الرجوع إلى الكشف
    showToast(`تم تعديل مستند القيد رقم ${number}`, "edit");
    return;
  }

  // مستند جديد
  docs.push({
    id: Date.now(),
    ...data,
    ...(skipOpening.checked ? { skippedOpening: true } : {}),
    createdAt: new Date().toISOString(),
  });
  saveRows(STORE_KEY, scope, docs);
  if (andPrint) printVoucher("journal", data);
  numbering.markSaved(scope, number); // يكمل الاقتراح بعد هذا الرقم (ويتخطى الأرقام المحفوظة)
  resetForm();
  showToast(
    n === 1
      ? "تم حفظ القيد الافتتاحي (مستند رقم 1)"
      : `تم حفظ مستند القيد رقم ${number}`,
    "success",
  );
}

$(".btn-save", el).addEventListener("click", () => save(false));
$(".btn-save-print", el).addEventListener("click", () => save(true));
$(".btn-new", el).addEventListener("click", () => {
  const wasEditing = editingId !== null;
  resetForm();
  if (wasEditing) navigate("page-journal-report"); // إلغاء التعديل
});

/* ================== واجهة الصفحة ================== */
// تُنفَّذ كلما فُتحت الصفحة أو تغيّر القسم
function render() {
  refreshAccounts();
  refreshCostCenters();
  $(".dept-name", el).textContent = DEPARTMENTS[state.dept];

  // المستندات لكل قسم: عند تغيير القسم نبدأ مستنداً جديداً حتى لا يُحفظ في القسم الخطأ
  if (formDept !== null && formDept !== state.dept) resetForm();
  formDept = state.dept;

  syncSkipOpening();
  // نحدّث الرقم المقترح فقط إذا لم يكتب المستخدم رقماً بيده
  if (editingId === null && !numberTouched) {
    const next = String(suggestedNumber());
    if (numberInput.value !== next) {
      numberInput.value = next;
      numberChanged();
    }
  }

  syncTypeOptions();

  // نحدّث قوائم مراكز التكلفة في الأسطر (قد تكون أُضيفت مراكز جديدة)
  tbody.querySelectorAll("tr").forEach((tr) => {
    const select = $(".in-cc", tr);
    const fallback = select.dataset.number
      ? { number: select.dataset.number, name: select.dataset.name }
      : null;
    fillCostCenter(select, select.value, fallback);
    updateName(tr);
  });
}

resetForm();

export default {
  id: "page-journal",
  el,
  render,
  reset: resetForm,
  loadForEdit,
};
