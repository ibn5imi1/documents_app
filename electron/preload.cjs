// جسر آمن بين واجهة البرنامج ونظام التشغيل
// يُستخدم لحفظ الملفات المصدَّرة (Excel) مباشرة على القرص بدل تنزيلها كملف "من الإنترنت"
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopApp", {
  // يفتح نافذة "حفظ باسم" ويكتب الملف، ويرجع مسار الحفظ (أو null عند الإلغاء)
  saveFile: (fileName, data) =>
    ipcRenderer.invoke("save-file", { fileName, data }),
});
