// generalLedger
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

// رصيد بالقيمة فقط، بدون ذكر الجهة (مدين/دائن)
const amountOnly = (signed) => fmtMilli(Math.abs(signed));

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// القيد الافتتاحي: مستند القيد رقم 1 من نوع «قيد افتتاحي»
const isOpeningEntry = (doc) =>
  parseInt(doc.number, 10) === 1 && doc.type === OPENING_TYPE;

// سطور المستند التي فيها مبلغ (وإذا حُدد حساب: التي ترجع له أو لأحد أبنائه فقط).
// الأبناء = كل حساب يبدأ رقمه برقم الحساب المحدد (134 يشمل 13422 و13455)
const isUnder = (number, root) => String(number).startsWith(String(root));
const linesOf = (doc, onlyAccount) =>
  (doc.lines ?? []).filter(
    (line) =>
      line.accountNumber &&
      (!onlyAccount || isUnder(line.accountNumber, onlyAccount)) &&
      (toMilli(line.debit) || toMilli(line.credit)),
  );

const toRow = (doc, line, type) => ({
  id: doc.id,
  date: doc.date,
  number: doc.number,
  type,
  details: doc.statement ?? "",
  debit: toMilli(line.debit),
  credit: toMilli(line.credit),
});

/* ================== مصادر الحركة ================== */
// كل مصدر يملأ map: رقم الحساب -> { opening, rows, fallbackName }
function entryOf(map, line) {
  let entry = map.get(line.accountNumber);
  if (!entry) {
    entry = { opening: 0, rows: [], fallbackName: "" };
    map.set(line.accountNumber, entry);
  }
  entry.fallbackName ||= line.accountName ?? "";
  return entry;
}

// مستندات الصرف: كلها حركات عادية
function paymentSource(map, from, to, onlyAccount) {
  for (const doc of loadVisible(PAYMENT_STORE, state.dept)) {
    if (doc.cancelled || doc.date < from || doc.date > to) continue;
    for (const line of linesOf(doc, onlyAccount)) {
      entryOf(map, line).rows.push(toRow(doc, line, "مستند صرف"));
    }
  }
}

// مستندات القيد: القيد الافتتاحي يدخل في الرصيد الافتتاحي (ولا يُعد حركة حتى لا يُحسب مرتين)،
// وبقية القيود (يومية، ختامي، غلق...) حركات عادية
function journalSource(map, from, to, onlyAccount) {
  for (const doc of loadVisible(JOURNAL_STORE, state.dept)) {
    if (doc.cancelled) continue;
    const opening = isOpeningEntry(doc);
    if (!opening && (doc.date < from || doc.date > to)) continue;

    for (const line of linesOf(doc, onlyAccount)) {
      const entry = entryOf(map, line);
      if (opening) entry.opening += toMilli(line.debit) - toMilli(line.credit);
      else entry.rows.push(toRow(doc, line, doc.type ?? "مستند قيد"));
    }
  }
}

const SOURCES = [paymentSource, journalSource];

// تجهيز بيانات حساب واحد: الصفوف مرتبة + المجاميع + الأرصدة
function makeBlock(account, entry) {
  const rows = [...entry.rows].sort(
    (a, b) => compareText(a.date, b.date) || a.id - b.id,
  );
  const totalDebit = rows.reduce((sum, row) => sum + row.debit, 0);
  const totalCredit = rows.reduce((sum, row) => sum + row.credit, 0);

  // رصيد الحركة: الأكبر ناقص الأصغر (مدين - دائن، وإذا كان الدائن أكبر نعكس)
  const movement = totalDebit - totalCredit;
  const final = entry.opening + movement;
  return {
    number: account.number,
    name: account.name,
    opening: entry.opening,
    rows,
    totalDebit,
    totalCredit,
    movement,
    // الرصيد النهائي = الرصيد الافتتاحي + رصيد الحركة بحسب الجهة
    final,
    // حساب مغلق: عليه قيد غلق (ختامي / غلق المصروفات / الإيرادات...) ورصيده النهائي صفر
    closed: final === 0 && rows.some((row) => CLOSING_TYPES.includes(row.type)),
  };
}

