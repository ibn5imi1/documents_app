import { $ } from "../../core/utils.js";
import { state, DEPARTMENTS } from "../../core/state.js";
import { showToast } from "../../core/toast.js";
import { confirmDelete } from "../../core/confirm.js";
import {
  fiscalYears,
  addedYears,
  yearsWithMovements,
  isYearClosed,
  addFiscalYear,
  removeFiscalYear,
} from "../../core/fiscalYear.js";

// إضافات ← سنة مالية جديدة
// السنة تُضاف للجهة المستفيدة المختارة فقط (كل جهة لها سنواتها)،
// ولا تُقبل سنة موجودة مسبقاً في قائمة سنواتها
const SEQ_STYLE =
  "display:table-cell;width:56px;min-width:56px;text-align:center;white-space:nowrap";
const ACT_STYLE = "width:1%;white-space:nowrap;text-align:center";

const el = document.createElement("section");
el.id = "page-add-fiscal-year";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">سنة مالية جديدة</h2>
  <p class="filter-hint"></p>

  <div class="add-box">
    <label class="field"><span>السنة المالية <em class="req">*</em></span>
      <input class="a-year" type="text" inputmode="numeric" maxlength="4"
        autocomplete="off" placeholder="مثال: 2027" /></label>
    <button class="btn btn-primary a-add" type="button">+ إضافة</button>
  </div>
  <p class="form-error error"></p>
  <p class="count"></p>

  <div class="table-wrap">
    <table class="list-table" style="width:100%;table-layout:auto">
      <thead>
        <tr>
          <th class="c-seq" style="${SEQ_STYLE}">ت</th>
          <th class="c-name">السنة المالية</th>
          <th>الحالة</th>
          <th class="c-act" style="${ACT_STYLE}">إجراءات</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
  </div>
`;

const tbody = $("tbody", el);
const input = $(".a-year", el);
let errorTimer = null;

const deptName = () => DEPARTMENTS[state.dept] ?? DEPARTMENTS.all;

function showError(text) {
  const box = $(".form-error", el);
  box.textContent = text;
  clearTimeout(errorTimer);
  if (text) errorTimer = setTimeout(() => (box.textContent = ""), 6000);
}

function badge(text, color = "") {
  const span = document.createElement("span");
  span.className = "builtin-badge";
  span.textContent = text;
  if (color) span.style.cssText = color;
  return span;
}

function render() {
  $(".filter-hint", el).textContent =
    `السنة تُضاف إلى الجهة المستفيدة المختارة «${deptName()}» فقط، وتظهر مباشرة في قائمة السنة المالية في الأعلى. لا يمكن إضافة سنة موجودة مسبقاً، ولا حذف سنة فيها مستندات محفوظة.`;

  const years = fiscalYears();
  const added = new Set(addedYears());
  const withDocs = yearsWithMovements();
  const thisYear = String(new Date().getFullYear());

  tbody.replaceChildren();
  years.forEach((year, i) => {
    const tr = document.createElement("tr");
    const num = document.createElement("td");
    num.style.cssText = SEQ_STYLE;
    num.textContent = i + 1;
    const name = document.createElement("td");
    name.textContent = year;
    name.style.fontWeight = year === state.year ? "700" : "";

    const status = document.createElement("td");
    if (year === state.year)
      status.append(badge("المختارة الآن", "background:#dbeafe;color:#1d4ed8"));
    if (isYearClosed(year))
      status.append(badge("مغلقة", "background:#fde2e2;color:#b42318"));
    if (withDocs.has(year)) status.append(badge("فيها مستندات"));
    if (added.has(year))
      status.append(badge("مضافة يدوياً", "background:#dcfce7;color:#15803d"));
    else if (!withDocs.has(year))
      status.append(badge(year === thisYear ? "السنة الحالية" : "تلقائية"));
    status.querySelectorAll(".builtin-badge").forEach((b, n) => {
      if (n) b.style.marginInlineStart = "6px";
    });

    const act = document.createElement("td");
    act.style.cssText = ACT_STYLE;
    if (added.has(year) && !withDocs.has(year)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-small btn-danger";
      btn.textContent = "حذف";
      btn.addEventListener("click", () => remove(year));
      act.append(btn);
    } else {
      act.textContent = "—";
    }

    tr.append(num, name, status, act);
    tbody.append(tr);
  });

  $(".count", el).textContent =
    `سنوات «${deptName()}»: ${years.length} — المضاف يدوياً: ${added.size}`;
}

function add() {
  showError("");
  const result = addFiscalYear(input.value);
  if (!result.ok) {
    showError(
      `${result.error}${result.error.includes("موجودة") ? ` في «${deptName()}»` : ""}`,
    );
    return input.select();
  }
  input.value = "";
  input.focus();
  render();
  showToast(
    `تمت إضافة السنة المالية ${result.year} إلى «${deptName()}»`,
    "success",
  );
}

async function remove(year) {
  const ok = await confirmDelete(
    `هل تريد حذف السنة المالية ${year} من «${deptName()}»؟`,
  );
  if (!ok) return;
  const result = removeFiscalYear(year);
  if (!result.ok) return showToast(result.error, "delete");
  render();
  showToast(`تم حذف السنة المالية ${year}`, "delete");
}

$(".a-add", el).addEventListener("click", add);
input.addEventListener("input", () => {
  // أرقام فقط (ومنها الأرقام العربية)
  input.value = input.value.replace(/[^0-9٠-٩]/g, "");
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") add();
});

// تغيير السنة المختارة أو حفظ مستند يغيّر الحالة
for (const name of ["year-changed", "docs-changed"]) {
  window.addEventListener(name, () => {
    if (!el.classList.contains("hidden")) render();
  });
}

export default {
  id: el.id,
  el,
  render,
  reset: () => (input.value = ""),
};
