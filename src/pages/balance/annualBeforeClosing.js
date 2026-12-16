import {
  state,
  DEPARTMENTS,
  OPENING_TYPE,
  CLOSING_TYPES,
} from "../../core/state.js";
import { loadRows, loadVisible } from "../../core/storage.js";
import { $, compareNumbers } from "../../core/utils.js";
import { createLoader, createRowRenderer } from "../../core/loader.js";
import { showToast } from "../../core/toast.js";
import { exportTrialBalance } from "../../core/excelExport.js";
import { STORE_KEY as PAYMENT_STORE } from "../documents/payment.js";
import { STORE_KEY as JOURNAL_STORE } from "../documents/journal.js";

const ACCOUNTS_STORE = "accounts"; // الدليل المحاسبي (مشترك لكل الأقسام)

/* ================== المبالغ ================== */
// المبالغ تُحسب بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
const toMilli = (n) => Math.round((Number(n) || 0) * 1000);
// الصفر يظهر 0 (وليس خانة فارغة)
const fmt = (m) =>
  (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });

// السنة المالية = سنة تاريخ المستند (كانون الثاني إلى كانون الأول)
const yearOf = (date) => String(date ?? "").slice(0, 4);

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-tb-annual-before";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">ميزان المراجعة السنوي (قبل الغلق) <span class="dept-badge"></span></h2>

  <div class="filter-box tb-filter">
    <label class="field"><span>السنة المالية <em class="req">*</em></span>
      <select class="tb-year"></select></label>
    <div class="filter-actions">
      <button class="btn btn-light tb-export no-print" type="button">تصدير Excel</button>
    </div>
  </div>
  <p class="filter-hint">
    الأرصدة الافتتاحية من القيد الافتتاحي لتلك السنة. مجموع الحركة السنوية تشمل مستندات الصرف وقيود اليومية
    (عدا القيد الافتتاحي وقيود الغلق). أرصدة الحركة السنوية هو الفرق بين مدين الحركة ودائنها،
    ويوضع في الجهة الأكبر. والأرصدة النهائية = (الافتتاحي + أرصدة الحركة السنوية) مدين ناقص دائن، ويوضع الفرق في الجهة الأكبر.
    والمستندات البطالة لا تدخل.
  </p>
  <p class="start-hint"></p>

  <div class="tb-results hidden">
    <p class="count"></p>

    <div class="table-wrap">
      <table class="tb-table">
        <colgroup>
          <col style="width: 50px" />
          <col style="width: 100px" />
          <col style="width: 440px" />
          <col span="8" style="width: 120px" />
        </colgroup>
        <thead>
          <tr>
            <th rowspan="2" class="c-seq">ت</th>
            <th rowspan="2" class="c-acc">الدليل المحاسبي</th>
            <th rowspan="2" class="c-name">اسم الحساب</th>
            <th colspan="2" class="tb-group g-open">الأرصدة الافتتاحية</th>
            <th colspan="2" class="tb-group g-move">مجموع الحركة السنوية</th>
            <th colspan="2" class="tb-group g-bal">أرصدة الحركة السنوية</th>
            <th colspan="2" class="tb-group g-final">الأرصدة النهائية</th>
          </tr>
          <tr>
            <th class="g-open">مدين</th>
            <th class="g-open">دائن</th>
            <th class="g-move">مدين</th>
            <th class="g-move">دائن</th>
            <th class="g-bal">مدين</th>
            <th class="g-bal">دائن</th>
            <th class="g-final">مدين</th>
            <th class="g-final">دائن</th>
          </tr>
        </thead>
        <tbody></tbody>
        <tfoot>
          <tr>
            <td colspan="3" class="t-label">المجموع</td>
            <td class="t-od"></td>
            <td class="t-oc"></td>
            <td class="t-md"></td>
            <td class="t-mc"></td>
            <td class="t-bd"></td>
            <td class="t-bc"></td>
            <td class="t-fd"></td>
            <td class="t-fc"></td>
          </tr>
        </tfoot>
      </table>
      <p class="empty hidden">لا توجد حركات في هذه السنة المالية</p>
    </div>

    <p class="tb-check"></p>
  </div>