// حساب أب له أبناء: يُعرض حساب واحد فقط، وأرصدته = مجموع أرصدة كل الحسابات التابعة
// (الرصيد المدين يُجمع في المدين، والدائن في الدائن)
function mergeBlocks(blocks, root) {
  // صف لكل حساب (تابع أو الأب نفسه): رصيده النهائي في جهته، والرقم والاسم في التفاصيل
  const rows = [];
  let opening = 0;
  let movement = 0;
  for (const block of blocks) {
    opening += block.opening;
    movement += block.movement;

    // حساب رصيده صفر (مغلق، أو تساوى مدينه ودائنه): يظهر بمدينه ودائنه كاملين
    // (مع الرصيد الافتتاحي في جهته) فيكون رصيده 0، بدل أن يختفي من الكشف
    if (!block.final) {
      if (!block.rows.length && !block.opening) continue;
      rows.push({
        id: rows.length,
        debit: block.totalDebit + Math.max(block.opening, 0),
        credit: block.totalCredit + Math.max(-block.opening, 0),
        number: "",
        date: "",
        type: block.closed ? "مغلق" : "رصيده 0",
        details: `${block.number} - ${block.name}`,
      });
      continue;
    }
    rows.push({
      id: rows.length,
      debit: block.final > 0 ? block.final : 0,
      credit: block.final < 0 ? -block.final : 0,
      number: "",
      date: "",
      type: "",
      details: `${block.number} - ${block.name}`,
    });
  }
  const totalDebit = rows.reduce((sum, row) => sum + row.debit, 0);
  const totalCredit = rows.reduce((sum, row) => sum + row.credit, 0);
  return {
    number: root.number,
    name: root.name,
    opening,
    rows,
    totalDebit,
    totalCredit,
    movement,
    final: totalDebit - totalCredit,
    childCount: blocks.length,
  };
}

/* ================== بناء الصفحة ================== */
const el = document.createElement("section");
el.id = "page-general-ledger";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">سجل الأستاذ العام / <span class="dept-name"></span></h2>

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
  <p class="form-error error"></p>
  <p class="start-hint"></p>

  <div class="ledger-results hidden">
    <p class="all-title hidden"></p>
    <div class="ledger-blocks"></div>
  </div>
`;

// قالب جدول حساب واحد (البيانات تُملأ بعد ذلك بـ textContent)
const BLOCK_HTML = `
  <div class="ledger-info">
    <div><span>اسم الحساب</span><strong class="i-name"></strong></div>
    <div><span>الدليل المحاسبي</span><strong class="i-number"></strong></div>
    <div><span>الرصيد الافتتاحي</span><strong class="i-opening"></strong></div>
    <div><span>الفترة</span><strong class="i-period"></strong></div>
  </div>

  <p class="count"></p>

  <div class="table-wrap">
    <table class="ledger-table">
      <thead>
        <tr>
          <th class="c-debit">المدين</th>
          <th class="c-credit">الدائن</th>
          <th class="c-docno">رقم المستند</th>
          <th class="c-date">التاريخ</th>
          <th class="c-type">النوع</th>
          <th class="c-details">التفاصيل</th>
        </tr>
      </thead>
      <tbody></tbody>
      <tfoot></tfoot>
    </table>
    <p class="empty hidden">لا توجد حركات على هذا الحساب في الفترة المحددة</p>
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

// لودر عند كثرة الحسابات أو الحركات
const loader = createLoader(resultsBox);

let searched = false;
let errorTimer = null;
let renderId = 0; // لإيقاف رسم قديم إذا بدأ بحث جديد
let lastView = null; // { blocks, from, to, allMode } آخر كشف معروض (للتصدير)

/* ================== أدوات ================== */
function showError(text) {
  // رسالة منبثقة صغيرة من الأسفل بدل النص الأحمر
  $(".form-error", el).textContent = "";
  if (text) showToast(text, "warn");
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text ?? "";
  if (className) td.className = className;
  return td;
}

function buildRow(row) {
  const tr = document.createElement("tr");
  tr.append(
    cell(row.debit ? fmtMilli(row.debit) : "", "c-debit"),
    cell(row.credit ? fmtMilli(row.credit) : "", "c-credit"),
    cell(row.number, "c-docno"),
    cell(row.date ? formatDate(row.date) : "", "c-date"),
    cell(row.type, "c-type"),
    cell(row.details, "c-details"),
  );
  return tr;
}

/* ================== كشف جميع الحسابات: تعطيل خانة الحساب ================== */
function setAllMode(on) {
  picker.el.classList.toggle("disabled", on);
  $(".ap-input", picker.el).disabled = on;
  $(".account-field", el).classList.toggle("ignored", on);
}

