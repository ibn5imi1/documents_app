import { $ } from "../../core/utils.js";
import { state } from "../../core/state.js";
import { showToast } from "../../core/toast.js";
import { confirmDelete } from "../../core/confirm.js";
import {
  exportAllData,
  importAllData,
  hasAccount,
} from "../../core/storage.js";
import {
  exportFiles,
  importFiles,
  pruneFiles,
  listBackupFiles,
} from "../../core/fileStore.js";
import { formatSize } from "../../core/fileTypes.js";
import {
  BACKUP_EXT,
  encryptBackup,
  inspectBackup,
  decryptBackup,
} from "../../core/backupCrypto.js";
import {
  getOrgProfile,
  saveOrgProfile,
  readLogo,
  getAccount,
  changeAccount,
} from "../../core/appProfile.js";

// صفحة الإعدادات: بيانات المؤسسة، حساب الدخول، النسخ الاحتياطي والاستيراد
const BACKUP_APP = "documents_app";

const el = document.createElement("section");
el.id = "page-app-settings";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">الإعدادات</h2>

  <div class="as-grid">
    <!-- بيانات المؤسسة -->
    <div class="as-card">
      <h3>بيانات المؤسسة</h3>
      <p class="filter-hint">الاسم والشعار يظهران في أعلى البرنامج وفي شاشة الدخول. ويمكن كتابة {المؤسسة} في تصميم الطباعة.</p>

      <label class="as-field"><span>اسم المؤسسة</span>
        <input class="as-org-name" type="text" autocomplete="off" placeholder="مثال: شركة النور" /></label>

      <div class="as-field"><span>الشعار (لوكو)</span>
        <div class="as-logo-row">
          <div class="as-logo-box"><img class="as-logo-img hidden" alt="" /><em class="as-logo-empty">لا يوجد شعار</em></div>
          <div class="as-logo-actions">
            <button class="btn btn-light as-logo-pick" type="button">اختيار صورة</button>
            <button class="btn btn-light as-logo-clear" type="button">إزالة الشعار</button>
          </div>
        </div>
        <input class="as-logo-file hidden" type="file" accept="image/*" />
      </div>

      <p class="as-error as-org-error error"></p>
      <button class="btn btn-primary as-org-save" type="button">حفظ بيانات المؤسسة</button>
    </div>

    <!-- حساب الدخول -->
    <div class="as-card">
      <h3>حساب الدخول</h3>
      <p class="filter-hint">لتغيير أي شيء هنا اكتب كلمة المرور الحالية. اترك كلمة المرور الجديدة فارغة إذا لا تريد تغييرها.</p>

      <label class="as-field"><span>اسم المستخدم <em class="req">*</em></span>
        <input class="as-username" type="text" autocomplete="off" /></label>
         <label class="as-field"><span>كلمة المرور الحالية <em class="req">*</em></span>
        <input class="as-cur-pass" type="password" autocomplete="current-password" /></label>
      <label class="as-field"><span>كلمة المرور الجديدة</span>
        <input class="as-new-pass" type="password" autocomplete="new-password" /></label>
      <label class="as-field"><span>تأكيد كلمة المرور الجديدة</span>
        <input class="as-new-pass2" type="password" autocomplete="new-password" /></label>
     

      <p class="as-error as-acc-error error"></p>
      <button class="btn btn-primary as-acc-save" type="button">حفظ الحساب</button>
    </div>

    <!-- النسخ الاحتياطي -->
    <div class="as-card as-wide">
      <h3>النسخ الاحتياطي</h3>
      <p class="filter-hint">احفظ نسخة من كل بيانات البرنامج في ملف، واستوردها لاحقاً على هذا الجهاز أو جهاز آخر. الملف مشفّر ولا يُفتح إلا من هذا البرنامج. (تحفظ معها اسم المستخدم وكلمة المرور.)</p>

      <div class="as-backup-row">
        <div class="as-backup-item">
          <b>حفظ نسخة احتياطية</b>
          <span>ينزّل ملفاً مشفّراً فيه كل المستندات والدليل والإضافات وتصاميم الطباعة.</span>
          <label class="as-check as-files-check hidden"><input class="as-with-files" type="checkbox" checked /> <span class="as-files-label"></span></label>
          <label class="as-check"><input class="as-lock" type="checkbox" /> حماية إضافية بكلمة سر (اختياري)</label>
          <div class="as-lock-fields hidden">
            <input class="as-lock-pass" type="password" autocomplete="new-password" placeholder="كلمة سر النسخة" />
            <input class="as-lock-pass2" type="password" autocomplete="new-password" placeholder="تأكيد كلمة السر" />
            <em class="as-hint">احفظ كلمة السر جيداً: بدونها لا يمكن استيراد النسخة أبداً.</em>
          </div>
          <p class="as-error as-export-error error"></p>
          <button class="btn btn-primary as-export" type="button">⬇ حفظ نسخة احتياطية</button>
        </div>
        <div class="as-backup-item">
          <b>استيراد بيانات</b>
          <span>اختر ملف نسخة احتياطية، ثم اختر: إضافته فوق البيانات الحالية، أو حذف الحالية ووضعه مكانها. عند الحذف والاستبدال يُؤخذ اسم المستخدم وكلمة المرور من النسخة المستوردة.</span>
          <button class="btn btn-light as-import" type="button">⬆ استيراد بيانات</button>
        </div>
      </div>
      <input class="as-import-file hidden" type="file" accept="${BACKUP_EXT},.json" />
    </div>
  </div>

  <dialog class="as-import-dialog">
    <h3>استيراد بيانات</h3>
    <p class="as-import-info"></p>
    <div class="as-unlock hidden">
      <p>هذه النسخة محمية بكلمة سر.</p>
      <input class="as-unlock-pass" type="password" autocomplete="off" placeholder="كلمة سر النسخة" />
      <p class="as-error as-unlock-error error"></p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-primary as-unlock-btn">فتح</button>
        <button type="button" class="btn btn-light as-cancel">إلغاء</button>
      </div>
    </div>
    <div class="as-choose">
    <p>كيف تريد استيراد البيانات؟</p>
    <div class="as-choice">
      <button type="button" class="btn btn-primary as-merge">إضافة فوق البيانات الحالية</button>
      <button type="button" class="btn btn-danger as-replace">حذف البيانات الحالية واستبدالها</button>
      <button type="button" class="btn btn-light as-cancel">إلغاء</button>
    </div>
    <p class="as-hint as-account-hint"></p>
    <p class="as-hint">ننصح بحفظ نسخة احتياطية من بياناتك الحالية قبل الاستيراد.</p>
    </div>
  </dialog>
