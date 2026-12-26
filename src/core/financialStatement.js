// financialStatement — قالب مشترك لصفحات «القوائم المالية»
// (الميزانية العمومية، بيان العمليات الجارية، كشف العمليات الجارية، عمليات جارية شركات)
//
// كل صفحة تعطي: id، title، hint (اختياري)، filter، و buildTable
//   filter: "period" (الافتراضي) → من تاريخ / إلى تاريخ، و buildTable({ from, to, dept })
//           "none"               → بلا فلتر: الجدول يظهر مباشرة، و buildTable({ dept })
// buildTable ترجع جدولاً بالشكل التالي (أو null إذا لم يُجهَّز الجدول بعد)،
// أو أكثر من جدول: { notes, tables: [{ title, notes, head, body, foot, widths }, ...] }
//   {
//     notes: ["نص فوق الجدول", ...],            // اختياري
//     head:  [["عمود 1", "عمود 2", ...], ...],   // صف عناوين أو أكثر
//     body:  [[خلية, خلية, ...], ...],           // صفوف الجدول
//     foot:  [[خلية, ...], ...],                 // اختياري (المجاميع)
//     widths: [18, 18, 60],                      // اختياري: عرض أعمدة Excel
//   }
// الخلية: نص أو رقم (و"\n" في النص يقسمه أسطراً)، أو كائن { v, colSpan, rowSpan, align, bold, fill, cls }
// (نفس شكل الخلايا في core/excelExport.js، فالجدول نفسه يُصدَّر إلى Excel كما هو)
// والصفحة تتكفل بالباقي: الفلتر، العرض، تصدير Excel، والطباعة
import { state, DEPARTMENTS } from "./state.js";
import { $ } from "./utils.js";
import { showToast } from "./toast.js";
import { formatDate } from "./dates.js";
import { createDateField } from "./datePicker.js";
import { exportToExcel } from "./excelExport.js";
import { openPrintDesignerWith } from "./printDesigner.js";

const PENDING_NOTE =
  "سيُضاف جدول هذه القائمة قريباً، وقيمه تُحسب تلقائياً من القيود والمستندات المحفوظة.";

// الأرقام تُعرض بفواصل الآلاف (حتى 3 خانات عشرية)
const showValue = (v) =>
  typeof v === "number"
    ? v.toLocaleString("en-US", { maximumFractionDigits: 3 })
    : (v ?? "");

function makeCell(tag, c) {
  const td = document.createElement(tag);
  const obj = c !== null && typeof c === "object" ? c : { v: c };
  const text = String(showValue(obj.v));
  // "\n" داخل النص = أسطر فوق بعض (تُبقي العناوين الطويلة ضيقة في الطباعة)
  if (text.includes("\n")) {
    for (const line of text.split("\n")) {
      const div = document.createElement("div");
      div.textContent = line;
      td.append(div);
    }
  } else if (obj.bold && tag === "td") {
    // <strong> (وليس الصنف فقط) حتى يبقى الخط العريض في الطباعة
    const strong = document.createElement("strong");
    strong.textContent = text;
    td.append(strong);
  } else td.textContent = text;
  if (obj.colSpan > 1) td.colSpan = obj.colSpan;
  if (obj.rowSpan > 1) td.rowSpan = obj.rowSpan;
  if (obj.cls) td.className = obj.cls;
  if (obj.align) td.style.textAlign = obj.align;
  if (typeof obj.v === "number") td.classList.add("fs-num");
  return td;
}

function makeSection(tag, cellTag, rows = []) {
  const section = document.createElement(tag);
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const c of row) tr.appendChild(makeCell(cellTag, c));
    section.appendChild(tr);
  }
  return section;
}

