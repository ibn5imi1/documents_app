import { state, DEPARTMENTS } from "../../core/state.js";
import { $ } from "../../core/utils.js";
import { loadRows, saveRows } from "../../core/storage.js";
import { showToast } from "../../core/toast.js";
import { confirmDelete } from "../../core/confirm.js";
import { readLogo } from "../../core/appProfile.js";
import { getDepartment, setDepartmentLogo } from "../../core/settings.js";
import {
  MAX_FILE_SIZE,
  newFileId,
  putFile,
  deleteFile,
  openStoredFile,
  downloadStoredFile,
} from "../../core/fileStore.js";
import { fileType, formatSize, fileBadge } from "../../core/fileTypes.js";

// «الأوليات»: ملفات كل قسم (Excel، Word، PDF، صور...) باسم يكتبه المستخدم
// السجلات: docs:awwaliyat:<القسم> = [{ id, name, fileId, fileName, mime, size, addedAt, addedBy }]
const STORE = "awwaliyat";

export const getAwwaliyat = (dept) =>
  dept && dept !== "all" ? loadRows(STORE, dept) : [];

function saveList(dept, rows) {
  saveRows(STORE, dept, rows);
  window.dispatchEvent(new Event("awwaliyat-changed"));
}

const el = document.createElement("section");
el.id = "page-awwaliyat";
el.className = "page hidden";
el.innerHTML = `
  <div class="aw-head">
    <div class="aw-logo" title="شعار الجهة المستفيدة"><img alt="" class="hidden" /><span class="aw-logo-letter"></span></div>
    <div class="aw-head-text">
      <h2 class="page-title">الأوليات</h2>
      <p class="aw-dept-name"></p>
    </div>
    <div class="aw-logo-actions">
      <button class="btn btn-light aw-logo-pick" type="button">تغيير شعار الجهة المستفيدة</button>
      <button class="btn btn-light aw-logo-clear" type="button">إزالة الشعار</button>
      <input class="aw-logo-file hidden" type="file" accept="image/*" />
    </div>
  </div>

  <div class="aw-all-msg hidden">
    «الأوليات» خاصة بكل جهة مستفيدة. اختر جهة مستفيدة من قائمة <b>الجهة المستفيدة</b> في الأعلى لعرض ملفاتها.
  </div>

  <div class="aw-body">
    <div class="aw-add">
      <label class="field aw-name-field"><span>اسم الملف <em class="req">*</em></span>
        <input class="aw-name" type="text" autocomplete="off" placeholder="مثال: كتاب تعيين الموظفين 2026" /></label>
      <div class="aw-pick">
        <button class="btn btn-light aw-pick-btn" type="button">📎 اختيار ملف</button>
        <span class="aw-picked">أو اسحب الملف وأفلته هنا (Excel، Word، PDF، صور وغيرها)</span>
        <input class="aw-file hidden" type="file" />
      </div>
      <button class="btn btn-primary aw-add-btn" type="button">+ إضافة</button>
    </div>
    <p class="form-error error aw-error"></p>

    <div class="aw-toolbar">
      <input class="aw-search" type="search" placeholder="بحث باسم الملف..." autocomplete="off" />
      <span class="count aw-count"></span>
    </div>

    <div class="aw-grid"></div>
    <p class="empty aw-empty hidden">لا توجد ملفات بعد. اكتب اسماً واختر ملفاً ثم اضغط «إضافة».</p>
  </div>

  <dialog class="aw-rename-dialog">
    <h3>تعديل اسم الملف</h3>
    <input class="aw-rename-input" type="text" autocomplete="off" />
    <p class="error aw-rename-error"></p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-primary aw-rename-save">حفظ</button>
      <button type="button" class="btn btn-light aw-rename-cancel">إلغاء</button>
    </div>
  </dialog>
`;

const nameInput = $(".aw-name", el);
const fileInput = $(".aw-file", el);
const picked = $(".aw-picked", el);
const grid = $(".aw-grid", el);
const search = $(".aw-search", el);
const addBox = $(".aw-add", el);
let chosen = null;
let busy = false;
let errorTimer = null;

function showError(text) {
  const box = $(".aw-error", el);
  box.textContent = text;
  clearTimeout(errorTimer);
  if (text) errorTimer = setTimeout(() => (box.textContent = ""), 6000);
}

const stripExt = (name) => String(name).replace(/\.[^.]{1,10}$/, "");
const cleanName = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();