/* ================== أسفل الجدول: المجموع والأرصدة ================== */
// الأرصدة الثلاثة تحت الجهة الأكبر (المدين أو الدائن)، وعنوان كل رصيد ملاصق لرقمه
function buildFooter(tfoot, block, from, to) {
  tfoot.replaceChildren();

  const makeCell = (text, className, colspan = 1) => {
    const td = document.createElement("td");
    td.textContent = text ?? "";
    if (className) td.className = className;
    if (colspan > 1) td.colSpan = colspan;
    return td;
  };

  // صف المجموع: مدين | دائن | العنوان
  const total = document.createElement("tr");
  total.className = "row-total";
  total.append(
    makeCell(fmtMilli(block.totalDebit), "c-debit"),
    makeCell(fmtMilli(block.totalCredit), "c-credit"),
    makeCell("المجموع (مدين / دائن)", "t-label", 4),
  );
  tfoot.append(total);

  // كل رصيد يوضع تحت جهته: المدين تحت عمود المدين، والدائن تحت عمود الدائن
  // (الصفر تحت المدين)، والعنوان يبدأ تحت عمود رقم المستند
  const balances = [
    {
      cls: "row-movement",
      label: `رصيد الحركة السنوية من ${formatDate(from)} لغاية ${formatDate(to)}`,
      signed: block.movement,
      key: "movement",
    },
    {
      cls: "row-opening",
      label: "الرصيد الافتتاحي",
      signed: block.opening,
      key: "opening",
    },
    {
      cls: "row-final",
      label: "الرصيد النهائي",
      signed: block.final,
      key: "final",
    },
  ];

  for (const item of balances) {
    const tr = document.createElement("tr");
    tr.className = `row-balance ${item.cls}`;
    const sp = block.split?.[item.key];
    const dVal = sp ? sp.d : Math.max(item.signed, 0);
    const cVal = sp ? sp.c : Math.max(-item.signed, 0);
    // بدون تجميع: الصفر تحت المدين. مع التجميع: كل جهة بقيمتها
    const showD = sp ? dVal || !cVal : item.signed >= 0;
    const showC = sp ? cVal || !dVal : item.signed < 0;

    tr.append(
      makeCell(showD ? fmtMilli(dVal) : "", "c-debit balance-value"),
      makeCell(showC ? fmtMilli(cVal) : "", "c-credit balance-value"),
      makeCell(item.label, "t-label balance-label", 4),
    );
    tfoot.append(tr);
  }
}