// يبني عنصر table من شكل الجدول أعلاه
export function buildStatementTable(spec) {
  const table = document.createElement("table");
  table.className = "fs-table";
  table.dataset.pdNatural = ""; // مصمم الطباعة يقيس الأعمدة بعرض محتواها (printSheet.css)
  // عرض الأعمدة على الشاشة بنفس نسب عرض أعمدة Excel (إن وُجدت)
  if (spec.widths?.length) {
    const total = spec.widths.reduce((s, w) => s + w, 0);
    const group = document.createElement("colgroup");
    for (const w of spec.widths) {
      const col = document.createElement("col");
      col.style.width = `${((w / total) * 100).toFixed(2)}%`;
      group.append(col);
    }
    table.append(group);
    table.classList.add("fs-fixed");
  }
  table.append(
    makeSection("thead", "th", spec.head),
    makeSection("tbody", "td", spec.body),
  );
  if (spec.foot?.length) table.append(makeSection("tfoot", "td", spec.foot));
  return table;
}

// الجداول في القائمة: spec.tables (أكثر من جدول) أو spec نفسه (جدول واحد)
const partsOf = (spec) => spec.tables ?? [spec];

// عرض أعمدة Excel: الأعرض من كل الجداول لكل عمود
const widestColumns = (parts) =>
  parts.reduce(
    (out, part) =>
      (part.widths ?? [])
        .map((w, i) => Math.max(w, out[i] ?? 0))
        .concat(out.slice((part.widths ?? []).length)),
    [],
  );