`;

/* ================== بيانات المؤسسة ================== */
const orgName = $(".as-org-name", el);
const logoImg = $(".as-logo-img", el);
const logoEmpty = $(".as-logo-empty", el);
const logoFile = $(".as-logo-file", el);
let logo = "";

function showLogo(src) {
  logo = src;
  logoImg.src = src || "";
  logoImg.classList.toggle("hidden", !src);
  logoEmpty.classList.toggle("hidden", Boolean(src));
}

function showError(selector, text) {
  const box = $(selector, el);
  box.textContent = text;
  clearTimeout(box.timer);
  if (text) box.timer = setTimeout(() => (box.textContent = ""), 6000);
}

$(".as-logo-pick", el).addEventListener("click", () => logoFile.click());
$(".as-logo-clear", el).addEventListener("click", () => showLogo(""));

logoFile.addEventListener("change", async () => {
  const file = logoFile.files[0];
  logoFile.value = "";
  if (!file) return;
  try {
    showLogo(await readLogo(file));
  } catch {
    showError(
      ".as-org-error",
      "تعذّر قراءة الصورة. اختر ملف صورة (PNG أو JPG).",
    );
  }
});

$(".as-org-save", el).addEventListener("click", () => {
  saveOrgProfile({ orgName: orgName.value, logo });
  showToast("تم حفظ بيانات المؤسسة", "success");
});

/* ================== حساب الدخول ================== */
const username = $(".as-username", el);
const newPass = $(".as-new-pass", el);
const newPass2 = $(".as-new-pass2", el);
const curPass = $(".as-cur-pass", el);

$(".as-acc-save", el).addEventListener("click", async () => {
  showError(".as-acc-error", "");
  if (newPass.value !== newPass2.value) {
    return showError(
      ".as-acc-error",
      "كلمة المرور الجديدة وتأكيدها غير متطابقين",
    );
  }
  if (!curPass.value)
    return showError(".as-acc-error", "اكتب كلمة المرور الحالية");

  const result = await changeAccount({
    currentPassword: curPass.value,
    username: username.value,
    newPassword: newPass.value,
  });
  if (!result.ok) return showError(".as-acc-error", result.error);

  if (state.user) state.user = { ...result.account };
  newPass.value = newPass2.value = curPass.value = "";
  showToast(
    "تم حفظ الحساب. استعمل البيانات الجديدة في الدخول القادم",
    "success",
  );
});

/* ================== النسخ الاحتياطي ================== */
const pad = (n) => String(n).padStart(2, "0");

const lockBox = $(".as-lock", el);
const lockPass = $(".as-lock-pass", el);
const lockPass2 = $(".as-lock-pass2", el);
lockBox.addEventListener("change", () =>
  $(".as-lock-fields", el).classList.toggle("hidden", !lockBox.checked),
);

$(".as-export", el).addEventListener("click", async () => {
  showError(".as-export-error", "");
  let password = "";
  if (lockBox.checked) {
    password = lockPass.value;
    if (password.length < 4)
      return showError(
        ".as-export-error",
        "كلمة سر النسخة يجب أن تكون 4 أحرف على الأقل",
      );
    if (password !== lockPass2.value)
      return showError(".as-export-error", "كلمة السر وتأكيدها غير متطابقين");
  }

  const now = new Date();
  const data = exportAllData();
  const backup = {
    app: BACKUP_APP,
    version: 1,
    exportedAt: now.toISOString(),
    orgName: getOrgProfile().orgName,
    data,
  };

  const exportBtn = $(".as-export", el);
  exportBtn.disabled = true;
  let blob;
  try {
    // ملفات «الأوليات» (Excel، Word، PDF...) داخل النسخة نفسها
    if ($(".as-with-files", el).checked) backup.files = await exportFiles(data);
    blob = await encryptBackup(backup, password);
  } catch {
    return showError(".as-export-error", "تعذّر تشفير النسخة الاحتياطية");
  } finally {
    exportBtn.disabled = false;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}${BACKUP_EXT}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  lockPass.value = lockPass2.value = "";
  showToast("تم حفظ النسخة الاحتياطية", "success");
});

const importFile = $(".as-import-file", el);
const dialog = $(".as-import-dialog", el);
let pending = null;

$(".as-import", el).addEventListener("click", () => importFile.click());

// يقبل ملف النسخة الاحتياطية، أو ملف db.json مباشرة
function extractData(json) {
  const data = json && json.app === BACKUP_APP && json.data ? json.data : json;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const keys = Object.keys(data).filter(
    (k) => k.startsWith("docs:") && Array.isArray(data[k]),
  );
  return keys.length ? Object.fromEntries(keys.map((k) => [k, data[k]])) : null;
}

let lockedBytes = null;
let pendingName = "";
let pendingFiles = null; // ملفات «الأوليات» الموجودة في النسخة

const filesOf = (json) =>
  json &&
  json.app === BACKUP_APP &&
  json.files &&
  typeof json.files === "object"
    ? json.files
    : null;

function showChoice(data) {
  pending = data;
  lockedBytes = null;
  const records = Object.values(data).reduce(
    (sum, rows) => sum + rows.length,
    0,
  );
  const fileCount = Object.keys(pendingFiles ?? {}).length;
  $(".as-import-info", el).textContent =
    `الملف: ${pendingName} — فيه ${records} سجل` +
    (fileCount ? ` و${fileCount} ملف من «الأوليات».` : ".");
  $(".as-account-hint", el).textContent = hasAccount(data)
    ? "عند الحذف والاستبدال يصبح الدخول باسم المستخدم وكلمة المرور الموجودين في النسخة المستوردة. الإضافة فوق الحالية تُبقي حسابك الحالي."
    : "هذه النسخة قديمة ولا تحتوي على حساب دخول، لذلك يبقى اسم المستخدم وكلمة المرور الحاليان في الحالتين.";
  $(".as-unlock", el).classList.add("hidden");
  $(".as-choose", el).classList.remove("hidden");
}

const badFile = () =>
  showToast("الملف ليس نسخة احتياطية صالحة لهذا البرنامج", "delete");

importFile.addEventListener("change", async () => {
  const file = importFile.files[0];
  importFile.value = "";
  if (!file) return;
  pendingName = file.name;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = inspectBackup(bytes);

  let data = null;
  if (info?.needsPassword) {
    // نسخة محمية بكلمة سر: نطلبها أولاً
    pending = null;
    lockedBytes = bytes;
    $(".as-import-info", el).textContent = `الملف: ${file.name}`;
    $(".as-unlock-pass", el).value = "";
    showError(".as-unlock-error", "");
    $(".as-unlock", el).classList.remove("hidden");
    $(".as-choose", el).classList.add("hidden");
    dialog.showModal();
    $(".as-unlock-pass", el).focus();
    return;
  }

  try {
    // نسخة مشفرة بمفتاح البرنامج، أو ملف JSON قديم
    const json = info
      ? await decryptBackup(bytes)
      : JSON.parse(new TextDecoder().decode(bytes));
    data = extractData(json);
    pendingFiles = filesOf(json);
  } catch {
    data = null;
  }
  if (!data) return badFile();

  showChoice(data);
  dialog.showModal();
});

async function unlock() {
  if (!lockedBytes) return;
  let json;
  try {
    json = await decryptBackup(lockedBytes, $(".as-unlock-pass", el).value);
  } catch {
    return showError(".as-unlock-error", "كلمة السر غير صحيحة");
  }
  const data = extractData(json);
  pendingFiles = filesOf(json);
  if (!data) {
    dialog.close();
    return badFile();
  }
  showChoice(data);
}

$(".as-unlock-btn", el).addEventListener("click", unlock);
$(".as-unlock-pass", el).addEventListener("keydown", (e) => {
  if (e.key === "Enter") unlock();
});

async function runImport(how) {
  const data = pending;
  const files = pendingFiles;
  pending = null;
  pendingFiles = null;
  dialog.close();
  if (!data) return;
  const withAccount = how === "replace" && hasAccount(data);

  if (how === "replace") {
    const ok = await confirmDelete(
      "سيتم حذف كل البيانات الحالية ووضع بيانات الملف مكانها. هل أنت متأكد؟",
    );
    if (!ok) return;
  }

  try {
    await importAllData(data, how);
    // ملفات «الأوليات»: نرجعها إلى الجهاز، وعند الاستبدال نحذف الملفات القديمة غير المستعملة
    const failed = await importFiles(files);
    if (how === "replace") {
      await pruneFiles(listBackupFiles(exportAllData()).map((f) => f.id)).catch(
        () => {},
      );
    }
    if (failed)
      showToast(`تعذّر استرجاع ${failed} ملف من «الأوليات»`, "delete");
    fillForms();
    window.dispatchEvent(new Event("profile-changed"));
    const msg =
      how === "merge"
        ? "تمت إضافة البيانات فوق البيانات الحالية"
        : withAccount
          ? `تم استبدال البيانات. الدخول القادم بحساب النسخة المستوردة (اسم المستخدم: ${getAccount().username})`
          : "تم استبدال البيانات. حساب الدخول بقي كما هو (النسخة لا تحتوي على حساب)";
    showToast(msg, "success");
  } catch {
    showToast("تعذّر استيراد البيانات. لم يتغير شيء.", "delete");
  }
}

$(".as-merge", el).addEventListener("click", () => runImport("merge"));
$(".as-replace", el).addEventListener("click", () => runImport("replace"));
el.querySelectorAll(".as-cancel").forEach((btn) =>
  btn.addEventListener("click", () => {
    pending = null;
    lockedBytes = null;
    dialog.close();
  }),
);

/* ================== تعبئة الحقول ================== */
function fillForms() {
  const profile = getOrgProfile();
  orgName.value = profile.orgName;
  showLogo(profile.logo);

  const account = getAccount();
  username.value = account.username;
}

// خيار تضمين ملفات «الأوليات» مع حجمها الكلي
function renderFilesOption() {
  const files = listBackupFiles(exportAllData());
  const total = files.reduce((sum, f) => sum + f.size, 0);
  $(".as-files-check", el).classList.toggle("hidden", !files.length);
  $(".as-files-label", el).textContent =
    `تضمين ملفات «الأوليات» (${files.length} ملف، ${formatSize(total)})`;
}

function render() {
  fillForms();
  renderFilesOption();
}

function reset() {
  newPass.value = newPass2.value = curPass.value = "";
  fillForms();
}

fillForms();

export default { id: "page-app-settings", el, render, reset };
