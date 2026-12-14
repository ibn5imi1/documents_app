// إضافات ← التواقيع الثابتة: تثبيت اسم شخص على منصب (المحاسب ← فلان ...)
// تظهر تلقائياً أسفل طباعة الموازين وسجل الأستاذ العام وسجل اليومية العامة
import { $ } from "../../core/utils.js";
import { showToast } from "../../core/toast.js";
import { confirmDelete } from "../../core/confirm.js";
import { fillPositionSelect } from "../../core/lists.js";
import {
  getFixedSigners,
  addFixedSigner,
  updateFixedSigner,
  removeFixedSigner,
  moveFixedSigner,
} from "../../core/fixedSigners.js";

const SEQ_STYLE =
  "display:table-cell;width:56px;min-width:56px;text-align:center;white-space:nowrap";
const ACT_STYLE = "width:1%;white-space:nowrap;text-align:center";

const el = document.createElement("section");
el.id = "page-add-fixed-signers";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">التواقيع الثابتة</h2>
  <p class="filter-hint">ثبّت اسم الشخص على منصبه، فيظهر تلقائياً أسفل طباعة موازين المراجعة وسجل الأستاذ العام وسجل اليومية العامة (بنفس الترتيب، من اليمين). وعند الطباعة يمكنك تعديل الأسماء أو حذفها لتلك الطباعة فقط من «خانات التواقيع» في مصمم الطباعة. المناصب تُضاف من «إضافات ← منصب جديد».</p>

  <div class="add-box">
    <label class="field" style="flex:0 0 220px"><span>المنصب <em class="req">*</em></span>
      <select class="s-position"></select></label>
    <label class="field"><span>الاسم <em class="req">*</em></span>
      <input class="s-name" type="text" autocomplete="off" placeholder="مثال: أحمد علي" /></label>
    <button class="btn btn-primary s-add" type="button">+ إضافة</button>
  </div>
  <p class="form-error error"></p>
  <p class="count"></p>

  <div class="table-wrap">
    <table class="list-table" style="width:100%;table-layout:auto">
      <thead>
        <tr>
          <th style="${SEQ_STYLE}">ت</th>
          <th>المنصب</th>
          <th>الاسم</th>
          <th style="${ACT_STYLE}">إجراءات</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
    <p class="empty hidden">لا توجد تواقيع ثابتة بعد. اختر المنصب واكتب الاسم ثم اضغط «إضافة».</p>
  </div>
`;

const tbody = $("tbody", el);
const positionSelect = $(".s-position", el);
const nameInput = $(".s-name", el);
let editingId = null;
let errorTimer = null;

function showError(text) {
  const box = $(".form-error", el);
  box.textContent = text;
  clearTimeout(errorTimer);
  if (text) errorTimer = setTimeout(() => (box.textContent = ""), 6000);
}

const button = (text, cls, onClick, disabled = false) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `btn btn-small ${cls}`;
  btn.textContent = text;
  btn.disabled = disabled;
  btn.addEventListener("click", onClick);
  return btn;
};

function makeRow(number, item, index, total) {
  const tr = document.createElement("tr");
  const seq = document.createElement("td");
  seq.style.cssText = SEQ_STYLE;
  seq.textContent = number;
  const posCell = document.createElement("td");
  const nameCell = document.createElement("td");
  const act = document.createElement("td");
  act.style.cssText = ACT_STYLE;

  if (editingId === item.id) {
    // وضع التعديل داخل الصف
    const select = document.createElement("select");
    fillPositionSelect(select, item.position);
    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.value = item.name;
    input.style.width = "100%";
    const saveEdit = () => {
      const result = updateFixedSigner(item.id, select.value, input.value);
      if (!result.ok) return showError(result.error);
      editingId = null;
      render();
      showToast(
        `تم تعديل التوقيع: ${result.item.position} — ${result.item.name}`,
        "success",
      );
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveEdit();
      if (e.key === "Escape") {
        editingId = null;
        render();
      }
    });
    posCell.append(select);
    nameCell.append(input);
    act.append(
      button("حفظ", "btn-primary", saveEdit),
      " ",
      button("إلغاء", "btn-light", () => {
        editingId = null;
        render();
      }),
    );
    setTimeout(() => input.focus());
  } else {
    posCell.textContent = item.position;
    nameCell.textContent = item.name;
    act.append(
      button(
        "▲",
        "btn-light",
        () => (moveFixedSigner(item.id, -1), render()),
        index === 0,
      ),
      " ",
      button(
        "▼",
        "btn-light",
        () => (moveFixedSigner(item.id, 1), render()),
        index === total - 1,
      ),
      " ",
      button("تعديل", "btn-light", () => {
        editingId = item.id;
        render();
      }),
      " ",
      button("حذف", "btn-danger", () => remove(item)),
    );
    act.firstChild.title = "تقديم (يظهر أقرب لليمين في الطباعة)";
  }

  tr.append(seq, posCell, nameCell, act);
  return tr;
}

function render() {
  fillPositionSelect(positionSelect);
  const items = getFixedSigners();
  tbody.replaceChildren(
    ...items.map((item, i) => makeRow(i + 1, item, i, items.length)),
  );
  $(".count", el).textContent = `عدد التواقيع: ${items.length}`;
  $(".empty", el).classList.toggle("hidden", items.length > 0);
}

function add() {
  showError("");
  const result = addFixedSigner(positionSelect.value, nameInput.value);
  if (!result.ok) return showError(result.error);
  nameInput.value = "";
  positionSelect.value = "";
  render();
  showToast(
    `تمت إضافة التوقيع: ${result.item.position} — ${result.item.name}`,
    "success",
  );
}

async function remove(item) {
  const ok = await confirmDelete(
    `هل تريد حذف توقيع «${item.position} — ${item.name}»؟`,
  );
  if (!ok) return;
  const result = removeFixedSigner(item.id);
  if (!result.ok) return showToast(result.error, "delete");
  render();
  showToast(`تم حذف التوقيع: ${item.position} — ${item.name}`, "delete");
}

$(".s-add", el).addEventListener("click", add);
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") add();
});

// منصب جديد أُضيف، أو بيانات تغيّرت من نافذة أخرى
window.addEventListener("settings-changed", () => {
  if (!el.classList.contains("hidden") && editingId === null) render();
});

render();

export default {
  id: "page-add-fixed-signers",
  el,
  render,
  reset: () => {
    editingId = null;
    nameInput.value = "";
  },
};
