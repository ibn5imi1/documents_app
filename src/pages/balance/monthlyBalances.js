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

const MONTHS = [
  "كانون الثاني",
  "شباط",
  "آذار",
  "نيسان",
  "أيار",
  "حزيران",
  "تموز",
  "آب",
  "أيلول",
  "تشرين الأول",
  "تشرين الثاني",
  "كانون الأول",
];

/* ================== المبالغ ================== */
// المبالغ تُحسب بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
const toMilli = (n) => Math.round((Number(n) || 0) * 1000);
// الصفر يظهر 0 (وليس خانة فارغة)
const fmt = (m) =>
  (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });

// استخراج السنة والشهر من تاريخ المستند (yyyy-mm-dd أو yyyy/mm/dd)
function ymOf(date) {
  const m = String(date ?? "").match(/^(\d{4})\D(\d{1,2})/);
  return m ? { y: m[1], m: Number(m[2]) } : { y: "", m: 0 };
}

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-tb-monthly-balances";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">ميزان المراجعة الشهري (بالأرصدة) <span class="dept-badge"></span></h2>

  <div class="filter-box tb-filter">
    <label class="field"><span>السنة المالية <em class="req">*</em></span>
      <input class="tb-year" type="text" inputmode="numeric" maxlength="4"
        placeholder="مثال: 2026" autocomplete="off" style="max-width: 140px" /></label>
    <label class="field"><span>الشهر <em class="req">*</em></span>
      <select class="tb-month">
        <option value="">اختر الشهر</option>
        ${MONTHS.map((name, i) => `<option value="${i + 1}">${i + 1} - ${name}</option>`).join("")}
      </select></label>
    <div class="filter-actions">
      <button class="btn btn-light tb-export no-print" type="button">تصدير Excel</button>
    </div>
  </div>
  <p class="filter-hint">
    الأرصدة السابقة = جمع الأرصدة الافتتاحية مع مستندات الصرف وقيود اليومية من بداية السنة إلى نهاية
    الشهر السابق (كل جهة مع نظيرتها، عدا قيود الغلق). حركة الشهر = مجاميع مدين ودائن الشهر المختار.
    الرصيد لغاية نهاية الشهر: يُطرح الأصغر من الأكبر ويوضع في جهة الأكبر. والمستندات البطالة لا تدخل.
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
          <col span="6" style="width: 130px" />
        </colgroup>
        <thead>
          <tr>
            <th rowspan="2" class="c-seq">ت</th>
            <th rowspan="2" class="c-acc">الدليل المحاسبي</th>
            <th rowspan="2" class="c-name">اسم الحساب</th>
            <th colspan="2" class="tb-group g-open">الأرصدة السابقة</th>
            <th colspan="2" class="tb-group g-move tb-month-title">حركة الشهر</th>
            <th colspan="2" class="tb-group g-final tb-end-title">الرصيد لغاية نهاية الشهر</th>
          </tr>
          <tr>
            <th class="g-open">مدين</th>
            <th class="g-open">دائن</th>
            <th class="g-move">مدين</th>
            <th class="g-move">دائن</th>
            <th class="g-final">مدين</th>
            <th class="g-final">دائن</th>
          </tr>
        </thead>
        <tbody></tbody>
        <tfoot>
          <tr>
            <td colspan="3" class="t-label">المجموع</td>
            <td class="t-pd"></td>
            <td class="t-pc"></td>
            <td class="t-md"></td>
            <td class="t-mc"></td>
            <td class="t-fd"></td>
            <td class="t-fc"></td>
          </tr>
        </tfoot>
      </table>
      <p class="empty hidden">لا توجد حركات في هذا الشهر ولا أرصدة سابقة</p>
    </div>

    <p class="tb-check"></p>
  </div>
