// table page
import { state, DEPARTMENTS } from "./state.js";
import { scopeOf, loadRows, saveRows, loadVisible } from "./storage.js";
import { seedIfEmpty } from "./seed.js";
import { $, normalize, toLatin, compareNumbers } from "./utils.js";
import { createLoader, createRowRenderer } from "./loader.js";
import { showToast } from "./toast.js";
import { exportToExcel } from "./excelExport.js";

/* ===== نافذة الإضافة والتعديل (واحدة مشتركة لكل الصفحات) ===== */
const dialog = $("#entry-dialog");
const entryForm = $("#entry-form");
const numberInput = $("#entry-number");
const nameInput = $("#entry-name");
const entryError = $("#entry-error");

let editing = null; // { page, rowId, scope }

function openDialog(page, row = null) {
  const cfg = page.cfg;
  editing = { page, rowId: row ? row.id : null, scope: row ? row.scope : null };

  $("#dialog-title").textContent = row ? `تعديل: ${cfg.title}` : cfg.addLabel;
  $("#label-number").textContent = cfg.numLabel;
  $("#label-name").textContent = cfg.nameLabel;
  numberInput.value = row ? row.number : "";
  nameInput.value = row ? row.name : "";
  entryError.textContent = "";

  dialog.showModal();
  numberInput.focus();
}

entryForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const number = numberInput.value.trim();
  const name = nameInput.value.replace(/\s+/g, " ").trim();
  if (!number || !name) {
    entryError.textContent = "يرجى ملء الحقلين";
    return;
  }

  const { page, rowId, scope: rowScope } = editing;
  const cfg = page.cfg;

  // السجل الجديد يُحفظ في القسم المختار حالياً (وإذا كان "الكل" يظهر في كل الأقسام)
  // والسجل المعدَّل يبقى في قسمه الأصلي
  const scope = rowId ? rowScope : scopeOf(cfg);
  const rows = loadRows(cfg.storeKey, scope);

  // الرقم لا يتكرر بين السجلات التي تظهر معاً في هذا القسم
  const visible = cfg.global ? rows : loadVisible(cfg.storeKey, scope);
  if (visible.some((r) => r.number === number && r.id !== rowId)) {
    entryError.textContent = "هذا الرقم موجود مسبقاً";
    return;
  }

  if (rowId) {
    const row = rows.find((r) => r.id === rowId);
    row.number = number;
    row.name = name;
  } else {
    rows.push({ id: Date.now(), number, name });
  }

  saveRows(cfg.storeKey, scope, rows);
  dialog.close();
  page.render();

  const label = cfg.itemLabel ?? "السجل";
  showToast(
    rowId
      ? `تم تعديل ${label} رقم ${number}`
      : `تمت إضافة ${label} رقم ${number}`,
    rowId ? "edit" : "success",
  );
});

$("#btn-cancel").addEventListener("click", () => dialog.close());

// زر Enter في حقل الاسم يحفظ مباشرة (بدل إنشاء سطر جديد)
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    entryForm.requestSubmit();
  }
});

/* ===== نافذة تأكيد الحذف ===== */
const confirmDialog = $("#confirm-dialog");
let deleting = null; // { page, row }

function askDelete(page, row) {
  deleting = { page, row };
  $("#confirm-text").textContent =
    `هل تريد حذف "${row.name}" (${row.number})؟ لا يمكن التراجع عن الحذف.`;
  confirmDialog.showModal();
}

$("#btn-confirm-delete").addEventListener("click", () => {
  const { page, row } = deleting;
  const cfg = page.cfg;

  // الحذف من القسم الذي حُفظ فيه السجل فعلاً
  const rows = loadRows(cfg.storeKey, row.scope).filter((r) => r.id !== row.id);
  saveRows(cfg.storeKey, row.scope, rows);

  confirmDialog.close();
  page.render();
  showToast(`تم حذف ${cfg.itemLabel ?? "السجل"} رقم ${row.number}`, "delete");
});

$("#btn-confirm-cancel").addEventListener("click", () => confirmDialog.close());

