// قائمة الزر الأيمن: قص / نسخ / لصق / تحديد الكل
// Electron لا يعرض أي قائمة عند الضغط بالزر الأيمن، فنضيفها هنا لكل نوافذ البرنامج
import { app, BrowserWindow, Menu } from "electron";

export function enableContextMenu() {
  app.on("web-contents-created", (_event, contents) => {
    contents.on("context-menu", (_e, { editFlags, isEditable }) => {
      // الأمر غير المتاح يظهر باهتاً (مثلاً «نسخ» بدون نص محدد، أو «لصق» خارج الحقول)
      Menu.buildFromTemplate([
        {
          label: "قص",
          accelerator: "CmdOrCtrl+X",
          registerAccelerator: false,
          enabled: isEditable && editFlags.canCut,
          click: () => contents.cut(),
        },
        {
          label: "نسخ",
          accelerator: "CmdOrCtrl+C",
          registerAccelerator: false,
          enabled: editFlags.canCopy,
          click: () => contents.copy(),
        },
        {
          label: "لصق",
          accelerator: "CmdOrCtrl+V",
          registerAccelerator: false,
          enabled: isEditable && editFlags.canPaste,
          click: () => contents.paste(),
        },
        { type: "separator" },
        {
          label: "تحديد الكل",
          accelerator: "CmdOrCtrl+A",
          registerAccelerator: false,
          enabled: editFlags.canSelectAll,
          click: async () => {
            // الحقل المقفل يُحدد وحده (src/core/lockedSelect.js) بدل الصفحة كلها
            const done = await contents
              .executeJavaScript("window.selectLockedField?.() === true")
              .catch(() => false);
            if (!done) contents.selectAll();
          },
        },
      ]).popup({
        window: BrowserWindow.fromWebContents(contents) ?? undefined,
      });
    });
  });
}