export function createFinancialStatementPage({
  id,
  title,
  hint = "",
  filter = "period",
  buildTable,
}) {
  const noFilter = filter === "none";
  const el = document.createElement("section");
  el.id = id;
  el.className = "page hidden fs-page";
  el.innerHTML = `
    <h2 class="page-title">${title} / <span class="dept-name"></span></h2>

    <div class="filter-box fs-filter${noFilter ? " fs-no-filter" : ""}">
      ${
        noFilter
          ? ""
          : `<div class="field"><span>من تاريخ <em class="req">*</em></span>
               <div class="host-from"></div></div>
             <div class="field"><span>إلى تاريخ <em class="req">*</em></span>
               <div class="host-to"></div></div>`
      }
      <div class="filter-actions">
        ${
          noFilter
            ? ""
            : `<button class="btn btn-primary fs-search" type="button">عرض</button>
               <button class="btn btn-light fs-clear" type="button">مسح</button>`
        }
        <button class="btn btn-light fs-export no-print" type="button">تصدير Excel</button>
        <button class="btn btn-light fs-print no-print" type="button">طباعة</button>
      </div>
    </div>
    ${hint ? `<p class="filter-hint">${hint}</p>` : ""}
    <p class="start-hint"></p>

    <div class="fs-results hidden">
      <div class="fs-notes"></div>
      <div class="fs-tables"></div>
    </div>
  `;

  const fromField = noFilter ? null : createDateField();
  const toField = noFilter ? null : createDateField();
  if (!noFilter) {
    $(".host-from", el).appendChild(fromField.el);
    $(".host-to", el).appendChild(toField.el);
  }

  let last = null; // { spec, period } آخر جدول معروض

  const pageTitle = () => `${title} / ${DEPARTMENTS[state.dept]}`;
  const periodText = ({ from, to }) =>
    from ? `الفترة: من ${formatDate(from)} إلى ${formatDate(to)}` : "";
  const withPeriod = (period, notes = []) =>
    [periodText(period), ...notes].filter(Boolean);

  function showResult(spec, period) {
    const results = $(".fs-results", el);
    const notes = $(".fs-notes", el);
    notes.replaceChildren(
      ...withPeriod(period, spec.notes).map((t) => {
        const p = document.createElement("p");
        p.textContent = t;
        return p;
      }),
    );
    // جدول واحد أو أكثر (spec.tables): لكل جدول عنوانه (اختياري) وإطاره
    $(".fs-tables", el).replaceChildren(
      ...partsOf(spec).map((part) => {
        const box = document.createElement("div");
        box.className = "fs-part";
        if (part.title) {
          const caption = document.createElement("p");
          caption.className = "fs-caption";
          caption.textContent = part.title;
          box.append(caption);
        }
        const wrap = document.createElement("div");
        wrap.className = "table-wrap";
        wrap.append(buildStatementTable(part));
        box.append(wrap);
        return box;
      }),
    );
    results.classList.remove("hidden");
    $(".start-hint", el).textContent = "";
  }

  // الفترة المختارة، أو null مع رسالة
  function readPeriod() {
    if (noFilter) return {};
    const from = fromField.getValue();
    const to = toField.getValue();
    if (!from || !to)
      return (showToast("اختر الفترة (من تاريخ وإلى تاريخ)", "delete"), null);
    if (from > to)
      return (showToast("«من تاريخ» بعد «إلى تاريخ»", "delete"), null);
    return { from, to };
  }

  function search() {
    const period = readPeriod();
    if (!period) return;

    const spec = buildTable?.({ ...period, dept: state.dept });
    if (!spec) {
      last = null;
      $(".fs-results", el).classList.add("hidden");
      $(".start-hint", el).textContent = PENDING_NOTE;
      return;
    }
    last = { spec, period };
    showResult(spec, period);
  }

  function clearAll() {
    if (!noFilter) {
      fromField.setValue("");
      toField.setValue("");
    }
    last = null;
    $(".fs-results", el).classList.add("hidden");
    $(".fs-tables", el).replaceChildren();
    $(".start-hint", el).textContent = buildTable
      ? "اختر الفترة ثم اضغط «عرض»."
      : PENDING_NOTE;
  }

  function exportStatement() {
    if (!last)
      return showToast("اعرض القائمة أولاً (لا توجد بيانات للتصدير)", "delete");
    const { spec, period } = last;
    exportToExcel({
      fileName: `${title} - ${DEPARTMENTS[state.dept]}`,
      sheetName: title,
      title: pageTitle(),
      notes: withPeriod(period, spec.tables ? spec.notes : []),
      widths: widestColumns(partsOf(spec)),
      tables: partsOf(spec).map((part) => ({
        title: part.title,
        notes: spec.tables ? (part.notes ?? []) : (spec.notes ?? []),
        head: part.head,
        body: part.body,
        foot: part.foot ?? [],
      })),
    });
  }

  function printStatement() {
    if (!last)
      return showToast("اعرض القائمة أولاً (لا توجد بيانات للطباعة)", "delete");
    const { spec, period } = last;
    openPrintDesignerWith({
      title: pageTitle(),
      notes: withPeriod(period, spec.notes),
      tables: partsOf(spec).map(buildStatementTable),
    });
  }

  if (!noFilter) {
    $(".fs-search", el).addEventListener("click", search);
    $(".fs-clear", el).addEventListener("click", clearAll);
  }
  $(".fs-export", el).addEventListener("click", exportStatement);
  $(".fs-print", el).addEventListener("click", printStatement);

  clearAll();

  return {
    id,
    el,
    render() {
      $(".dept-name", el).textContent = DEPARTMENTS[state.dept];
      if (noFilter || last) search(); // بلا فلتر: الجدول يُرسم مباشرة // تتحدث القيم عند تغيير الجهة المستفيدة أو إضافة قيود
    },
    reset: clearAll,
  };
}

/* ================== جدول من قائمة صفوف ثابتة ==================
   rows: [[رقم الكشف, رقم الدليل, الاسم, النوع], ...] و null = سطر فارغ
   النوع: "h" عنوان بلا قيم | "h0" عنوان بقيم | "t" صافي أو مجموع | "" عادي
   values(row) ترجع [السنة الحالية, السنة السابقة] (الافتراضي 0 و 0 — الشكل فقط)
   withNo: عمود «رقم الكشف»، nameHeader: عنوان عمود الاسم
   yearsInTwoRows: «السنة الحالية» فوق «دينار» في صفين (مثل الميزانية العمومية) */
