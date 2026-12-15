// analyticalStatements — الكشوفات التحليلية
// نفس تصميم سجل الأستاذ العام، لكن الأرصدة «قبل الغلق»: قيود الغلق (الختامي، غلق المصروفات،
// غلق الإيرادات، غلق النشاط التجاري) لا تدخل. والجدول: المدين | الدائن | التفاصيل
//  - حساب له حسابات تابعة: صف لكل حساب تابع برصيده قبل الغلق في جهته (التفاصيل = رقمه واسمه)
//  - حساب بلا تابعين: حركاته في الفترة (عدا قيود الغلق)، والتفاصيل = المستند وبيانه
//  - كشف جميع الحسابات: جدول لكل حساب رئيسي (أول رقمين من الدليل) فيه حساباته برصيدها قبل الغلق
import { state, DEPARTMENTS, CLOSING_TYPES } from "../../core/state.js";
import { loadRows, loadVisible } from "../../core/storage.js";
import { $, compareNumbers } from "../../core/utils.js";
import { showToast } from "../../core/toast.js";
import { formatDate } from "../../core/dates.js";
import { createDateField } from "../../core/datePicker.js";
import { createAccountPicker } from "../../core/accountPicker.js";
import { createLoader, nextFrame } from "../../core/loader.js";
import { exportToExcel } from "../../core/excelExport.js";
import { openPrintDesignerWith } from "../../core/printDesigner.js";
import { fixedSignersForPrint } from "../../core/fixedSigners.js";
import { STORE_KEY as PAYMENT_STORE } from "../documents/payment.js";
import {
  STORE_KEY as JOURNAL_STORE,
  OPENING_TYPE,
} from "../documents/journal.js";

const ACCOUNTS_STORE = "accounts"; // الدليل المحاسبي (مشترك لكل الأقسام)
const ROW_CHUNK = 300; // عدد الصفوف في كل دفعة رسم
const ROOT_DIGITS = 2; // الحساب الرئيسي في كشف جميع الحسابات = أول رقمين
const PAGE_TITLE = "الكشوفات التحليلية";

/* ================== المبالغ ================== */
// المبالغ تُحسب بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
const toMilli = (n) => Math.round((Number(n) || 0) * 1000);
const fmtMilli = (m) =>
  (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });

// رصيد موقّع (المدين موجب والدائن سالب) يُعرض بالقيمة وجهته
function balanceText(signed) {
  if (signed === 0) return "0";
  return `${fmtMilli(Math.abs(signed))} ${signed > 0 ? "مدين" : "دائن"}`;
}

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// القيد الافتتاحي: مستند القيد رقم 1 من نوع «قيد افتتاحي»
const isOpeningEntry = (doc) =>
  parseInt(doc.number, 10) === 1 && doc.type === OPENING_TYPE;

const isUnder = (number, root) => String(number).startsWith(String(root));
const linesOf = (doc, onlyAccount) =>
  (doc.lines ?? []).filter(
    (line) =>
      line.accountNumber &&
      (!onlyAccount || isUnder(line.accountNumber, onlyAccount)) &&
      (toMilli(line.debit) || toMilli(line.credit)),
  );

// تفاصيل الحركة: نوع المستند ورقمه وتاريخه ثم بيانه
const movementDetails = (doc, type) => {
  const ref = `${type} رقم ${doc.number ?? ""} في ${doc.date ? formatDate(doc.date) : ""}`;
  return doc.statement ? `${ref}\n${doc.statement}` : ref;
};

const toRow = (doc, line, type) => ({
  id: doc.id,
  date: doc.date,
  details: movementDetails(doc, type),
  debit: toMilli(line.debit),
  credit: toMilli(line.credit),
});

/* ================== جمع الحركة (قبل الغلق) ================== */
// map: رقم الحساب -> { opening, rows, fallbackName }
function entryOf(map, line) {
  let entry = map.get(line.accountNumber);
  if (!entry) {
    entry = { opening: 0, rows: [], fallbackName: "" };
    map.set(line.accountNumber, entry);
  }
  entry.fallbackName ||= line.accountName ?? "";
  return entry;
}