`;

const yearInput = $(".tb-year", el);
const monthSelect = $(".tb-month", el);
const tbody = $("tbody", el);

// لودر عند كثرة الحسابات
const loader = createLoader($(".table-wrap", el));
const drawRows = createRowRenderer({ tbody, loader });

let lastView = null; // { rows, totals } آخر ميزان معروض (للتصدير)

/* ================== حساب الميزان ================== */
function computeBalances(year, month) {
  const map = new Map(); // رقم الحساب -> أرصدته

  const rowOf = (line) => {
    let row = map.get(line.accountNumber);
    if (!row) {
      row = {
        number: line.accountNumber,
        fallback: line.accountName ?? "",
        od: 0,
        oc: 0,
        pd: 0,
        pc: 0,
        md: 0,
        mc: 0,
      };
      map.set(line.accountNumber, row);
    }
    return row;
  };

  // حركة مستند: قبل الشهر المختار = سابق، وفي الشهر المختار = حركة الشهر، وبعده لا يدخل
  const addMovement = (line, m) => {
    if (m > month) return;
    const row = rowOf(line);
    if (m < month) {
      row.pd += toMilli(line.debit);
      row.pc += toMilli(line.credit);
    } else {
      row.md += toMilli(line.debit);
      row.mc += toMilli(line.credit);
    }
  };

  // مستندات الصرف
  for (const doc of loadVisible(PAYMENT_STORE, state.dept)) {
    const { y, m } = ymOf(doc.date);
    if (doc.cancelled || y !== year) continue;
    for (const line of doc.lines ?? []) {
      if (line.accountNumber) addMovement(line, m);
    }
  }

  // قيود اليومية: الافتتاحي رصيد افتتاحي، وقيود الغلق خارج هذا الميزان
  for (const doc of loadVisible(JOURNAL_STORE, state.dept)) {
    const { y, m } = ymOf(doc.date);
    if (doc.cancelled || y !== year) continue;
    const isOpening = doc.type === OPENING_TYPE;
    if (!isOpening && CLOSING_TYPES.includes(doc.type)) continue;

    for (const line of doc.lines ?? []) {
      if (!line.accountNumber) continue;
      if (isOpening) {
        const row = rowOf(line);
        row.od += toMilli(line.debit);
        row.oc += toMilli(line.credit);
      } else {
        addMovement(line, m);
      }
    }
  }

  const names = new Map(
    loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
  );

  const rows = [...map.values()]
    .filter((r) => r.od || r.oc || r.pd || r.pc || r.md || r.mc)
    .map((r) => {
      // الأرصدة السابقة: تُجمع كل جهة مع نظيرتها
      // (مدين الافتتاحي + مدين الأشهر السابقة، ودائن الافتتاحي + دائن الأشهر السابقة)
      const prevD = r.od + r.pd;
      const prevC = r.oc + r.pc;

      // الرصيد لغاية نهاية الشهر: (السابق + حركة الشهر) ويُطرح الأصغر من الأكبر
      const endNet = prevD + r.md - (prevC + r.mc);
      const endD = endNet > 0 ? endNet : 0;
      const endC = endNet < 0 ? -endNet : 0;

      return {
        number: r.number,
        name: names.get(r.number) ?? (r.fallback || r.number),
        pd: prevD,
        pc: prevC,
        md: r.md,
        mc: r.mc,
        fd: endD,
        fc: endC,
      };
    })
    .sort((a, b) => compareNumbers(a.number, b.number))
    .map((row, index) => ({ ...row, seq: index + 1 }));

  const totals = rows.reduce(
    (sum, r) => ({
      pd: sum.pd + r.pd,
      pc: sum.pc + r.pc,
      md: sum.md + r.md,
      mc: sum.mc + r.mc,
      fd: sum.fd + r.fd,
      fc: sum.fc + r.fc,
    }),
    { pd: 0, pc: 0, md: 0, mc: 0, fd: 0, fc: 0 },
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
    cell(fmt(row.pd), "num g-open"),
    cell(fmt(row.pc), "num g-open"),
    cell(fmt(row.md), "num g-move"),
    cell(fmt(row.mc), "num g-move"),
    cell(fmt(row.fd), "num g-final"),
    cell(fmt(row.fc), "num g-final"),
  );
  return tr;
}

function show() {
  const year = yearInput.value.trim();
  const month = Number(monthSelect.value);
  const results = $(".tb-results", el);

  // السنة أو الشهر غير مكتملين
  if (!/^\d{4}$/.test(year) || !month) {
    lastView = null;
    results.classList.add("hidden");
    $(".start-hint", el).textContent = "";
    drawRows([], buildRow);
    return;
  }

  $(".start-hint", el).textContent = "";
  results.classList.remove("hidden");

  const { rows, totals } = computeBalances(year, month);

  // عمود «ت» يتسع بحسب عدد خانات آخر تسلسل (3 أرقام، 4 أرقام...)

  $("colgroup col", el).style.width =
    `${Math.max(50, String(rows.length).length * 12 + 32)}px`;
  lastView = { rows, totals };
  const monthName = MONTHS[month - 1];

  // عناوين توضيحية تتبع الشهر المختار
  $(".tb-month-title", el).textContent = `حركة شهر ${monthName}`;
  $(".tb-end-title", el).textContent = `الرصيد لغاية نهاية ${monthName}`;

  const prevRange =
    month === 1
      ? "الأرصدة الافتتاحية فقط"
      : `الافتتاحي + من ${MONTHS[0]} إلى ${MONTHS[month - 2]}`;
  $(".count", el).textContent =
    `سنة ${year} — شهر ${monthName} — الأرصدة السابقة: ${prevRange} — عدد الحسابات: ${rows.length}`;
  $(".empty", el).classList.toggle("hidden", rows.length > 0);

  // المجاميع في آخر الجدول
  for (const key of ["pd", "pc", "md", "mc", "fd", "fc"]) {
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
// السنة أرقام فقط
yearInput.addEventListener("input", () => {
  yearInput.value = yearInput.value.replace(/\D/g, "");
  show();
  // السنة اكتملت (4 أرقام) والشهر لم يُختر
  if (/^\d{4}$/.test(yearInput.value) && !monthSelect.value)
    showToast("اختر الشهر ليظهر الميزان", "warn");
});
monthSelect.addEventListener("change", () => {
  show();
  if (monthSelect.value && !/^\d{4}$/.test(yearInput.value.trim()))
    showToast("اكتب السنة المالية (4 أرقام) ليظهر الميزان", "warn");
});

// تصدير الميزان المعروض إلى Excel
$(".tb-export", el).addEventListener("click", () => {
  if (!lastView)
    return showToast("اكتب السنة المالية واختر الشهر أولاً", "warn");
  if (!lastView.rows.length)
    return showToast("لا توجد بيانات للتصدير", "delete");

  const year = yearInput.value.trim();
  const month = monthSelect.value;
  exportTrialBalance({
    fileName: `ميزان المراجعة الشهري (بالأرصدة) ${year}-${month}`,
    sheetName: "الميزان الشهري (بالأرصدة)",
    title: "ميزان المراجعة الشهري (بالأرصدة)",
    notes: [
      `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`,
      $(".count", el).textContent,
      $(".tb-check", el).textContent,
    ],
    groups: [
      "الأرصدة السابقة",
      $(".tb-month-title", el).textContent,
      $(".tb-end-title", el).textContent,
    ],
    keys: ["pd", "pc", "md", "mc", "fd", "fc"],
    ...lastView,
  });
});

/* ================== واجهة الصفحة ================== */
function render() {
  $(".dept-badge", el).textContent = DEPARTMENTS[state.dept];
  show(); // تحديث الميزان (بعد تعديل أو تغيير قسم)
}

function reset() {
  yearInput.value = state.year; // السنة المالية المختارة في الشريط العلوي
  monthSelect.value = "";
  show();
}

show();

export default { id: "page-tb-monthly-balances", el, render, reset };