const HEAD_FILL = "FFEAF0F7";
const TOTAL_FILL = "FFF4F7FB";

export function statementFromRows(
  rows,
  {
    withNo = true,
    nameHeader = "اسم الحساب",
    yearsInTwoRows = false,
    values = () => [0, 0],
    notes = [],
    years = null, // [السنة الحالية, السنة السابقة] تُكتب في عناوين الأعمدة
  } = {},
) {
  const cols = withNo ? 5 : 4;
  const body = rows.map((row) => {
    if (!row) return [{ v: "", colSpan: cols, cls: "fs-gap" }];
    const [no, code, name, kind = ""] = row;
    const style =
      kind === "t"
        ? { cls: "fs-total", bold: true, fill: TOTAL_FILL }
        : kind.startsWith("h")
          ? { cls: "fs-head", bold: true, fill: HEAD_FILL }
          : {};
    const [cur, prev] = kind === "h" ? ["", ""] : values(row);
    // القيمة رقم، أو { v, cls } (مثل fs-diff لإبراز الفرق)
    const valueCell = (x) => {
      const obj = x !== null && typeof x === "object" ? x : { v: x };
      return { ...style, ...obj, cls: `${style.cls ?? ""} ${obj.cls ?? ""}`.trim() };
    };
    return [
      ...(withNo ? [{ v: no, ...style }] : []),
      { v: code, ...style },
      { v: name, ...style, align: "right", cls: `${style.cls ?? ""} fs-name` },
      valueCell(cur),
      valueCell(prev),
    ];
  });

  const first = [
    ...(withNo ? [{ v: "رقم\nالكشف" }] : []),
    { v: "رقم الدليل\nالمحاسبي" },
    { v: nameHeader },
  ];
  const [curLabel, prevLabel] = years
    ? [`السنة الحالية ${years[0]}`, `السنة السابقة ${years[1]}`]
    : ["السنة الحالية", "السنة السابقة"];
  const head = yearsInTwoRows
    ? [
        [...first.map((c) => ({ ...c, rowSpan: 2 })), curLabel, prevLabel],
        ["دينار", "دينار"],
      ]
    : [[...first, `${curLabel}\nدينار`, `${prevLabel}\nدينار`]];

  return {
    notes,
    head,
    body,
    widths: withNo ? [10, 14, 56, 18, 18] : [14, 62, 18, 18],
  };
}

/* ================== جدول بأعمدة حرة ==================
   للقوائم التي أعمدتها ليست «السنة الحالية / السنة السابقة» (حقوق الملكية، التدفق النقدي)
   head: صفوف العناوين، rows: [[النوع, خلية, خلية, ...], ...] و null = سطر فارغ
   الخلية: نص، أو 0 (مكان قيمة)، أو "" (فارغة). nameCol: رقم عمود الاسم (يُحاذى لليمين) */
export function gridStatement({
  title,
  notes = [],
  head,
  rows,
  widths,
  nameCol = 0,
}) {
  const cols =
    widths?.length ??
    Math.max(...rows.filter(Boolean).map((r) => r.length - 1));
  const body = rows.map((row) => {
    if (!row) return [{ v: "", colSpan: cols, cls: "fs-gap" }];
    const [kind = "", ...cells] = row;
    const style =
      kind === "t"
        ? { cls: "fs-total", bold: true, fill: TOTAL_FILL }
        : kind.startsWith("h")
          ? { cls: "fs-head", bold: true, fill: HEAD_FILL }
          : {};
    return cells.map((x, i) => {
      // الخلية: نص أو رقم، أو { v, cls }
      const obj = x !== null && typeof x === "object" ? x : { v: x };
      const cls = `${style.cls ?? ""} ${obj.cls ?? ""}`.trim();
      return i === nameCol
        ? { ...style, ...obj, align: "right", cls: `${cls} fs-name` }
        : { ...style, ...obj, cls };
    });
  });
  return { title, notes, head, body, widths };
}