function collect(from, to, onlyAccount) {
  const map = new Map();

  // مستندات الصرف: كلها حركات عادية
  for (const doc of loadVisible(PAYMENT_STORE, state.dept)) {
    if (doc.cancelled || doc.date < from || doc.date > to) continue;
    for (const line of linesOf(doc, onlyAccount)) {
      entryOf(map, line).rows.push(toRow(doc, line, "مستند صرف"));
    }
  }

  // مستندات القيد: الافتتاحي رصيد افتتاحي، وقيود الغلق لا تدخل (الكشف قبل الغلق)
  for (const doc of loadVisible(JOURNAL_STORE, state.dept)) {
    if (doc.cancelled) continue;
    if (CLOSING_TYPES.includes(doc.type)) continue;
    const opening = isOpeningEntry(doc);
    if (!opening && (doc.date < from || doc.date > to)) continue;

    for (const line of linesOf(doc, onlyAccount)) {
      const entry = entryOf(map, line);
      if (opening) entry.opening += toMilli(line.debit) - toMilli(line.credit);
      else entry.rows.push(toRow(doc, line, doc.type ?? "مستند قيد"));
    }
  }
  return map;
}

// رصيد الحساب قبل الغلق = الافتتاحي + (مدين الحركة - دائنها)
const balanceOf = (entry) =>
  entry.opening +
  entry.rows.reduce((sum, row) => sum + row.debit - row.credit, 0);

/* ================== تجهيز الجداول ================== */
const sumOf = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);

// جدول حساب بلا تابعين: حركاته قبل الغلق
function movementsBlock(account, entry) {
  const rows = [...entry.rows].sort(
    (a, b) => compareText(a.date, b.date) || a.id - b.id,
  );
  const totalDebit = sumOf(rows, "debit");
  const totalCredit = sumOf(rows, "credit");
  return {
    kind: "movements",
    number: account.number,
    name: account.name,
    opening: entry.opening,
    rows,
    totalDebit,
    totalCredit,
    final: entry.opening + totalDebit - totalCredit,
  };
}

// جدول تحليلي: صف لكل حساب برصيده قبل الغلق في جهته
function analysisBlock(root, accounts) {
  const rows = accounts
    .map(({ number, name, entry }) => {
      const balance = balanceOf(entry);
      return {
        id: number,
        debit: balance > 0 ? balance : 0,
        credit: balance < 0 ? -balance : 0,
        details: `${number} - ${name}`,
      };
    })
    .filter((row) => row.debit || row.credit);
  const totalDebit = sumOf(rows, "debit");
  const totalCredit = sumOf(rows, "credit");
  return {
    kind: "analysis",
    number: root.number,
    name: root.name,
    opening: accounts.reduce((sum, a) => sum + a.entry.opening, 0),
    rows,
    totalDebit,
    totalCredit,
    final: totalDebit - totalCredit,
  };
}

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-analytical-statements";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">${PAGE_TITLE} / <span class="dept-name"></span></h2>

  <div class="filter-box ledger-filter">
    <div class="field account-field">
      <span>الحساب (بالاسم أو الرقم) <em class="req">*</em></span>
      <div class="host-account"></div>
    </div>
    <div class="field"><span>من تاريخ <em class="req">*</em></span>
      <div class="host-from"></div></div>
    <div class="field"><span>إلى تاريخ <em class="req">*</em></span>
      <div class="host-to"></div></div>

    <div class="ledger-options">
      <label class="check-all">
        <input class="l-all" type="checkbox" />
        كشف جميع الحسابات (التي فيها مدين أو دائن)
      </label>
      <div class="filter-actions">
        <button class="btn btn-primary l-search" type="button">بحث</button>
        <button class="btn btn-light l-clear" type="button">مسح</button>
        <button class="btn btn-light l-export no-print" type="button">تصدير Excel</button>
        <button class="btn btn-light l-print no-print" type="button">طباعة</button>
      </div>
    </div>
  </div>
  <p class="filter-hint">
    الأرصدة قبل الغلق: قيود الغلق (القيد الختامي وقيود غلق المصروفات والإيرادات والنشاط التجاري) والمستندات الملغاة لا تدخل.
    الحساب الذي له حسابات تابعة يظهر رصيد كل حساب تابع في جهته، والحساب الفرعي تظهر حركاته.
  </p>
  <p class="form-error error"></p>
  <p class="start-hint"></p>

  <div class="ledger-results hidden">
    <p class="all-title hidden"></p>
    <div class="ledger-blocks"></div>
  </div>
`;

// قالب جدول واحد (البيانات تُملأ بعد ذلك بـ textContent)
const BLOCK_HTML = `
  <div class="ledger-info">
    <div><span>اسم الحساب</span><strong class="i-name"></strong></div>
    <div><span>الدليل المحاسبي</span><strong class="i-number"></strong></div>
    <div><span>الرصيد الافتتاحي</span><strong class="i-opening"></strong></div>
    <div><span>الفترة</span><strong class="i-period"></strong></div>
  </div>

  <p class="count"></p>

  <div class="table-wrap">
    <table class="ledger-table analytical-table">
      <thead>
        <tr>
          <th class="c-debit">المدين</th>
          <th class="c-credit">الدائن</th>
          <th class="c-details">التفاصيل</th>
        </tr>
      </thead>
      <tbody></tbody>
      <tfoot></tfoot>
    </table>
    <p class="empty hidden">لا توجد أرصدة أو حركات على هذا الحساب في الفترة المحددة</p>
  </div>
