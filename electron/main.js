// نقطة تشغيل تطبيق Electron
// تشغّل الخادم المحلي (server/server.js) ثم تفتح نافذة البرنامج عليه
import { app, BrowserWindow, shell } from 'electron'
import path from 'node:path'

const PORT = 3000
const URL = `http://127.0.0.1:${PORT}`

// نسخة واحدة فقط من البرنامج (حتى لا يتعارض الخادم على نفس المنفذ)
if (!app.requestSingleInstanceLock()) {
    app.quit()
} else {
    let win = null

    app.on('second-instance', () => {
        if (win) {
            if (win.isMinimized()) win.restore()
            win.focus()
        }
    })

    app.whenReady().then(async () => {
        // البيانات تُحفظ في مجلد المستخدم، لأن ملفات البرنامج المثبَّت للقراءة فقط
        process.env.DOCS_DATA_DIR = path.join(app.getPath('userData'), 'data')
        await import('../server/server.js')

        win = new BrowserWindow({
            width: 1280,
            height: 800,
            autoHideMenuBar: true,
            webPreferences: { contextIsolation: true },
        })

        // الروابط الخارجية تُفتح في المتصفح وليس داخل البرنامج
        win.webContents.setWindowOpenHandler(({ url }) => {
            if (!url.startsWith(URL)) {
                shell.openExternal(url)
                return { action: 'deny' }
            }
            return { action: 'allow' }
        })

        await loadWhenReady(win)
    })

    app.on('window-all-closed', () => app.quit())
}

// ننتظر قليلاً حتى يبدأ الخادم ثم نفتح الصفحة
async function loadWhenReady(win, tries = 50) {
    for (let i = 0; i < tries; i++) {
        try {
            await win.loadURL(URL)
            return
        } catch {
            await new Promise((r) => setTimeout(r, 200))
        }
    }
}
