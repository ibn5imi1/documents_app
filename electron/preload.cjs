// جسر آمن بين واجهة البرنامج ونظام التشغيل
// يُستخدم لحفظ الملفات المصدَّرة (Excel) مباشرة على القرص بدل تنزيلها كملف "من الإنترنت"
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopApp", {
  // يفتح نافذة "حفظ باسم" ويكتب الملف، ويرجع مسار الحفظ (أو null عند الإلغاء)
  saveFile: (fileName, data) =>
    ipcRenderer.invoke("save-file", { fileName, data }),

  // معاينة الطباعة: يحوّل صفحات الطباعة إلى PDF ويفتحه في نافذة فيها الطباعة والحفظ
  printPreview: (html, title) =>
    ipcRenderer.invoke("print-preview", { html, title }),

  // ملفات «الأوليات»: فتحها بالبرنامج الافتراضي في ويندوز، أو حفظ نسخة منها
  openAttachment: (id, fileName) =>
    ipcRenderer.invoke("open-attachment", { id, fileName }),
  saveAttachment: (id, fileName) =>
    ipcRenderer.invoke("save-attachment", { id, fileName }),

  // الترخيص: الحالة (تجربة / مفعّل)، والتفعيل بمفتاح
  license: {
    status: () => ipcRenderer.invoke("license-status"),
    activate: (key) => ipcRenderer.invoke("license-activate", key),
    refresh: () => ipcRenderer.invoke("license-refresh"),
    copyDeviceId: () => ipcRenderer.invoke("license-copy-device"),
    openActivation: () => ipcRenderer.send("license-open"),
    onActivated: (cb) => ipcRenderer.on("license-activated", () => cb()),
  },

  // التحكم بالنافذة من شريط العنوان المخصص
  window: {
    minimize: () => ipcRenderer.send("window-control", "minimize"),
    toggleMaximize: () => ipcRenderer.send("window-control", "toggle-maximize"),
    close: () => ipcRenderer.send("window-control", "close"),
    isMaximized: () => ipcRenderer.invoke("window-is-maximized"),
    // يستدعي الدالة كلما تكبّرت النافذة أو رجعت لحجمها
    onStateChange: (cb) =>
      ipcRenderer.on("window-state", (_e, state) => cb(state)),
  },
});