`;

const picker = createAccountPicker();
const fromField = createDateField();
const toField = createDateField();
$(".host-account", el).appendChild(picker.el);
$(".host-from", el).appendChild(fromField.el);
$(".host-to", el).appendChild(toField.el);

const resultsBox = $(".ledger-results", el);
const blocksBox = $(".ledger-blocks", el);
const loader = createLoader(resultsBox);

let searched = false;
let renderId = 0; // لإيقاف رسم قديم إذا بدأ بحث جديد
let lastView = null; // { blocks, from, to, allMode } آخر كشف معروض (للتصدير والطباعة)

/* ================== أدوات ================== */
function showError(text) {
  $(".form-error", el).textContent = "";
  if (text) showToast(text, "warn");
}

function cell(text, className, colspan = 1) {
  const td = document.createElement("td");
  td.textContent = text ?? "";
  if (className) td.className = className;
  if (colspan > 1) td.colSpan = colspan;
  return td;
}

function buildRow(row) {
  const tr = document.createElement("tr");
  tr.append(
    cell(row.debit ? fmtMilli(row.debit) : "", "c-debit"),
    cell(row.credit ? fmtMilli(row.credit) : "", "c-credit"),
    cell(row.details, "c-details"),
  );
  return tr;
}

const countText = (block) =>
  block.kind === "analysis"
    ? `عدد الحسابات: ${block.rows.length}`
    : `عدد الحركات: ${block.rows.length}`;

const nameText = (block) => block.name;

/* ================== كشف جميع الحسابات: تعطيل خانة الحساب ================== */
function setAllMode(on) {
  picker.el.classList.toggle("disabled", on);
  $(".ap-input", picker.el).disabled = on;
  $(".account-field", el).classList.toggle("ignored", on);
}

/* ================== أسفل الجدول: المجموع والأرصدة ================== */
// صفوف الأسفل لكل جدول: [{ cls, label, signed | debit/credit }]
function footItems(block) {
  const items = [
    {
      cls: "row-total",
      label: "المجموع (مدين / دائن)",
      debit: block.totalDebit,
      credit: block.totalCredit,
    },
  ];
  if (block.kind === "movements") {
    items.push({
      cls: "row-balance row-opening",
      label: "الرصيد الافتتاحي",
      signed: block.opening,
    });
  }
  items.push({
    cls: "row-balance row-final",
    label: "الرصيد قبل الغلق",
    signed: block.final,
  });
  return items;
}

// قيمتا المدين والدائن لصف من صفوف الأسفل (الرصيد تحت جهته، والصفر تحت المدين)
function footValues(item) {
  if (item.signed === undefined) return [item.debit, item.credit, true, true];
  return [
    Math.max(item.signed, 0),
    Math.max(-item.signed, 0),
    item.signed >= 0,
    item.signed < 0,
  ];
}

function buildFooter(tfoot, block) {
  tfoot.replaceChildren();
  for (const item of footItems(block)) {
    const [d, c, showD, showC] = footValues(item);
    const isBalance = item.signed !== undefined;
    const tr = document.createElement("tr");
    tr.className = item.cls;
    tr.append(
      cell(
        showD ? fmtMilli(d) : "",
        `c-debit${isBalance ? " balance-value" : ""}`,
      ),
      cell(
        showC ? fmtMilli(c) : "",
        `c-credit${isBalance ? " balance-value" : ""}`,
      ),
      cell(item.label, `t-label${isBalance ? " balance-label" : ""}`),
    );
    tfoot.append(tr);
  }
}

/* ================== الرسم ================== */
async function appendBlock(block, from, to, id, heavy) {
  const section = document.createElement("section");
  section.className = "ledger-block";
  section.innerHTML = BLOCK_HTML;
  blocksBox.append(section);

  $(".i-name", section).textContent = nameText(block);
  $(".i-number", section).textContent = block.number;
  $(".i-opening", section).textContent = balanceText(block.opening);
  $(".i-period", section).textContent =
    `من ${formatDate(from)} إلى ${formatDate(to)}`;
  $(".count", section).textContent = countText(block);
  $(".empty", section).classList.toggle("hidden", block.rows.length > 0);

  buildFooter($("tfoot", section), block);

  const tbody = $("tbody", section);
  for (let start = 0; start < block.rows.length; start += ROW_CHUNK) {
    if (id !== renderId) return false;
    const fragment = document.createDocumentFragment();
    for (const row of block.rows.slice(start, start + ROW_CHUNK))
      fragment.append(buildRow(row));
    tbody.append(fragment);
    if (heavy && block.rows.length > ROW_CHUNK) await nextFrame();
  }
  return true;
}

async function renderBlocks(blocks, from, to) {
  const id = ++renderId;
  blocksBox.replaceChildren();

  const totalRows = blocks.reduce((sum, block) => sum + block.rows.length, 0);
  const heavy = totalRows > 200 || blocks.length > 30;

  if (heavy) {
    loader.show(`جاري تحميل ${blocks.length} جدول (${totalRows} صف)...`);
    await nextFrame();
  } else {
    loader.hide();
  }

  for (const [index, block] of blocks.entries()) {
    if (id !== renderId) return;
    const ok = await appendBlock(block, from, to, id, heavy);
    if (!ok) return;
    if (heavy && (index % 5 === 4 || block.rows.length > ROW_CHUNK)) {
      loader.show(`جاري التحميل... ${index + 1} من ${blocks.length} جدول`);
      await nextFrame();
    }
  }

  if (id === renderId) loader.hide();
}

/* ================== البحث ================== */
function search() {
  showError("");

  const allMode = $(".l-all", el).checked;
  const account = allMode ? null : picker.getValue();
  const from = fromField.getValue();
  const to = toField.getValue();

  if (!allMode && !account) {
    return showError("اختر الحساب من القائمة، أو فعّل «كشف جميع الحسابات»");
  }
  if (!from) return showError("اختر تاريخ البداية (من تاريخ)");
  if (!to) return showError("اختر تاريخ النهاية (إلى تاريخ)");
  if (from > to)
    return showError("تاريخ البداية يجب أن يكون قبل تاريخ النهاية");

  const map = collect(from, to, account?.number ?? null);
  const names = new Map(
    loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
  );
  const nameOf = (number, entry) =>
    names.get(number) ?? (entry?.fallbackName || number);

  // الحسابات التي عليها حركة أو رصيد افتتاحي، مرتبة بحسب رقم الدليل
  const active = [...map.entries()]
    .filter(([, entry]) => entry.rows.length > 0 || entry.opening !== 0)
    .map(([number, entry]) => ({ number, name: nameOf(number, entry), entry }))
    .sort((a, b) => compareNumbers(a.number, b.number));

  let blocks;
  if (allMode) {
    // جدول لكل حساب رئيسي (أول رقمين)، فيه حساباته التي لها رصيد قبل الغلق
    const groups = new Map();
    for (const acc of active) {
      const root = String(acc.number).slice(0, ROOT_DIGITS);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(acc);
    }
    blocks = [...groups.entries()]
      .map(([root, accounts]) =>
        analysisBlock({ number: root, name: nameOf(root) }, accounts),
      )
      .filter((block) => block.rows.length > 0)
      .sort((a, b) => compareNumbers(a.number, b.number));
  } else {
    const children = active.filter((acc) => acc.number !== account.number);
    if (children.length) {
      // حساب له تابعين: رصيد كل حساب (والحساب نفسه إن كانت عليه حركة) قبل الغلق
      blocks = [analysisBlock(account, active)];
    } else {
      const entry = map.get(account.number) ?? { opening: 0, rows: [] };
      blocks = [movementsBlock(account, entry)];
    }
  }

  // ===== العرض =====
  searched = true;
  resultsBox.classList.remove("hidden");
  $(".start-hint", el).textContent = "";

  const title = $(".all-title", el);
  title.classList.toggle("hidden", !allMode);
  if (allMode) {
    title.textContent = blocks.length
      ? `كشف جميع الحسابات — عدد الحسابات الرئيسية: ${blocks.length}`
      : "لا توجد حسابات عليها أرصدة في الفترة المحددة";
  }

  lastView = { blocks, from, to, allMode };
  renderBlocks(blocks, from, to);
}

/* ================== التصدير إلى Excel ================== */
const FOOT_FILLS = {
  "row-total": undefined,
  "row-balance row-opening": "FFFFF3D1",
  "row-balance row-final": "FFE0F4E4",
};

function exportStatements() {
  if (!searched || !lastView?.blocks.length) {
    return showError("اعرض الكشف أولاً (لا توجد بيانات للتصدير)");
  }

  const { blocks, from, to, allMode } = lastView;
  const num = (m) => m / 1000;
  const period = `من ${formatDate(from)} إلى ${formatDate(to)}`;

  const tables = blocks.map((block) => {
    const foot = footItems(block).map((item) => {
      const [d, c, showD, showC] = footValues(item);
      const fill = FOOT_FILLS[item.cls];
      return [
        { v: showD ? num(d) : "", fill },
        { v: showC ? num(c) : "", fill },
        { v: item.label, fill, align: "right" },
      ];
    });
    return {
      notes: [
        `اسم الحساب: ${nameText(block)}   |   الدليل المحاسبي: ${block.number}`,
        `الرصيد الافتتاحي: ${balanceText(block.opening)}   |   الفترة: ${period}`,
        countText(block),
      ],
      head: ["المدين قبل الغلق", "الدائن قبل الغلق", "التفاصيل"],
      body: block.rows.map((r) => [
        r.debit ? num(r.debit) : "",
        r.credit ? num(r.credit) : "",
        r.details,
      ]),
      foot,
    };
  });

  exportToExcel({
    fileName: allMode
      ? `${PAGE_TITLE} (جميع الحسابات)`
      : `${PAGE_TITLE} - ${blocks[0].name}`,
    sheetName: PAGE_TITLE,
    title: `${PAGE_TITLE} / ${DEPARTMENTS[state.dept]}`,
    notes: allMode
      ? [`كشف جميع الحسابات — عدد الحسابات الرئيسية: ${blocks.length}`]
      : [],
    widths: [18, 18, 70],
    tables,
  });
}

/* ================== الطباعة ================== */
// كل جدول مستقل في مصمم الطباعة: بيانات الحساب فوق عناوين الأعمدة، ثم الصفوف، ثم المجموع والأرصدة
function printStatements() {
  if (!searched || !lastView?.blocks.length) {
    return showError("اعرض الكشف أولاً (لا توجد بيانات للطباعة)");
  }
  const sections = [...blocksBox.querySelectorAll(".ledger-block")];
  if (sections.length < lastView.blocks.length) {
    return showError("انتظر حتى يكتمل تحميل الكشف ثم اطبع");
  }

  const { blocks, from, to, allMode } = lastView;
  const tables = blocks.map((block, index) => {
    const table = $(".ledger-table", sections[index]).cloneNode(true);
    table.dataset.print = "ledger";
    const infoLines = [
      `اسم الحساب: ${nameText(block)}`,
      `الدليل المحاسبي: ${block.number} — الرصيد الافتتاحي: ${balanceText(block.opening)}`,
      countText(block),
    ];
    const infoRows = infoLines.map((text) => {
      const tr = document.createElement("tr");
      tr.dataset.pdCaption = "";
      const th = document.createElement("th");
      th.colSpan = 3;
      th.textContent = text;
      tr.append(th);
      return tr;
    });
    const head = table.tHead ?? table.createTHead();
    head.prepend(...infoRows);
    return table;
  });

  openPrintDesignerWith({
    title: `${PAGE_TITLE} / ${DEPARTMENTS[state.dept]}`,
    notes: [
      `الفترة: من ${formatDate(from)} إلى ${formatDate(to)} (قبل الغلق)`,
      ...(allMode
        ? [`كشف جميع الحسابات — عدد الحسابات الرئيسية: ${blocks.length}`]
        : []),
    ],
    tables,
    signers: fixedSignersForPrint(),
  });
}

function clearAll() {
  picker.clear();
  fromField.setValue("");
  toField.setValue("");
  $(".l-all", el).checked = false;
  setAllMode(false);
  showError("");
  searched = false;
  lastView = null;
  renderId++;
  loader.hide();
  blocksBox.replaceChildren();
  resultsBox.classList.add("hidden");
  $(".start-hint", el).textContent =
    "اختر الحساب (أو كشف جميع الحسابات) والفترة ثم اضغط «بحث»";
}

/* ================== الأحداث ================== */
$(".l-search", el).addEventListener("click", search);
$(".l-clear", el).addEventListener("click", clearAll);
$(".l-export", el).addEventListener("click", exportStatements);
$(".l-print", el).addEventListener("click", printStatements);
$(".l-all", el).addEventListener("change", (e) => setAllMode(e.target.checked));

/* ================== واجهة الصفحة ================== */
function render() {
  $(".dept-name", el).textContent = DEPARTMENTS[state.dept];
  if (searched) search();
}

clearAll();

export default {
  id: "page-analytical-statements",
  el,
  render,
  reset: clearAll,
};
