// نقطة تشغيل تطبيق Electron
// تشغّل الخادم المحلي (server/server.js) ثم تفتح نافذة البرنامج عليه
import {
  app,
  BrowserWindow,
  shell,
  ipcMain,
  dialog,
  clipboard,
  net,
} from "electron";
import path from "node:path";
import { writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createLicense, defaultStores, readMachineId } from "./license.js";
import * as licenseConfig from "./licenseConfig.js";
import { CONTACT } from "./contact.js";
import { enableContextMenu } from "./contextMenu.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { LICENSE_PUBLIC_KEY, LICENSE_REVOKE_URLS = [] } = licenseConfig;
const MINUTE = 60 * 1000;

const PORT = 3000;
const URL = `http://127.0.0.1:${PORT}`;

// نسخة واحدة فقط من البرنامج (حتى لا يتعارض الخادم على نفس المنفذ)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;
  let activationWin = null; // نافذة التفعيل أثناء التجربة
  let license = null;

  enableContextMenu(); // قص / نسخ / لصق بالزر الأيمن

  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    // البيانات تُحفظ في مجلد المستخدم، لأن ملفات البرنامج المثبَّت للقراءة فقط
    process.env.DOCS_DATA_DIR = path.join(app.getPath("userData"), "data");
    const status = await licenseStatus();

    win = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 900,
      minHeight: 600,
      // بدون شريط ويندوز الافتراضي: البرنامج يرسم شريط عنوان خاص به
      // (شعار + اسم البرنامج + أزرار تصغير/تكبير/إغلاق بشكل كروم)
      frame: false,
      backgroundColor: "#163a5a",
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

    // نُعلم الواجهة بحالة التكبير حتى تتغير أيقونة زر التكبير/الاستعادة
    const sendState = () =>
      win.webContents.send("window-state", { maximized: win.isMaximized() });
    win.on("maximize", sendState);
    win.on("unmaximize", sendState);
    win.on("enter-full-screen", sendState);
    win.on("leave-full-screen", sendState);

    // انتهت التجربة أو أُلغي الترخيص: تظهر شاشة التفعيل ولا يعمل الخادم أصلاً
    if (status.allowed) await openProgram();
    else await win.loadFile(path.join(__dirname, "activation.html"));

    // عند الفتح ثم كل 5 دقائق: نسجّل الوقت (حتى لا يفيد إرجاع تاريخ الجهاز للخلف)
    // ونقرأ قائمة التراخيص الملغاة إذا كان الجهاز متصلاً بالإنترنت
    checkOnline(true);
    setInterval(() => checkOnline(false), 5 * MINUTE);
    // GitHub قد يعيد القائمة القديمة نحو دقيقة بعد الإلغاء، فنعيد الفحص بعد الفتح بقليل
    setTimeout(() => checkOnline(false), 1.5 * MINUTE);
    // إذا كان مقفلاً نتحقق كل دقيقتين، حتى يُفتح وحده بعد إعادة التفعيل
    setInterval(() => {
      if (!opened) checkOnline(false);
    }, 2 * MINUTE);
  });

  let opened = null; // حتى لا يُفتح البرنامج مرتين
  function openProgram() {
    opened ??= import("../server/server.js").then(() => loadWhenReady(win));
    return opened;
  }

  let locking = false;
  async function checkOnline(atStart) {
    if (!license || locking) return null;
    try {
      await license.check();
      const status = await license.sync();
      // كان مقفلاً وأعاد صاحب البرنامج تفعيله
      if (status.allowed && !opened) await openProgram();
      if (!status.revoked || !opened) return status;
    } catch (error) {
      console.error(error);
      return null;
    }
    // أُلغي الترخيص والبرنامج مفتوح: إعادة التشغيل توقف الخادم وتظهر شاشة التفعيل
    locking = true;
    const lock = () => {
      app.relaunch();
      app.exit(0);
    };
    if (atStart) {
      lock();
      return null;
    }
    // أثناء العمل نعطي المستخدم وقتاً ليحفظ المستند المفتوح
    setTimeout(lock, 5 * MINUTE);
    dialog.showMessageBox(win, {
      type: "warning",
      title: "DOCS FLOW",
      message: "أُوقف تفعيل البرنامج على هذا الجهاز",
      detail:
        "احفظ عملك الآن، سيُقفل البرنامج بعد 5 دقائق. بياناتك تبقى محفوظة.",
      buttons: ["حسناً"],
    });
    return null;
  }

  // net.fetch يستعمل إعدادات الإنترنت في ويندوز (ومنها البروكسي)
  async function fetchText(url) {
    const res = await net.fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  // ===== الترخيص =====
  async function licenseStatus() {
    // أثناء التطوير وقبل إنشاء المفتاح لا يوجد ترخيص (البناء نفسه يتوقف بدونه)
    if (!app.isPackaged && !LICENSE_PUBLIC_KEY)
      return { allowed: true, licensed: true };
    try {
      if (!license) {
        license = await createLicense({
          publicKey: LICENSE_PUBLIC_KEY,
          stores: defaultStores(app.getPath("userData"), app.getPath("home")),
          machineId: await readMachineId(),
          revokeUrls: LICENSE_REVOKE_URLS,
          fetchText,
        });
      }
      return { ...(await license.check()), contact: CONTACT };
    } catch (error) {
      console.error(error);
      return { allowed: false, error: true, contact: CONTACT };
    }
  }

  ipcMain.handle("license-status", licenseStatus);

  // زر «تحقق الآن» في شاشة القفل: يفتح البرنامج إذا أُعيد تفعيله
  ipcMain.handle("license-refresh", () => checkOnline(false));

  ipcMain.handle("license-copy-device", async () => {
    clipboard.writeText((await licenseStatus()).deviceId ?? "");
  });

  ipcMain.handle("license-activate", async (_event, key) => {
    const result = (await license?.activate(key)) ?? { ok: false };
    if (result.ok) {
      // نترك رسالة النجاح لحظة ثم نفتح البرنامج، أو نغلق نافذة التفعيل إن كان مفتوحاً
      setTimeout(() => {
        if (activationWin) {
          activationWin.close();
          win.webContents.send("license-activated");
        } else {
          openProgram();
        }
      }, 1200);
    }
    return result;
  });

  // التفعيل أثناء التجربة: نافذة صغيرة فوق البرنامج، فلا يضيع مستند مفتوح
  ipcMain.on("license-open", () => {
    if (activationWin) return activationWin.focus();
    activationWin = new BrowserWindow({
      parent: win,
      modal: true,
      width: 620,
      height: 700,
      resizable: false,
      frame: false,
      backgroundColor: "#f3f5f8",
      webPreferences: {
        contextIsolation: true,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    activationWin.on("closed", () => (activationWin = null));
    activationWin.loadFile(path.join(__dirname, "activation.html"));
  });

  // أزرار شريط العنوان (تصغير / تكبير أو استعادة / إغلاق)
  ipcMain.on("window-control", (event, action) => {
    const w = BrowserWindow.fromWebContents(event.sender);
    if (!w) return;
    if (action === "minimize") w.minimize();
    else if (action === "toggle-maximize") {
      if (w.isMaximized()) w.unmaximize();
      else w.maximize();
    } else if (action === "close") w.close();
  });
  ipcMain.handle("window-is-maximized", (event) =>
    Boolean(BrowserWindow.fromWebContents(event.sender)?.isMaximized()),
  );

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

  // معاينة الطباعة: نافذة الطباعة في ويندوز لا تعرض معاينة لبرامج Electron،
  // لذلك نحوّل الصفحات إلى ملف PDF ونفتحه حيث تظهر الصفحات ويمكن طباعتها أو حفظها
  ipcMain.handle("print-preview", async (_event, { html, title }) => {
    const dir = path.join(app.getPath("temp"), "docs-flow-print");
    await mkdir(dir, { recursive: true });
    const stamp = Date.now();
    const htmlPath = path.join(dir, `print-${stamp}.html`);
    const pdfPath = path.join(dir, `${safeName(title)}-${stamp}.pdf`);
    await writeFile(htmlPath, html, "utf8");

    // نافذة مخفية ترسم الصفحات ثم تحوّلها إلى PDF بنفس مقاس الورق المختار (@page)
    const hidden = new BrowserWindow({ show: false });
    try {
      await hidden.loadFile(htmlPath);
      await hidden.webContents.executeJavaScript(
        "document.fonts.ready.then(() => Promise.all([...document.images].map((img) => img.decode ? img.decode().catch(() => {}) : null)))",
      );
      const pdf = await hidden.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });
      await writeFile(pdfPath, pdf);
    } finally {
      hidden.destroy();
    }

    // نفتح الملف في برنامج PDF الافتراضي (Edge غالباً في ويندوز): فيه معاينة الصفحات
    // واختيار الطابعة والحفظ. عارض PDF داخل Electron غير مستقر في ويندوز فلا نستعمله
    const error = await shell.openPath(pdfPath);
    if (error) throw new Error(error);
    return true;
  });

  // ===== ملفات «الأوليات» =====
  // الملفات محفوظة في مجلد البيانات (data/files) باسم رقمها فقط
  const attachmentPath = (id) => {
    if (!/^[A-Za-z0-9_-]+$/.test(String(id))) throw new Error("bad id");
    return path.join(process.env.DOCS_DATA_DIR, "files", String(id));
  };

  // فتح الملف بالبرنامج الافتراضي في ويندوز (Excel، Word، عارض PDF، الصور...)
  // نفتح نسخة باسمها الحقيقي في مجلد مؤقت حتى يعرف ويندوز نوعها، ويبقى الأصل سليماً
  ipcMain.handle("open-attachment", async (_event, { id, fileName }) => {
    const dir = path.join(
      app.getPath("temp"),
      "docs-flow-files",
      `${Date.now()}`,
    );
    await mkdir(dir, { recursive: true });
    const target = path.join(dir, safeName(fileName, "file"));
    await copyFile(attachmentPath(id), target);
    const error = await shell.openPath(target);
    if (error) throw new Error(error);
    return true;
  });

  // تحميل الملف: «حفظ باسم» ثم نسخه (بدون علامة "قادم من الإنترنت")
  ipcMain.handle("save-attachment", async (event, { id, fileName }) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(owner, {
      defaultPath: path.join(
        app.getPath("downloads"),
        safeName(fileName, "file"),
      ),
    });
    if (canceled || !filePath) return null;
    await copyFile(attachmentPath(id), filePath);
    return filePath;
  });

  app.on("window-all-closed", () => app.quit());
}

// اسم ملف صالح في ويندوز
function safeName(name, fallback = "print") {
  const clean = String(name || fallback)
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim();
  // نُبقي امتداد الملف (مثل .xlsx) عند تقصير الاسم الطويل
  const ext = path.extname(clean).slice(0, 12);
  const base = clean
    .slice(0, clean.length - ext.length)
    .slice(0, 80)
    .trim();
  return (base || fallback) + ext;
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
