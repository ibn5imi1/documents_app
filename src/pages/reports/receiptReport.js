// receiptReport
import { state, DEPARTMENTS } from "../../core/state.js";
import { printVoucher } from "../../core/voucherPrint.js";
import { openDocDetails } from "../../core/docDetails.js";
import { loadRows, saveRows, loadVisible } from "../../core/storage.js";
import { $, toLatin, normalize } from "../../core/utils.js";
import { formatDate } from "../../core/dates.js";
import { createDateField } from "../../core/datePicker.js";
import { navigate } from "../../core/nav.js";
import { createLoader, createRowRenderer } from "../../core/loader.js";
import { showToast } from "../../core/toast.js";
import { blockIfLocked } from "../../core/fiscalYear.js"; // السنة المغلقة: للعرض فقط
import { exportToExcel } from "../../core/excelExport.js";
import receipt, { STORE_KEY, numbering } from "../documents/receipt.js";

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-receipt-report";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">بحث وصل قبض <span class="dept-badge"></span></h2>

  <div class="filter-box">
    <label class="field"><span>البحث بواسطة</span>
      <select class="r-key">
        <option value="number">رقم الوصل</option>
        <option value="cheque">رقم الصك</option>
        <option value="iban">رقم IBAN</option>
        <option value="receiver">المستفيد</option>
        <option value="cashier">أمين الصندوق</option>
        <option value="method">طريقة القبض</option>
      </select></label>
    <label class="field field-value"><span>القيمة</span>
      <input class="r-value" type="text" autocomplete="off" /></label>
    <label class="field field-method hidden"><span>الطريقة</span>
      <select class="r-method">
        <option value="cash">نقد</option>
        <option value="cheque">صك</option>
        <option value="transfer">حوالة</option>
      </select></label>
    <div class="field"><span>من تاريخ <em class="req">*</em></span>
      <div class="host-from"></div></div>
    <div class="field"><span>إلى تاريخ <em class="req">*</em></span>
      <div class="host-to"></div></div>
    <label class="field"><span>الترتيب</span>
      <select class="r-sort">
        <option value="last">من آخر وصل إلى أول وصل</option>
        <option value="date-asc">حسب التاريخ تصاعدي</option>
        <option value="date-desc">حسب التاريخ تنازلي</option>
        <option value="number-asc">حسب رقم الوصل تصاعدي</option>
        <option value="number-desc">حسب رقم الوصل تنازلي</option>
        <option value="amount-asc">حسب المبلغ تصاعدي</option>
        <option value="amount-desc">حسب المبلغ تنازلي</option>
        <option value="cheque-asc">حسب رقم الصك تصاعدي</option>
        <option value="cheque-desc">حسب رقم الصك تنازلي</option>
      </select></label>
    <div class="filter-actions">
      <button class="btn btn-primary r-show" type="button">بحث</button>
      <button class="btn btn-light r-clear" type="button">مسح</button>
      <button class="btn btn-light r-export no-print" type="button">تصدير Excel</button>
    </div>
  </div>
  <p class="filter-hint">
    التاريخ (من وإلى) إلزامي. عند البحث برقم الوصل أو رقم الصك أو اسم المستفيد أو أمين الصندوق وكتابة قيمة يتم تجاهل التاريخ.
  </p>
  <p class="form-error error"></p>

  <!-- ملخص المقبوضات لكل عملة -->
  <div class="rcpt-summary hidden"></div>

  <p class="count"></p>

  <div class="table-wrap">
    <table class="rcrpt-table">
      <thead>
        <tr>
          <th class="c-seq" style="display:table-cell;width:var(--seq-w,56px);min-width:var(--seq-w,56px);text-align:center;white-space:nowrap">ت</th>
          <th class="c-docno">رقم الوصل</th>
          <th class="c-date">التاريخ</th>
          <th class="c-who">المستفيد</th>
          <th class="c-cashier">أمين الصندوق</th>
          <th class="c-method">الطريقة</th>
          <th class="c-cheque">رقم الصك</th>
          <th class="c-iban" style="width:240px;min-width:240px;white-space:nowrap">رقم IBAN</th>
          <th class="c-cur">العملة</th>
          <th class="c-amount">المبلغ</th>
          <th class="c-words">المبلغ كتابة</th>
          <th class="c-accs">الحسابات</th>
          <th class="c-act">إجراءات</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
    <p class="empty"></p>
  </div>

  <!-- نافذة تأكيد الحذف (داخل الصفحة نفسها) -->
  <dialog class="confirm-dialog">
    <h3>تأكيد الحذف</h3>
    <p class="delete-text"></p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-danger btn-delete-yes">تأكيد الحذف</button>
      <button type="button" class="btn btn-light btn-delete-no">إلغاء</button>
    </div>
  </dialog>