/* ================== الرسم ================== */
// يبني جدول حساب واحد ويضيفه للصفحة (الصفوف على دفعات إذا كثرت)
async function appendBlock(block, from, to, id, heavy) {
  const section = document.createElement("section");
  section.className = "ledger-block";
  section.innerHTML = BLOCK_HTML;
  blocksBox.append(section);

  $(".i-name", section).textContent = block.closed
    ? `${block.name} (مغلق)`
    : block.name;
  $(".i-number", section).textContent = block.number;
  $(".i-opening", section).textContent = balanceText(block.opening);
  $(".i-period", section).textContent =
    `من ${formatDate(from)} إلى ${formatDate(to)}`;
  $(".count", section).textContent = block.childCount
    ? `الأرصدة النهائية لـ ${block.rows.length} حساب (الحساب وما يتبعه)`
    : `عدد الحركات: ${block.rows.length}`;
  $(".empty", section).classList.toggle("hidden", block.rows.length > 0);

  // المجموع والأرصدة أسفل الجدول
  buildFooter($("tfoot", section), block, from, to);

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
    loader.show(`جاري تحميل ${blocks.length} حساب (${totalRows} حركة)...`);
    await nextFrame();
  } else {
    loader.hide();
  }

  for (const [index, block] of blocks.entries()) {
    if (id !== renderId) return;
    const ok = await appendBlock(block, from, to, id, heavy);
    if (!ok) return;

    // نترك للمتصفح فرصة الرسم كل بضعة حسابات ونعرض التقدم
    if (heavy && (index % 5 === 4 || block.rows.length > ROW_CHUNK)) {
      loader.show(`جاري التحميل... ${index + 1} من ${blocks.length} حساب`);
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

  // الحساب (إلا في كشف جميع الحسابات) ومن وإلى إلزامية
  if (!allMode && !account) {
    return showError("اختر الحساب من القائمة، أو فعّل «كشف جميع الحسابات»");
  }
  if (!from) return showError("اختر تاريخ البداية (من تاريخ)");
  if (!to) return showError("اختر تاريخ النهاية (إلى تاريخ)");
  if (from > to)
    return showError("تاريخ البداية يجب أن يكون قبل تاريخ النهاية");

  // جمع الحركات من كل مصادر المستندات (لحساب واحد أو لكل الحسابات)
  const map = new Map();
  for (const source of SOURCES) source(map, from, to, account?.number ?? null);

  let blocks;
  if (allMode) {
    // كل حساب فيه حركة في الفترة، أو رصيد افتتاحي. مرتبة بحسب رقم الدليل
    const names = new Map(
      loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
    );
    blocks = [...map.entries()]
      .filter(([, entry]) => entry.rows.length > 0 || entry.opening !== 0)
      .map(([number, entry]) =>
        makeBlock(
          { number, name: names.get(number) ?? (entry.fallbackName || number) },
          entry,
        ),
      )
      .sort((a, b) => compareNumbers(a.number, b.number));
  } else {
    // الحساب المحدد مع كل أبنائه (الذين يبدأ رقمهم برقمه)، كل حساب في جدول مستقل
    const names = new Map(
      loadRows(ACCOUNTS_STORE, "all").map((r) => [r.number, r.name]),
    );
    blocks = [...map.entries()]
      .filter(
        ([number, entry]) =>
          number === account.number ||
          entry.rows.length > 0 ||
          entry.opening !== 0,
      )
      .map(([number, entry]) =>
        makeBlock(
          {
            number,
            name:
              number === account.number
                ? account.name
                : (names.get(number) ?? (entry.fallbackName || number)),
          },
          entry,
        ),
      )
      .sort((a, b) => compareNumbers(a.number, b.number));

    // الحساب نفسه بلا حركة: يظهر جدوله الفارغ كما كان
    if (!blocks.some((block) => block.number === account.number)) {
      blocks.unshift(makeBlock(account, { opening: 0, rows: [] }));
    }
  }

  // ===== العرض =====
  searched = true;
  resultsBox.classList.remove("hidden");
  $(".start-hint", el).textContent = "";

  const title = $(".all-title", el);
  const withChildren = !allMode && blocks.length > 1;
  if (withChildren) blocks = [mergeBlocks(blocks, account)];
  title.classList.toggle("hidden", !allMode);
  if (allMode) {
    title.textContent = blocks.length
      ? `كشف جميع الحسابات — عدد الحسابات: ${blocks.length}`
      : "لا توجد حسابات عليها حركات في الفترة المحددة";
  }

  lastView = {
    blocks,
    from,
    to,
    allMode,
  };
  renderBlocks(blocks, from, to);
}

/* ================== التصدير إلى Excel ================== */
// كل حساب جدول مستقل (بعنوانه وأرصدته) داخل ورقة واحدة، كما يظهر على الشاشة
function exportLedger() {
  if (!searched || !lastView?.blocks.length) {
    return showError("اعرض الكشف أولاً (لا توجد بيانات للتصدير)");
  }

  const { blocks, from, to, allMode } = lastView;
  const num = (m) => m / 1000;
  const period = `من ${formatDate(from)} إلى ${formatDate(to)}`;

  const tables = blocks.map((block) => {
    // المجموع ثم الأرصدة الثلاثة، كل رصيد تحت جهته (مثل الشاشة)
    const foot = [
      [
        num(block.totalDebit),
        num(block.totalCredit),
        { v: "المجموع (مدين / دائن)", colSpan: 4, align: "right" },
      ],
    ];
    const items = [
      {
        label: `رصيد الحركة السنوية من ${formatDate(from)} لغاية ${formatDate(to)}`,
        signed: block.movement,
        key: "movement",
        fill: "FFE6F0FA",
      },
      {
        label: "الرصيد الافتتاحي",
        signed: block.opening,
        key: "opening",
        fill: "FFFFF3D1",
      },
      {
        label: "الرصيد النهائي",
        signed: block.final,
        key: "final",
        fill: "FFE0F4E4",
      },
    ];
    for (const it of items) {
      const sp = block.split?.[it.key];
      const dv = sp ? sp.d : Math.max(it.signed, 0);
      const cv = sp ? sp.c : Math.max(-it.signed, 0);
      const showD = sp ? dv || !cv : it.signed >= 0;
      const showC = sp ? cv || !dv : it.signed < 0;
      foot.push([
        { v: showD ? num(dv) : "", fill: it.fill },
        { v: showC ? num(cv) : "", fill: it.fill },
        { v: it.label, colSpan: 4, fill: it.fill, align: "right" },
      ]);
    }

    return {
      notes: [
        `اسم الحساب: ${block.name}   |   الدليل المحاسبي: ${block.number}`,
        `الرصيد الافتتاحي: ${balanceText(block.opening)}   |   الفترة: ${period}`,
        `عدد الحركات: ${block.rows.length}`,
      ],
      head: ["المدين", "الدائن", "رقم المستند", "التاريخ", "النوع", "التفاصيل"],
      body: block.rows.map((r) => [
        r.debit ? num(r.debit) : "",
        r.credit ? num(r.credit) : "",
        r.number,
        r.date ? formatDate(r.date) : "",
        r.type,
        r.details,
      ]),
      foot,
    };
  });

  exportToExcel({
    fileName: allMode
      ? "سجل الأستاذ العام (جميع الحسابات)"
      : blocks[0].childCount
        ? `سجل الأستاذ العام - ${blocks[0].name} وما يتبعه`
        : `سجل الأستاذ العام - ${blocks[0].name}`,
    sheetName: "سجل الأستاذ العام",
    title: `سجل الأستاذ العام / ${DEPARTMENTS[state.dept]}`,
    notes: allMode
      ? [`كشف جميع الحسابات — عدد الحسابات: ${blocks.length}`]
      : [],
    widths: [16, 16, 14, 14, 22, 60],
    tables,
  });
}

/* ================== الطباعة ================== */
// كل حساب جدول مستقل في مصمم الطباعة: بيانات الحساب فوق عناوين الأعمدة، ثم الحركات، ثم المجموع والأرصدة
function printLedger() {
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
    // علامة للطباعة: تلغي عروض الأعمدة العامة (العمود الثاني 180px...) فيتسع الجدول لورقة واحدة
    table.dataset.print = "ledger";
    // بيانات الحساب في رأس الجدول فوق عناوين الأعمدة (المدين، الدائن...)، وتتكرر معها إن انقسم الجدول على صفحتين
    // كل معلومة في سطر قصير مستقل
    // (سطر طويل يوسّع الجدول، وسطر بعدة أسطر يكبّر ارتفاع كل الصفوف المتساوية)
    const infoLines = [
      `اسم الحساب: ${block.closed ? `${block.name} (مغلق)` : block.name}`,
      `الدليل المحاسبي: ${block.number} — الرصيد الافتتاحي: ${balanceText(block.opening)}`,
      block.childCount
        ? `الأرصدة النهائية لـ ${block.rows.length} حساب (الحساب وما يتبعه)`
        : `عدد الحركات: ${block.rows.length}`,
    ];
    const infoRows = infoLines.map((text) => {
      const tr = document.createElement("tr");
      tr.dataset.pdCaption = "";
      const th = document.createElement("th");
      th.colSpan = 6;
      th.textContent = text;
      tr.append(th);
      return tr;
    });
    const head = table.tHead ?? table.createTHead();
    head.prepend(...infoRows);
    return table;
  });

  openPrintDesignerWith({
    title: `سجل الأستاذ العام / ${DEPARTMENTS[state.dept]}`,
    notes: [
      `الفترة: من ${formatDate(from)} إلى ${formatDate(to)}`,
      ...(allMode
        ? [`كشف جميع الحسابات — عدد الحسابات: ${blocks.length}`]
        : []),
    ],
    tables,
    // التواقيع الثابتة من «إضافات ← التواقيع الثابتة» (تُعدَّل أو تُحذف في المصمم)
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
  renderId++; // نوقف أي رسم جارٍ
  loader.hide();
  blocksBox.replaceChildren();
  resultsBox.classList.add("hidden");
  $(".start-hint", el).textContent =
    "اختر الحساب (أو كشف جميع الحسابات) والفترة ثم اضغط «بحث»";
}

/* ================== الأحداث ================== */
$(".l-search", el).addEventListener("click", search);
$(".l-clear", el).addEventListener("click", clearAll);
$(".l-export", el).addEventListener("click", exportLedger);
$(".l-print", el).addEventListener("click", printLedger);
$(".l-all", el).addEventListener("change", (e) => setAllMode(e.target.checked));

/* ================== واجهة الصفحة ================== */
function render() {
  // اسم القسم بجانب العنوان: الكل أو اسم القسم
  $(".dept-name", el).textContent = DEPARTMENTS[state.dept];
  if (searched) search(); // تحديث النتائج (بعد تغيير قسم أو تعديل مستند)
}

clearAll();

export default { id: "page-general-ledger", el, render, reset: clearAll };