/* ================== شعار القسم ================== */
function renderLogo() {
  const dept = getDepartment(state.dept);
  const img = $(".aw-logo img", el);
  const logo = dept?.logo ?? "";
  img.classList.toggle("hidden", !logo);
  if (logo) img.src = logo;
  else img.removeAttribute("src");
  $(".aw-logo-letter", el).textContent = logo
    ? ""
    : (dept?.name ?? "").trim().charAt(0);
  $(".aw-logo-clear", el).classList.toggle("hidden", !logo);
}

$(".aw-logo-pick", el).addEventListener("click", () =>
  $(".aw-logo-file", el).click(),
);
$(".aw-logo-file", el).addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const logo = await readLogo(file, 256);
    setDepartmentLogo(state.dept, logo);
    renderLogo();
    showToast("تم حفظ شعار الجهة المستفيدة", "success");
  } catch {
    showToast("الملف ليس صورة صالحة", "delete");
  }
});
$(".aw-logo-clear", el).addEventListener("click", () => {
  setDepartmentLogo(state.dept, "");
  renderLogo();
  showToast("تمت إزالة شعار الجهة المستفيدة", "delete");
});

/* ================== اختيار الملف ================== */
function choose(file) {
  if (!file) return;
  if (file.size > MAX_FILE_SIZE) {
    return showError(
      `حجم الملف ${formatSize(file.size)}. الحد الأعلى ${formatSize(MAX_FILE_SIZE)}.`,
    );
  }
  showError("");
  chosen = file;
  picked.replaceChildren(
    fileBadge(file.name),
    ` ${file.name} (${formatSize(file.size)})`,
  );
  addBox.classList.add("has-file");
  // اسم مقترح من اسم الملف إذا لم يكتب المستخدم اسماً
  if (!cleanName(nameInput.value)) nameInput.value = stripExt(file.name);
  nameInput.focus();
  nameInput.select();
}

function clearChosen() {
  chosen = null;
  nameInput.value = "";
  picked.textContent =
    "أو اسحب الملف وأفلته هنا (Excel، Word، PDF، صور وغيرها)";
  addBox.classList.remove("has-file");
}

$(".aw-pick-btn", el).addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  choose(fileInput.files[0]);
  fileInput.value = "";
});

// السحب والإفلات على مربع الإضافة
addBox.addEventListener("dragover", (e) => {
  e.preventDefault();
  addBox.classList.add("drag");
});
addBox.addEventListener("dragleave", () => addBox.classList.remove("drag"));
addBox.addEventListener("drop", (e) => {
  e.preventDefault();
  addBox.classList.remove("drag");
  choose(e.dataTransfer.files[0]);
});
// ملف أُفلت خارج المربع: لا نترك البرنامج يفتحه مكان الصفحة
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

/* ================== الإضافة ================== */
async function add() {
  if (busy) return;
  showError("");
  if (state.dept === "all") return showError("اختر جهة مستفيدة أولاً");
  const name = cleanName(nameInput.value);
  if (!name) return showError("اكتب اسم الملف");
  if (!chosen) return showError("اختر الملف أولاً");

  const dept = state.dept;
  const file = chosen;
  const row = {
    id: String(Date.now()),
    name,
    fileId: newFileId(),
    fileName: file.name,
    mime: file.type || "",
    size: file.size,
    addedAt: new Date().toISOString(),
    addedBy: state.user?.username ?? "",
  };

  busy = true;
  $(".aw-add-btn", el).disabled = true;
  $(".aw-add-btn", el).textContent = "جارٍ الحفظ...";
  try {
    await putFile(row.fileId, file);
    saveList(dept, [...loadRows(STORE, dept), row]);
    clearChosen();
    render();
    showToast(`تمت إضافة الملف: ${name}`, "success");
  } catch {
    showError("تعذّر حفظ الملف. تأكد من المساحة على الجهاز ثم أعد المحاولة.");
  } finally {
    busy = false;
    $(".aw-add-btn", el).disabled = false;
    $(".aw-add-btn", el).textContent = "+ إضافة";
  }
}

$(".aw-add-btn", el).addEventListener("click", add);
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") add();
});

/* ================== فتح / تحميل / تعديل / حذف ================== */
export async function openRow(row) {
  try {
    await openStoredFile(row);
  } catch {
    showToast("تعذّر فتح الملف (قد يكون محذوفاً من الجهاز)", "delete");
  }
}

async function download(row) {
  try {
    const saved = await downloadStoredFile(row);
    if (typeof saved === "string")
      showToast(`تم حفظ الملف: ${saved}`, "success");
  } catch {
    showToast("تعذّر تحميل الملف (قد يكون محذوفاً من الجهاز)", "delete");
  }
}