`;

const yearSelect = $(".tb-year", el);
const tbody = $("tbody", el);

// لودر عند كثرة الحسابات
const loader = createLoader($(".table-wrap", el));
const drawRows = createRowRenderer({ tbody, loader });

let lastView = null; // { rows, totals } آخر ميزان معروض (للتصدير)

/* ================== السنوات المتاحة ================== */
// السنوات التي فيها مستندات + السنة الحالية (الأحدث أولاً)
function collectYears() {
  const years = new Set([String(new Date().getFullYear())]);
  for (const store of [PAYMENT_STORE, JOURNAL_STORE]) {
    for (const doc of loadVisible(store, state.dept)) {
      if (!doc.cancelled) years.add(yearOf(doc.date));
    }
  }
  return [...years]
    .filter((year) => /^\d{4}$/.test(year))
    .sort((a, b) => b.localeCompare(a));
}

function fillYears() {
  const keep = yearSelect.value;
  yearSelect.replaceChildren(new Option("اختر السنة المالية", ""));
  for (const year of collectYears()) yearSelect.append(new Option(year, year));
  yearSelect.value = [...yearSelect.options].some((o) => o.value === keep)
    ? keep
    : "";
}

/* ================== حساب الميزان ================== */
function computeBalances(year) {
  const map = new Map(); // رقم الحساب -> أرصدته

  const rowOf = (line) => {
    let row = map.get(line.accountNumber);
    if (!row) {
      row = {
        number: line.accountNumber,
        fallback: line.accountName ?? "",
        od: 0,
        oc: 0,
        md: 0,
        mc: 0,
      };
      map.set(line.accountNumber, row);
    }
    return row;
  };

  const addOpening = (line) => {
    const row = rowOf(line);
    row.od += toMilli(line.debit);
    row.oc += toMilli(line.credit);
  };
  const addMovement = (line) => {
    const row = rowOf(line);
    row.md += toMilli(line.debit);
    row.mc += toMilli(line.credit);
  };

  // مستندات الصرف: حركة
  for (const doc of loadVisible(PAYMENT_STORE, state.dept)) {
    if (doc.cancelled || yearOf(doc.date) !== year) continue;
    for (const line of doc.lines ?? []) {
      if (line.accountNumber) addMovement(line);
    }
  }

  // قيود اليومية: الافتتاحي رصيد افتتاحي، وقيود الغلق خارج هذا الميزان، والبقية حركة
  for (const doc of loadVisible(JOURNAL_STORE, state.dept)) {
    if (doc.cancelled || yearOf(doc.date) !== year) continue;
    const isOpening = doc.type === OPENING_TYPE;
    if (!isOpening && CLOSING_TYPES.includes(doc.type)) continue;

    for (const line of doc.lines ?? []) {
      if (!line.accountNumber) continue;
      if (isOpening) addOpening(line);
      else addMovement(line);
    }
  }

  const names = new Map(
    loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
  );

  const rows = [...map.values()]
    .filter((r) => r.od || r.oc || r.md || r.mc)
    .map((r) => {
      // مجموع أرصدة الحركة السنوية: الفرق بين مدين الحركة ودائنها،
      // يوضع في الجهة الأكبر والجهة الأخرى 0
      const net = r.md - r.mc;
      const bd = net > 0 ? net : 0;
      const bc = net < 0 ? -net : 0;

      // الأرصدة النهائية: (الافتتاحي + أرصدة الحركة) مدين ودائن، ثم الكبير ناقص الصغير
      // يوضع في جهة الكبير والجهة الأخرى 0
      const finalNet = r.od + bd - (r.oc + bc);
      const fd = finalNet > 0 ? finalNet : 0;
      const fc = finalNet < 0 ? -finalNet : 0;

      return {
        number: r.number,
        name: names.get(r.number) ?? (r.fallback || r.number),
        od: r.od,
        oc: r.oc,
        md: r.md,
        mc: r.mc,
        bd,
        bc,
        fd,
        fc,
      };
    })
    .sort((a, b) => compareNumbers(a.number, b.number))
    .map((row, index) => ({ ...row, seq: index + 1 }));

  const totals = rows.reduce(
    (sum, r) => ({
      od: sum.od + r.od,
      oc: sum.oc + r.oc,
      md: sum.md + r.md,
      mc: sum.mc + r.mc,
      bd: sum.bd + r.bd,
      bc: sum.bc + r.bc,
      fd: sum.fd + r.fd,
      fc: sum.fc + r.fc,
    }),
    { od: 0, oc: 0, md: 0, mc: 0, bd: 0, bc: 0, fd: 0, fc: 0 },
  );

  return { rows, totals };
}

/* ================== الجدول ================== */
function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text ?? "";
  if (className) td.className = className;
  return td;
}

function buildRow(row) {
  const tr = document.createElement("tr");
  tr.append(
    cell(row.seq, "c-seq"),
    cell(row.number, "c-acc"),
    cell(row.name, "c-name"),
    cell(fmt(row.od), "num g-open"),
    cell(fmt(row.oc), "num g-open"),
    cell(fmt(row.md), "num g-move"),
    cell(fmt(row.mc), "num g-move"),
    cell(fmt(row.bd), "num g-bal"),
    cell(fmt(row.bc), "num g-bal"),
    cell(fmt(row.fd), "num g-final"),
    cell(fmt(row.fc), "num g-final"),
  );
  return tr;
}

function show() {
  const year = yearSelect.value;
  const results = $(".tb-results", el);

  // لم تُختر سنة بعد
  if (!year) {
    lastView = null;
    results.classList.add("hidden");
    $(".start-hint", el).textContent = "";
    drawRows([], buildRow);
    return;
  }

  $(".start-hint", el).textContent = "";
  results.classList.remove("hidden");

  const { rows, totals } = computeBalances(year);

  // عمود «ت» يتسع بحسب عدد خانات آخر تسلسل (3 أرقام، 4 أرقام...)

  $("colgroup col", el).style.width =
    `${Math.max(50, String(rows.length).length * 12 + 32)}px`;
  lastView = { rows, totals };

  $(".count", el).textContent =
    `السنة المالية ${year} (من ${year}/01/01 إلى ${year}/12/31) — عدد الحسابات: ${rows.length}`;
  $(".empty", el).classList.toggle("hidden", rows.length > 0);

  // المجاميع في آخر الجدول
  for (const key of ["od", "oc", "md", "mc", "bd", "bc", "fd", "fc"]) {
    $(`.t-${key}`, el).textContent = fmt(totals[key]);
  }

  // مراجعة التوازن: مجموع المدين النهائي = مجموع الدائن النهائي
  const diff = totals.fd - totals.fc;
  const check = $(".tb-check", el);
  check.textContent =
    diff === 0
      ? "✓ الميزان متوازن: مجموع المدين = مجموع الدائن"
      : `⚠ الميزان غير متوازن، الفرق بين المدين والدائن: ${fmt(Math.abs(diff))}`;
  check.className = `tb-check ${diff === 0 ? "ok" : "bad"}`;
  check.classList.toggle("hidden", rows.length === 0);

  drawRows(rows, buildRow);
}

/* ================== الأحداث ================== */
yearSelect.addEventListener("change", show);

// تصدير الميزان المعروض إلى Excel
$(".tb-export", el).addEventListener("click", () => {
  if (!lastView) return showToast("اختر السنة المالية أولاً", "warn");
  if (!lastView.rows.length)
    return showToast("لا توجد بيانات للتصدير", "delete");

  exportTrialBalance({
    fileName: `ميزان المراجعة السنوي (قبل الغلق) ${yearSelect.value}`,
    sheetName: "الميزان السنوي قبل الغلق",
    title: "ميزان المراجعة السنوي (قبل الغلق)",
    notes: [
      `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`,
      $(".count", el).textContent,
      $(".tb-check", el).textContent,
    ],
    groups: [
      "الأرصدة الافتتاحية",
      "مجموع الحركة السنوية",
      "أرصدة الحركة السنوية",
      "الأرصدة النهائية",
    ],
    keys: ["od", "oc", "md", "mc", "bd", "bc", "fd", "fc"],
    ...lastView,
  });
});

/* ================== واجهة الصفحة ================== */
function render() {
  $(".dept-badge", el).textContent = DEPARTMENTS[state.dept];
  fillYears(); // قد تكون أُضيفت مستندات بسنوات جديدة
  show(); // تحديث الميزان (بعد تعديل أو تغيير قسم)
}

function reset() {
  fillYears();
  yearSelect.value = state.year; // السنة المالية المختارة في الشريط العلوي
  show();
}

fillYears();
show();

export default { id: "page-tb-annual-before", el, render, reset };
