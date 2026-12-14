import { exportAllData } from "./storage.js";
import { exportFiles } from "./fileStore.js";
import { BACKUP_EXT, encryptBackup } from "./backupCrypto.js";
import { getOrgProfile, resetAccountToDefault } from "./appProfile.js";

// «نسيت كلمة المرور؟» في شاشة الدخول:
// 1) يحفظ نسخة احتياطية مشفّرة من كل البيانات في المكان الذي يختاره المستخدم
// 2) بعد نجاح الحفظ فقط: يرجع الدخول إلى admin / admin (البيانات تبقى كما هي)
// إذا ألغى نافذة الحفظ لا يتغير شيء.
const BACKUP_APP = "documents_app"; // نفس قيمة صفحة الإعدادات حتى يمكن استيراد النسخة

const dialog = document.createElement("dialog");
dialog.className = "forgot-dialog";
dialog.innerHTML = `
  <h3>نسيت كلمة المرور؟</h3>
  <p>سيُطلب منك اختيار مكان لحفظ نسخة احتياطية من كل بيانات البرنامج أولاً.</p>
  <p>بعد حفظ النسخة يرجع الدخول إلى:<br />
    اسم المستخدم <b dir="ltr">admin</b> وكلمة المرور <b dir="ltr">admin</b></p>
  <p class="forgot-hint">كل المستندات والبيانات تبقى كما هي. غيّر كلمة المرور من «الإعدادات» بعد الدخول.</p>
  <p class="error forgot-error"></p>
  <div class="dialog-actions">
    <button type="button" class="btn btn-primary forgot-go">حفظ نسخة احتياطية وإرجاع الدخول</button>
    <button type="button" class="btn btn-light forgot-cancel">إلغاء</button>
  </div>
`;
document.body.appendChild(dialog);

const goBtn = dialog.querySelector(".forgot-go");
const errorBox = dialog.querySelector(".forgot-error");
const pad = (n) => String(n).padStart(2, "0");

function backupName(now) {
  return `backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}${BACKUP_EXT}`;
}

async function makeBackup(now) {
  const data = exportAllData();
  return encryptBackup({
    app: BACKUP_APP,
    version: 1,
    exportedAt: now.toISOString(),
    orgName: getOrgProfile().orgName,
    data,
    files: await exportFiles(data), // ملفات «الأوليات»
  });
}

// يفتح نافذة «حفظ باسم» ويرجع true إذا حُفظ الملف، false إذا ألغى المستخدم
async function saveWithPicker(name, blobPromise) {
  let handle;
  try {
    handle = await window.showSaveFilePicker({
      suggestedName: name,
      types: [
        {
          description: "نسخة احتياطية",
          accept: { "application/octet-stream": [BACKUP_EXT] },
        },
      ],
    });
  } catch (err) {
    if (err?.name === "AbortError") return false; // ألغى نافذة الحفظ
    throw err;
  }
  const blob = await blobPromise;
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return true;
}

// احتياط لمتصفح لا يدعم نافذة «حفظ باسم» (نسخة الموقع): تنزيل عادي
async function saveWithDownload(name, blobPromise) {
  const url = URL.createObjectURL(await blobPromise);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

goBtn.addEventListener("click", async () => {
  errorBox.textContent = "";
  goBtn.disabled = true;
  try {
    const now = new Date();
    // نبدأ التشفير مع فتح النافذة مباشرة (النافذة يجب أن تُفتح فوراً بعد الضغط)
    const blobPromise = makeBackup(now);
    blobPromise.catch(() => {});
    const saved = window.showSaveFilePicker
      ? await saveWithPicker(backupName(now), blobPromise)
      : await saveWithDownload(backupName(now), blobPromise);
    if (!saved) return; // ألغى: لا يتغير شيء

    const account = resetAccountToDefault();
    dialog.close();
    document.getElementById("username").value = account.username;
    document.getElementById("password").value = "";
    const info = document.getElementById("login-error");
    info.textContent =
      "تم حفظ النسخة الاحتياطية وإرجاع الدخول: اسم المستخدم admin وكلمة المرور admin";
    info.classList.add("ok");
    document.getElementById("password").focus();
  } catch {
    errorBox.textContent =
      "تعذّر حفظ النسخة الاحتياطية، لذلك لم يتغير الدخول. حاول مرة أخرى.";
  } finally {
    goBtn.disabled = false;
  }
});

dialog
  .querySelector(".forgot-cancel")
  .addEventListener("click", () => dialog.close());

document.getElementById("btn-forgot").addEventListener("click", () => {
  errorBox.textContent = "";
  dialog.showModal();
});
