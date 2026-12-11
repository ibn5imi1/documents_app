// نقطة تشغيل تطبيق Electron
// تشغّل الخادم المحلي (server/server.js) ثم تفتح نافذة البرنامج عليه
import { app, BrowserWindow, shell, ipcMain, dialog } from "electron";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = 3000;
const URL = `http://127.0.0.1:${PORT}`;

// نسخة واحدة فقط من البرنامج (حتى لا يتعارض الخادم على نفس المنفذ)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;

  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    // البيانات تُحفظ في مجلد المستخدم، لأن ملفات البرنامج المثبَّت للقراءة فقط
    process.env.DOCS_DATA_DIR = path.join(app.getPath("userData"), "data");
    await import("../server/server.js");

    win = new BrowserWindow({
      width: 1280,
      height: 800,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });

    // الروابط الخارجية تُفتح في المتصفح وليس داخل البرنامج
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (!url.startsWith(URL)) {
        shell.openExternal(url);
        return { action: "deny" };
      }
      return { action: "allow" };
    });

    await loadWhenReady(win);
  });

  // حفظ الملفات المصدَّرة (Excel) مباشرة على القرص.
  // عند التنزيل العادي يضع Windows على الملف علامة "قادم من الإنترنت"
  // فيفتحه Excel في "طريقة العرض المحمية" مع تحذير الفيروسات.
  // الكتابة المباشرة هنا لا تضع هذه العلامة، فيفتح الملف بشكل طبيعي.
  ipcMain.handle("save-file", async (event, { fileName, data }) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const ext = path.extname(fileName).slice(1).toLowerCase();
    const { canceled, filePath } = await dialog.showSaveDialog(owner, {
      defaultPath: path.join(app.getPath("downloads"), fileName),
      filters:
        ext === "xlsx"
          ? [{ name: "Excel", extensions: ["xlsx"] }]
          : [{ name: "All Files", extensions: ["*"] }],
    });
    if (canceled || !filePath) return null;
    await writeFile(filePath, Buffer.from(data));
    return filePath;
  });

  app.on("window-all-closed", () => app.quit());
}

// ننتظر قليلاً حتى يبدأ الخادم ثم نفتح الصفحة
async function loadWhenReady(win, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      await win.loadURL(URL);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}
