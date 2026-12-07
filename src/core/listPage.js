import { $ } from "./utils.js";
import { showToast } from "./toast.js";
import { confirmDelete } from "./confirm.js";
import { getItems, addItem, removeItem } from "./settings.js";

// صفحة إضافة عناصر إلى قائمة (عملات، أقسام، أنواع قيد...)
// builtIn: عناصر أساسية تُعرض مقفلة (لا تُحذف)
// خلية التسلسل «ت»: تظهر دائماً وتتسع بحسب عدد خانات آخر رقم
const SEQ_STYLE =
  "display:table-cell;width:var(--seq-w,56px);min-width:var(--seq-w,56px);text-align:center;white-space:nowrap";

export function createListPage({
  id,
  kind,
  title,
  fieldLabel,
  placeholder,
  itemWord,
  hint,
  builtIn = [],
}) {
  const el = document.createElement("section");
  el.id = id;
  el.className = "page hidden";
  el.innerHTML = `
    <h2 class="page-title">${title}</h2>
    <p class="filter-hint">${hint}</p>

    <div class="add-box">
      <label class="field"><span>${fieldLabel} <em class="req">*</em></span>
        <input class="a-name" type="text" autocomplete="off" placeholder="${placeholder}" /></label>
      <button class="btn btn-primary a-add" type="button">+ إضافة</button>
    </div>
    <p class="form-error error"></p>
    <p class="count"></p>

    <div class="table-wrap">
      <table class="list-table">
        <thead>
          <tr>
            <th class="c-seq" style="display:table-cell;width:var(--seq-w,56px);min-width:var(--seq-w,56px);text-align:center;white-space:nowrap">ت</th>
            <th class="c-name">${fieldLabel}</th>
            <th class="c-act">إجراءات</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
      <p class="empty hidden">لا توجد إضافات بعد. اكتب الاسم في الأعلى واضغط «إضافة».</p>
    </div>
  `;

  const table = $("table", el);
  table.style.cssText = "width:100%;table-layout:auto";
  $(".c-act", el).style.cssText =
    "width:1%;white-space:nowrap;text-align:center";

  const tbody = $("tbody", el);
  const input = $(".a-name", el);
  let errorTimer = null;

  function showError(text) {
    const box = $(".form-error", el);
    box.textContent = text;
    clearTimeout(errorTimer);
    if (text) errorTimer = setTimeout(() => (box.textContent = ""), 6000);
  }

  function makeRow(number, name, item) {
    const tr = document.createElement("tr");

    const numCell = document.createElement("td");
    numCell.className = "c-seq";
    numCell.style.cssText = SEQ_STYLE;
    numCell.textContent = number;
    const nameCell = document.createElement("td");
    nameCell.textContent = name;
    const actionCell = document.createElement("td");
    actionCell.style.cssText = "width:1%;white-space:nowrap;text-align:center";

    if (item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-small btn-danger";
      btn.textContent = "حذف";
      btn.addEventListener("click", () => remove(item));
      actionCell.append(btn);
    } else {
      const badge = document.createElement("span");
      badge.className = "builtin-badge";
      badge.textContent = "أساسي";
      actionCell.append(badge);
    }

    tr.append(numCell, nameCell, actionCell);
    return tr;
  }

  function render() {
    const items = getItems(kind);
    tbody.replaceChildren();

    let number = 0;
    for (const name of builtIn) tbody.append(makeRow(++number, name, null));
    for (const item of items) tbody.append(makeRow(++number, item.name, item));

    // عرض عمود «ت» يتسع تلقائياً (3 خانات، 4 خانات...)
    const seqW = Math.max(56, String(number).length * 12 + 32);
    $("table", el).style.setProperty("--seq-w", `${seqW}px`);

    $(".count", el).textContent = `المضاف: ${items.length}`;
    $(".empty", el).classList.toggle("hidden", items.length > 0);
  }

  function add() {
    showError("");
    const result = addItem(kind, input.value);
    if (!result.ok) return showError(result.error);

    input.value = "";
    input.focus();
    render();
    showToast(`تمت إضافة ${itemWord}: ${result.item.name}`, "success");
  }

  async function remove(item) {
    const ok = await confirmDelete(`هل تريد حذف ${itemWord} «${item.name}»؟`);
    if (!ok) return;

    const result = removeItem(kind, item.id);
    if (!result.ok) return showToast(result.error, "delete");

    render();
    showToast(`تم حذف ${itemWord}: ${item.name}`, "delete");
  }

  $(".a-add", el).addEventListener("click", add);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") add();
  });

  render();

  return { id, el, render, reset: () => (input.value = "") };
}
