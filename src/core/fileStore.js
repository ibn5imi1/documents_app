import { getStorageMode } from "./storage.js";

// مخزن الملفات المرفوعة (ملفات «الأوليات»)
// الملفات نفسها لا تدخل في ملف البيانات db.json حتى يبقى الحفظ سريعاً:
//  - برنامج سطح المكتب / الخادم: كل ملف يُحفظ في مجلد data/files على الجهاز
//  - الموقع (بدون خادم): تُحفظ في IndexedDB داخل المتصفح
// أما الاسم والنوع والحجم فتُحفظ مع بقية البيانات (docs:awwaliyat:<القسم>)

export const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 ميغابايت للملف الواحد

const ID_RE = /^[A-Za-z0-9_-]+$/;
const isServer = () => getStorageMode() === "server";

export const newFileId = () =>
  `f${Date.now()}${Math.random().toString(36).slice(2, 8)}`;

/* ================== IndexedDB (وضع المتصفح) ================== */
let dbPromise = null;
function idb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("docs-files", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbRun(mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", mode);
    const req = fn(tx.objectStore("files"));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/* ================== الواجهة ================== */
// حفظ ملف (Blob أو File أو ArrayBuffer)
export async function putFile(id, data) {
  if (!ID_RE.test(id)) throw new Error("bad id");
  const blob = data instanceof Blob ? data : new Blob([data]);
  if (isServer()) {
    const res = await fetch(`/api/files/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: blob,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } else {
    await idbRun("readwrite", (s) => s.put(blob, id));
  }
}

// قراءة ملف كـ Blob (أو null إذا لم يوجد)
export async function getFile(id) {
  if (!ID_RE.test(id)) return null;
  if (isServer()) {
    const res = await fetch(`/api/files/${id}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  }
  return (await idbRun("readonly", (s) => s.get(id))) ?? null;
}

export async function deleteFile(id) {
  if (!ID_RE.test(id)) return;
  if (isServer()) {
    await fetch(`/api/files/${id}`, { method: "DELETE" });
  } else {
    await idbRun("readwrite", (s) => s.delete(id));
  }
}

// حذف كل ملف غير مذكور في keepIds (بعد «حذف البيانات واستبدالها»)
export async function pruneFiles(keepIds) {
  const keep = [...new Set(keepIds)].filter((id) => ID_RE.test(id));
  if (isServer()) {
    await fetch("/api/files-prune", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keep }),
    });
  } else {
    const all = (await idbRun("readonly", (s) => s.getAllKeys())) ?? [];
    const set = new Set(keep);
    for (const id of all) if (!set.has(id)) await deleteFile(id);
  }
}

/* ================== النسخ الاحتياطي ================== */
// كل ملفات «الأوليات» المذكورة في البيانات: [{ id, size }]
export function listBackupFiles(data) {
  const out = [];
  for (const [key, rows] of Object.entries(data ?? {})) {
    if (!key.startsWith("docs:awwaliyat:") || !Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row?.fileId && ID_RE.test(row.fileId))
        out.push({ id: row.fileId, size: Number(row.size) || 0 });
    }
  }
  return out;
}

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });

const fromBase64 = async (b64) =>
  (await fetch(`data:application/octet-stream;base64,${b64}`)).blob();

// { id: base64 } لكل الملفات (تُوضع في ملف النسخة الاحتياطية)
export async function exportFiles(data) {
  const files = {};
  for (const { id } of listBackupFiles(data)) {
    const blob = await getFile(id);
    if (blob) files[id] = await toBase64(blob);
  }
  return files;
}

// إرجاع الملفات من النسخة الاحتياطية إلى الجهاز
export async function importFiles(files) {
  let failed = 0;
  for (const [id, b64] of Object.entries(files ?? {})) {
    if (!ID_RE.test(id) || typeof b64 !== "string") continue;
    try {
      await putFile(id, await fromBase64(b64));
    } catch {
      failed++;
    }
  }
  return failed;
}

/* ================== الفتح والتحميل ================== */
// فتح الملف: في برنامج سطح المكتب يُفتح بالبرنامج الافتراضي في ويندوز (Excel، Word...)
export async function openStoredFile(row) {
  if (window.desktopApp?.openAttachment) {
    await window.desktopApp.openAttachment(row.fileId, row.fileName);
    return;
  }
  const blob = await getFile(row.fileId);
  if (!blob) throw new Error("missing");
  const typed = row.mime ? new Blob([blob], { type: row.mime }) : blob;
  const url = URL.createObjectURL(typed);
  // PDF والصور تُفتح في تبويب جديد، وغيرها ينزّله المتصفح
  const win = window.open(url, "_blank");
  if (!win) downloadUrl(url, row.fileName);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function downloadUrl(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

// تحميل نسخة من الملف (حفظ باسم). يرجع مسار الحفظ أو true، أو null عند الإلغاء
export async function downloadStoredFile(row) {
  if (window.desktopApp?.saveAttachment) {
    return window.desktopApp.saveAttachment(row.fileId, row.fileName);
  }
  const blob = await getFile(row.fileId);
  if (!blob) throw new Error("missing");
  const url = URL.createObjectURL(blob);
  downloadUrl(url, row.fileName);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