/* ===== قالب صفحة الجدول ===== */
function makeCell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function makeButton(label, extraClass, onClick) {
  const btn = document.createElement("button");
  btn.className = `btn btn-small ${extraClass}`.trim();
  btn.type = "button";
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

export function createTablePage(cfg) {
  // البيانات الافتراضية للصفحات العامة (مرة واحدة فقط)
  if (cfg.global && cfg.seed) seedIfEmpty(cfg);

  const el = document.createElement("section");
  el.id = cfg.id;
  el.className = "page hidden table-page";
  el.innerHTML = `
    <h2 class="page-title">${cfg.title} <span class="dept-badge"></span></h2>
    <p class="print-meta"></p>

    <div class="toolbar">
      <input class="search" type="search" placeholder="بحث بالاسم أو الرقم..." />
      <button class="btn btn-primary btn-add" type="button">+ ${cfg.addLabel}</button>
      <button class="btn btn-light btn-print" type="button">طباعة</button>
      <button class="btn btn-light btn-export" type="button">تصدير Excel</button>
    </div>

    <p class="count"></p>

    <div class="table-wrap">
      <table>
        <thead>
          <tr class="print-spacer"><th colspan="4"></th></tr>
          <tr>
            <th class="c-seq">ت</th>
            <th>${cfg.numLabel}</th>
            <th>${cfg.nameLabel}</th>
            <th class="no-print">إجراءات</th>
          </tr>
        </thead>
        <tbody></tbody>
        <tfoot>
          <tr class="print-spacer"><td colspan="4"></td></tr>
        </tfoot>
      </table>
      <p class="empty hidden">لا توجد بيانات</p>
    </div>
  `;

  const page = { id: cfg.id, cfg, el, render };
  let shownRows = []; // الصفوف المعروضة حالياً (للتصدير)

  // لودر للجداول الكبيرة (مثل الدليل المحاسبي)
  const tbody = $("tbody", el);
  const loader = createLoader($(".table-wrap", el));
  const drawRows = createRowRenderer({ tbody, loader, threshold: 300 });

  function buildRow(row, index) {
    const tr = document.createElement("tr");
    tr.append(makeCell(index + 1), makeCell(row.number), makeCell(row.name));

    const actionsCell = document.createElement("td");
    actionsCell.className = "no-print";
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.append(
      makeButton("تعديل", "", () => openDialog(page, row)),
      makeButton("حذف", "btn-danger", () => askDelete(page, row)),
    );
    actionsCell.append(actions);

    tr.append(actionsCell);
    return tr;
  }

  function render() {
    const term = normalize($(".search", el).value.trim());

    // الصفحة العامة: كل بياناتها في "all". وغير العامة: سجلات القسم + سجلات "الكل"
    const all = cfg.global
      ? loadRows(cfg.storeKey, "all").map((r) => ({ ...r, scope: "all" }))
      : loadVisible(cfg.storeKey, state.dept);

    // ترتيب النتائج عند البحث، مثلاً عند كتابة 21:
    //   1) الرقم 21 نفسه  2) ما يبدأ بـ 21 (211، 2111...)
    //   3) أي رقم يحتوي 21 (121، 1121...)  4) الأسماء التي تحتوي النص
    const numTerm = toLatin(term).replace(/\s/g, "");
    const rankOf = (r) => {
      if (!term) return 0;
      const number = toLatin(String(r.number ?? ""));
      if (number === numTerm) return 0;
      if (number.startsWith(numTerm)) return 1;
      if (number.includes(numTerm)) return 2;
      if (normalize(String(r.name ?? "")).includes(term)) return 3;
      return -1;
    };

    const rows = all
      .map((r) => ({ r, rank: rankOf(r) }))
      .filter((item) => item.rank >= 0)
      .sort((a, b) => a.rank - b.rank || compareNumbers(a.r.number, b.r.number))
      .map((item) => item.r);
    shownRows = rows;

    // الدليل المحاسبي لا علاقة له بالأقسام: لا يظهر أي اسم قسم فيه
    $(".dept-badge", el).textContent = cfg.global
      ? ""
      : DEPARTMENTS[state.dept];
    $(".print-meta", el).textContent = cfg.global
      ? ""
      : `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`;

    $(".count", el).textContent = term
      ? `النتائج: ${rows.length} من ${all.length}`
      : `عدد السجلات: ${all.length}`;

    $(".empty", el).classList.toggle("hidden", rows.length > 0);
    drawRows(rows, buildRow);
  }

  $(".search", el).addEventListener("input", render);
  $(".btn-add", el).addEventListener("click", () => openDialog(page));
  $(".btn-print", el).addEventListener("click", () => window.print());

  $(".btn-export", el).addEventListener("click", () => {
    if (!shownRows.length) return showToast("لا توجد بيانات للتصدير", "delete");
    exportToExcel({
      fileName: cfg.title,
      sheetName: cfg.title,
      title: cfg.title,
      notes: [
        cfg.global ? "" : `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`,
        $(".count", el).textContent,
      ].filter(Boolean),
      widths: [8, 18, 60],
      freezeHeader: true,
      tables: [
        {
          head: ["ت", cfg.numLabel, cfg.nameLabel],
          body: shownRows.map((r, i) => [i + 1, r.number, r.name]),
        },
      ],
    });
  });
  return page;
}