const renameDialog = $(".aw-rename-dialog", el);
const renameInput = $(".aw-rename-input", el);
let renaming = null;

function startRename(row) {
  renaming = row;
  renameInput.value = row.name;
  $(".aw-rename-error", el).textContent = "";
  renameDialog.showModal();
  renameInput.select();
}

function saveRename() {
  const name = cleanName(renameInput.value);
  if (!name) return ($(".aw-rename-error", el).textContent = "اكتب الاسم");
  const rows = loadRows(STORE, state.dept);
  const row = rows.find((r) => r.id === renaming?.id);
  if (row) {
    row.name = name;
    saveList(state.dept, rows);
  }
  renameDialog.close();
  render();
  showToast("تم تعديل الاسم", "edit");
}

$(".aw-rename-save", el).addEventListener("click", saveRename);
renameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveRename();
});
$(".aw-rename-cancel", el).addEventListener("click", () =>
  renameDialog.close(),
);

async function remove(row) {
  const ok = await confirmDelete(
    `هل تريد حذف الملف «${row.name}»؟ سيُحذف من البرنامج نهائياً.`,
  );
  if (!ok) return;
  saveList(
    state.dept,
    loadRows(STORE, state.dept).filter((r) => r.id !== row.id),
  );
  deleteFile(row.fileId).catch(() => {});
  render();
  showToast(`تم حذف الملف: ${row.name}`, "delete");
}

/* ================== البطاقات ================== */
const fmtDate = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
};

function button(text, cls, onClick, title = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `btn btn-small ${cls}`;
  b.textContent = text;
  if (title) b.title = title;
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
}

function makeCard(row) {
  const t = fileType(row.fileName);
  const card = document.createElement("div");
  card.className = "aw-card";
  card.style.setProperty("--ft-color", t.color);
  card.title = "اضغط مرتين لفتح الملف";
  card.addEventListener("dblclick", () => openRow(row));

  const info = document.createElement("div");
  info.className = "aw-info";
  const name = document.createElement("b");
  name.className = "aw-card-name";
  name.textContent = row.name;
  const meta = document.createElement("span");
  meta.className = "aw-card-meta";
  // كل جزء في عنصر مستقل حتى لا تختلط الكلمات العربية والإنجليزية
  [t.label, formatSize(row.size), fmtDate(row.addedAt)]
    .filter(Boolean)
    .forEach((part, i) => {
      if (i) meta.append(" · ");
      const bdi = document.createElement("bdi");
      bdi.textContent = part;
      meta.append(bdi);
    });
  const orig = document.createElement("span");
  orig.className = "aw-card-file";
  orig.textContent = row.fileName;
  orig.dir = "auto";
  info.append(name, meta, orig);

  const actions = document.createElement("div");
  actions.className = "aw-actions";
  actions.append(
    button("فتح", "aw-open", () => openRow(row)),
    button("تحميل", "", () => download(row)),
    button("تعديل الاسم", "", () => startRename(row)),
    button("حذف", "btn-danger", () => remove(row)),
  );

  card.append(fileBadge(row.fileName, "file-badge aw-badge"), info, actions);
  return card;
}

function render() {
  const isAll = state.dept === "all" || !(state.dept in DEPARTMENTS);
  $(".aw-all-msg", el).classList.toggle("hidden", !isAll);
  $(".aw-body", el).classList.toggle("hidden", isAll);
  $(".aw-logo-actions", el).classList.toggle("hidden", isAll);
  $(".aw-logo", el).classList.toggle("hidden", isAll);
  $(".aw-dept-name", el).textContent = isAll
    ? ""
    : `الجهة المستفيدة: ${DEPARTMENTS[state.dept]}`;
  if (isAll) return;

  renderLogo();
  const rows = getAwwaliyat(state.dept);
  const q = cleanName(search.value).toLowerCase();
  const shown = q
    ? rows.filter((r) => `${r.name} ${r.fileName}`.toLowerCase().includes(q))
    : rows;

  grid.replaceChildren(...shown.map(makeCard));
  $(".aw-count", el).textContent = q
    ? `${shown.length} من ${rows.length} ملف`
    : `عدد الملفات: ${rows.length}`;
  const empty = $(".aw-empty", el);
  empty.classList.toggle("hidden", shown.length > 0);
  empty.textContent = rows.length
    ? "لا توجد ملفات بهذا الاسم."
    : "لا توجد ملفات بعد. اكتب اسماً واختر ملفاً ثم اضغط «إضافة».";
}

search.addEventListener("input", render);

function reset() {
  clearChosen();
  search.value = "";
  showError("");
}

export default { id: "page-awwaliyat", el, render, reset };