`;

const tbody = $("tbody", el);
const fromField = createDateField();
const toField = createDateField();
$(".host-from", el).appendChild(fromField.el);
$(".host-to", el).appendChild(toField.el);

// لودر عند كثرة الوصولات
const loader = createLoader($(".table-wrap", el));
const drawRows = createRowRenderer({ tbody, loader });

let searched = false;
let errorTimer = null;
let shownDocs = []; // الوصولات المعروضة حالياً (للتصدير)
let lastPeriod = ""; // نص الفترة في آخر كشف (للتصدير)

/* ================== أدوات ================== */
function showError(text) {
  // رسالة منبثقة صغيرة من الأسفل بدل النص الأحمر
  $(".form-error", el).textContent = "";
  if (text) showToast(text, "warn");
}

function showEmpty(text) {
  const empty = $(".empty", el);
  empty.textContent = text ?? "";
  empty.classList.toggle("hidden", !text);
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text ?? "";
  if (className) td.className = className;
  return td;
}

// خلية التسلسل «ت»: تظهر دائماً وتتسع بحسب عدد خانات آخر رقم (--seq-w)
function seqCell(n) {
  const td = document.createElement("td");
  td.className = "c-seq";
  td.style.cssText =
    "display:table-cell;width:var(--seq-w,56px);min-width:var(--seq-w,56px);text-align:center;white-space:nowrap";
  td.textContent = n;
  return td;
}

// IBAN: سطر واحد من اليسار إلى اليمين، بعرض يكفي الرقم كاملاً
function ibanCell(text) {
  const td = cell(text, "c-iban");
  td.style.cssText =
    "width:240px;min-width:240px;white-space:nowrap;direction:ltr;text-align:center;overflow:hidden;text-overflow:ellipsis";
  if (text) td.title = text;
  return td;
}

function button(label, extraClass, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `btn btn-small ${extraClass}`.trim();
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

const toMilli = (n) => Math.round((Number(n) || 0) * 1000);
const fmtMilli = (m) =>
  (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });
const fmtAmount = (n) => fmtMilli(toMilli(n));

/* ================== نوع الكشف وتعطيل التاريخ ================== */
// عند كتابة قيمة (رقم وصل/صك أو اسم) يُتجاهل التاريخ: نعطّل الحقلين ونغيّر لونهما
function setDatesDisabled(disabled) {
  for (const field of [fromField, toField]) {
    field.el.classList.toggle("disabled", disabled);
    $(".date-input", field.el).disabled = disabled;
    field.el.closest(".field")?.classList.toggle("ignored", disabled);
  }
}

// بحسب "الكشف بواسطة": حقل القيمة، أو قائمة الطريقة (نقد/صك)
function syncKeyUI() {
  const isMethod = $(".r-key", el).value === "method";
  $(".field-value", el).classList.toggle("hidden", isMethod);
  $(".field-method", el).classList.toggle("hidden", !isMethod);
  setDatesDisabled(!isMethod && $(".r-value", el).value.trim() !== "");
}

/* ================== الترتيب ================== */
// مقارنة نصية عادية (للتواريخ بصيغة 2026-11-19)
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// مقارنة رقمية ذكية (للأرقام مثل 2 قبل 10)
const compareNumeric = (a, b) =>
  String(a).localeCompare(String(b), undefined, { numeric: true });

function sortDocs(docs, sortKey) {
  // الافتراضي: آخر وصل أُدخل يظهر أولاً
  if (sortKey === "last") return docs.sort((a, b) => b.id - a.id);

  const [field, direction] = sortKey.split("-"); // مثل date-asc
  const sign = direction === "desc" ? -1 : 1;

  return docs.sort((a, b) => {
    if (field === "amount") {
      return (
        ((a.total || 0) - (b.total || 0) ||
          compareNumeric(a.number, b.number)) * sign
      );
    }
    if (field === "date") {
      return (
        (compareText(a.date, b.date) || compareNumeric(a.number, b.number)) *
        sign
      );
    }
    if (field === "number") return compareNumeric(a.number, b.number) * sign;

    // رقم الصك: الوصل النقدي (بلا صك) يبقى في آخر القائمة في الاتجاهين
    const va = String(a.chequeNumber ?? "").trim();
    const vb = String(b.chequeNumber ?? "").trim();
    if (!va && vb) return 1;
    if (va && !vb) return -1;
    return (
      (compareNumeric(va, vb) || compareNumeric(a.number, b.number)) * sign
    );
  });
}

/* ================== الكشف ================== */
function search() {
  showError("");
  const key = $(".r-key", el).value;
  const value = toLatin($(".r-value", el).value).trim();
  const from = fromField.getValue();
  const to = toField.getValue();

  const isMethod = key === "method";
  const ignoreDates = !isMethod && value !== "";

  // التاريخ إلزامي، إلا عند البحث بقيمة (رقم وصل/صك أو اسم) فيُتجاهل
  if (!ignoreDates) {
    if (!from) return showError("اختر تاريخ البداية (من تاريخ)");
    if (!to) return showError("اختر تاريخ النهاية (إلى تاريخ)");
    if (from > to)
      return showError("تاريخ البداية يجب أن يكون قبل تاريخ النهاية");
  }

  // وصولات القسم + وصولات "الكل"
  let docs = loadVisible(STORE_KEY, state.dept);

  if (isMethod) {
    // الكشف بطريقة القبض (نقد أو صك) داخل الفترة
    const wanted = $(".r-method", el).value;
    docs = docs.filter(
      (d) => d.method === wanted && d.date >= from && d.date <= to,
    );
  } else if (value) {
    if (key === "receiver" || key === "cashier") {
      // المستفيد أو أمين الصندوق: يكفي أن يحتوي الاسم على النص
      // (بغض النظر عن الهمزات والتاء المربوطة)
      const field = key === "receiver" ? "receiverName" : "cashierName";
      const term = normalize(value);
      docs = docs.filter((d) => normalize(d[field] ?? "").includes(term));
    } else {
      // رقم الوصل أو رقم الصك: مطابقة تامة
      const field =
        key === "cheque"
          ? "chequeNumber"
          : key === "iban"
            ? "ibanNumber"
            : "number";
      const wanted =
        key === "iban" ? value.toUpperCase().replace(/\s/g, "") : value;
      docs = docs.filter((d) => String(d[field] ?? "").trim() === wanted);
    }
  } else {
    // الكشف بالفترة
    docs = docs.filter((d) => d.date >= from && d.date <= to);
  }

  sortDocs(docs, $(".r-sort", el).value);

  shownDocs = docs;
  lastPeriod = ignoreDates
    ? ""
    : `الفترة: من ${formatDate(from)} إلى ${formatDate(to)}`;
  searched = true;
  renderTable(docs);
}

/* ================== ملخص المقبوضات ================== */
// إحصاء كل عملة: عدد الوصولات، الإجمالي، المقبوض نقداً، والمقبوض بصكوك
// (يُستعمل في البطاقات وفي التصدير إلى Excel)
function summaryOf(docs) {
  const byCurrency = new Map();
  for (const doc of docs) {
    const stats = byCurrency.get(doc.currency) ?? {
      count: 0,
      total: 0,
      cash: 0,
      cheque: 0,
      transfer: 0,
    };
    const total = toMilli(doc.total);
    stats.count += 1;
    stats.total += total;
    const kind =
      doc.method === "cheque" || doc.method === "transfer"
        ? doc.method
        : "cash";
    stats[kind] += total;
    byCurrency.set(doc.currency, stats);
  }
  return byCurrency;
}

// بطاقة لكل عملة
function renderSummary(docs) {
  const box = $(".rcpt-summary", el);
  box.replaceChildren();
  box.classList.toggle("hidden", docs.length === 0);
  if (!docs.length) return;

  for (const [currency, stats] of summaryOf(docs)) {
    const card = document.createElement("div");
    card.className = "sum-card";
    card.innerHTML = `
      <h4 class="sc-title"></h4>
      <div class="sc-row"><span>عدد الوصولات</span><strong class="sc-count"></strong></div>
      <div class="sc-row sc-main"><span>إجمالي المقبوض</span><strong class="sc-total"></strong></div>
      <div class="sc-row"><span>نقداً</span><strong class="sc-cash"></strong></div>
      <div class="sc-row"><span>بصكوك</span><strong class="sc-cheque"></strong></div>
      <div class="sc-row"><span>بحوالات</span><strong class="sc-transfer"></strong></div>
    `;
    $(".sc-title", card).textContent = currency || "بدون عملة";
    $(".sc-count", card).textContent = stats.count;
    $(".sc-total", card).textContent = fmtMilli(stats.total);
    $(".sc-cash", card).textContent = fmtMilli(stats.cash);
    $(".sc-cheque", card).textContent = fmtMilli(stats.cheque);
    $(".sc-transfer", card).textContent = fmtMilli(stats.transfer);
    box.append(card);
  }
}

/* ================== الجدول ================== */
const METHOD_LABEL = { cash: "نقد", cheque: "صك", transfer: "حوالة" };
const methodLabel = (method) => METHOD_LABEL[method] ?? "نقد";

function methodCell(method) {
  const td = document.createElement("td");
  const badge = document.createElement("span");
  badge.className = `method-badge ${method in METHOD_LABEL ? method : "cash"}`;
  badge.textContent = methodLabel(method);
  td.append(badge);
  return td;
}

// الحسابات: كل حساب في سطر مع مبلغه
function accountsCell(lines) {
  const td = document.createElement("td");
  for (const line of lines ?? []) {
    const item = document.createElement("div");
    item.className = "rcrpt-line";
    item.textContent = `${line.accountName || line.accountNumber} — ${fmtAmount(line.amount)}`;
    td.append(item);
  }
  return td;
}

function buildRow(doc, index) {
  const tr = document.createElement("tr");
  tr.append(
    seqCell(index + 1),
    cell(doc.number),
    cell(formatDate(doc.date)),
    cell(doc.receiverName),
    cell(doc.cashierName),
    methodCell(doc.method),
    cell(doc.chequeNumber),
    ibanCell(doc.ibanNumber),
    cell(doc.currency),
    cell(fmtAmount(doc.total)),
  );

  // المبلغ كتابة: سطران كحد أقصى والنص الكامل عند تمرير المؤشر
  const words = document.createElement("td");
  const clamp = document.createElement("div");
  clamp.className = "rpt-stmt";
  clamp.textContent = doc.amountWords ?? "";
  clamp.title = doc.amountWords ?? "";
  words.append(clamp);
  tr.append(words);

  tr.append(accountsCell(doc.lines));

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(
    button("كشف", "", () => openDocDetails("receipt", doc)),
    button("طباعة", "", () => printVoucher("receipt", doc)),
    button("تعديل", "lock-hide", () => edit(doc)),
    button("حذف", "btn-danger lock-hide", () => askDelete(doc)),
  );
  // منع التفاف نص الأزرار: الصف الواحد بلا كسر
  actions.style.cssText =
    "display:flex;flex-wrap:nowrap;gap:6px;justify-content:center";
  for (const b of actions.children) {
    b.style.whiteSpace = "nowrap";
    b.style.padding = "6px 10px";
    b.style.flex = "0 0 auto";
  }
  actionsCell.style.whiteSpace = "nowrap";
  actionsCell.style.minWidth = "270px";
  actionsCell.append(actions);
  tr.append(actionsCell);

  return tr;
}

function renderTable(docs) {
  const seqW = Math.max(56, String(docs.length).length * 12 + 32);
  $("th.c-seq", el).closest("table").style.setProperty("--seq-w", `${seqW}px`);
  $(".count", el).textContent = `عدد الوصولات: ${docs.length}`;
  showEmpty(docs.length ? "" : "لا توجد وصولات مطابقة");
  renderSummary(docs);
  drawRows(docs, buildRow);
}

function edit(doc) {
  if (blockIfLocked()) return;
  receipt.loadForEdit(doc);
  navigate("page-receipt");
}

/* ================== الحذف ================== */
const deleteDialog = $(".confirm-dialog", el);
let pendingDelete = null;

// 1) الضغط على "حذف": تظهر نافذة التأكيد
function askDelete(doc) {
  if (blockIfLocked()) return;
  pendingDelete = doc;
  $(".delete-text", el).textContent =
    `هل تريد حذف وصل القبض رقم ${doc.number}؟ لا يمكن التراجع عن الحذف.`;
  deleteDialog.showModal();
}

// يحذف الوصل بالرقم التعريفي، وإن لم يجده في قسمه يبحث في بقية الأقسام
function deleteFromStorage(doc) {
  const scopes = new Set(
    [doc.scope, ...Object.keys(DEPARTMENTS)].filter(Boolean),
  );
  for (const scope of scopes) {
    const rows = loadRows(STORE_KEY, scope);
    if (rows.some((d) => String(d.id) === String(doc.id))) {
      saveRows(
        STORE_KEY,
        scope,
        rows.filter((d) => String(d.id) !== String(doc.id)),
      );
      return true;
    }
  }
  return false;
}

// 2) الضغط على "تأكيد الحذف": نحذف ثم تظهر الرسالة الصغيرة أسفل الشاشة
function performDelete(doc) {
  try {
    // نسجّل الرقم حتى لا يُقترح مرة ثانية (فشله لا يمنع الحذف)
    try {
      numbering.reserve(doc.scope, doc.number);
    } catch (error) {
      console.warn("تعذّر تسجيل الرقم المحذوف", error);
    }

    if (!deleteFromStorage(doc)) {
      showToast(
        `تعذّر الحذف: الوصل رقم ${doc.number} غير موجود في التخزين`,
        "delete",
      );
    } else {
      showToast(`تم حذف وصل القبض رقم ${doc.number}`, "delete");
    }
  } catch (error) {
    console.error(error);
    showToast(`تعذّر حذف الوصل: ${error.message}`, "delete");
  }

  search(); // نحدّث الجدول في كل الأحوال
}

$(".btn-delete-no", el).addEventListener("click", () => {
  pendingDelete = null;
  deleteDialog.close();
});

$(".btn-delete-yes", el).addEventListener("click", () => {
  const doc = pendingDelete;
  pendingDelete = null;
  deleteDialog.close();
  if (doc) performDelete(doc);
});

/* ================== مسح الفلاتر ================== */
function clearFilters() {
  $(".r-key", el).value = "number";
  $(".r-value", el).value = "";
  $(".r-method", el).value = "cash";
  $(".r-sort", el).value = "last";
  fromField.setValue("");
  toField.setValue("");
  syncKeyUI();
  showError("");
  searched = false;
  shownDocs = [];
  renderSummary([]);
  drawRows([], buildRow);
  $(".count", el).textContent = "";
  showEmpty("اختر الفترة (من وإلى) أو اكتب رقماً أو اسماً ثم اضغط «عرض»");
}

/* ================== الأحداث ================== */
$(".r-show", el).addEventListener("click", search);
$(".r-clear", el).addEventListener("click", clearFilters);
$(".r-value", el).addEventListener("keydown", (e) => {
  if (e.key === "Enter") search();
});

// تصدير الكشف المعروض (مع ملخص المقبوضات) إلى Excel
$(".r-export", el).addEventListener("click", () => {
  if (!searched || !shownDocs.length)
    return showError("اعرض نتائج البحث أولاً (لا توجد بيانات للتصدير)");

  const summary = [...summaryOf(shownDocs)].map(([currency, s]) => [
    currency || "بدون عملة",
    s.count,
    s.total / 1000,
    s.cash / 1000,
    s.cheque / 1000,
    s.transfer / 1000,
  ]);

  exportToExcel({
    fileName: "كشف وصل قبض",
    sheetName: "كشف وصل قبض",
    title: "كشف وصل قبض",
    notes: [
      `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`,
      lastPeriod,
      $(".count", el).textContent,
    ].filter(Boolean),
    widths: [6, 12, 14, 24, 24, 10, 14, 28, 12, 16, 40, 45],
    tables: [
      {
        title: "ملخص المقبوضات",
        head: [
          "العملة",
          "عدد الوصولات",
          "إجمالي المقبوض",
          "نقداً",
          "بصكوك",
          "بحوالات",
        ],
        body: summary,
      },
      {
        head: [
          "ت",
          "رقم الوصل",
          "التاريخ",
          "المستفيد",
          "أمين الصندوق",
          "الطريقة",
          "رقم الصك",
          "رقم IBAN",
          "العملة",
          "المبلغ",
          "المبلغ كتابة",
          "الحسابات",
        ],
        body: shownDocs.map((d, i) => [
          i + 1,
          d.number,
          formatDate(d.date),
          d.receiverName ?? "",
          d.cashierName ?? "",
          methodLabel(d.method),
          d.chequeNumber ?? "",
          d.ibanNumber ?? "",
          d.currency ?? "",
          Number(d.total) || 0,
          d.amountWords ?? "",
          (d.lines ?? [])
            .map(
              (l) =>
                `${l.accountName || l.accountNumber} — ${fmtAmount(l.amount)}`,
            )
            .join("\n"),
        ]),
      },
    ],
  });
});

// تغيير طريقة الكشف، أو كتابة قيمة: نحدّث الحقول وحالة التاريخ
$(".r-key", el).addEventListener("change", syncKeyUI);
$(".r-value", el).addEventListener("input", syncKeyUI);

// تغيير الترتيب أو الطريقة بعد عرض النتائج يحدّثها فوراً
$(".r-sort", el).addEventListener("change", () => {
  if (searched) search();
});
$(".r-method", el).addEventListener("change", () => {
  if (searched) search();
});

/* ================== واجهة الصفحة ================== */
function render() {
  $(".dept-badge", el).textContent = DEPARTMENTS[state.dept];
  if (searched) search(); // تحديث النتائج (بعد تعديل أو تغيير قسم)
}

function reset() {
  clearFilters();
}

reset();

export default { id: "page-receipt-report", el, render, reset };
