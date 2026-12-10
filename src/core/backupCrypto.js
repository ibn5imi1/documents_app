// تشفير ملف النسخة الاحتياطية حتى لا يمكن فتحه أو قراءته خارج البرنامج
// الصيغة: [DOCSBAK1 (8)] [نوع القفل (1)] [salt (16)] [iv (12)] [البيانات المضغوطة والمشفرة]
// نوع القفل: 0 = مفتاح البرنامج، 1 = كلمة سر يختارها المستخدم

export const BACKUP_EXT = '.docsbak'

const MAGIC = new TextEncoder().encode('DOCSBAK1')
// مفتاح البرنامج الداخلي: يمنع فتح الملف بأي برنامج آخر
const APP_SECRET = 'DocsFlow::backup::7f3c9a1e-5b2d-4e8f-a6c0-2d9b1e4f8a73'

const LOCK_APP = 0
const LOCK_PASSWORD = 1

async function deriveKey(secret, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, [
        'deriveKey',
    ])
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    )
}

async function pipe(bytes, stream) {
    const out = new Blob([bytes]).stream().pipeThrough(stream)
    return new Uint8Array(await new Response(out).arrayBuffer())
}

// password فارغة = قفل بمفتاح البرنامج فقط
export async function encryptBackup(object, password = '') {
    const lock = password ? LOCK_PASSWORD : LOCK_APP
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const key = await deriveKey(lock === LOCK_PASSWORD ? `${APP_SECRET}::${password}` : APP_SECRET, salt)

    const plain = await pipe(new TextEncoder().encode(JSON.stringify(object)), new CompressionStream('gzip'))
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain))

    const out = new Uint8Array(MAGIC.length + 1 + salt.length + iv.length + cipher.length)
    let i = 0
    out.set(MAGIC, i)
    i += MAGIC.length
    out[i++] = lock
    out.set(salt, i)
    i += salt.length
    out.set(iv, i)
    i += iv.length
    out.set(cipher, i)
    return new Blob([out], { type: 'application/octet-stream' })
}

// هل الملف نسخة مشفرة من هذا البرنامج؟ وهل تحتاج كلمة سر؟
export function inspectBackup(bytes) {
    if (bytes.length < MAGIC.length + 1 + 28) return null
    for (let i = 0; i < MAGIC.length; i++) if (bytes[i] !== MAGIC[i]) return null
    return { needsPassword: bytes[MAGIC.length] === LOCK_PASSWORD }
}

// يرجع الكائن الأصلي، أو يرمي خطأ إذا كانت كلمة السر خاطئة أو الملف تالفاً
export async function decryptBackup(bytes, password = '') {
    let i = MAGIC.length
    const lock = bytes[i++]
    const salt = bytes.slice(i, (i += 16))
    const iv = bytes.slice(i, (i += 12))
    const cipher = bytes.slice(i)

    const key = await deriveKey(lock === LOCK_PASSWORD ? `${APP_SECRET}::${password}` : APP_SECRET, salt)
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher))
    const json = await pipe(plain, new DecompressionStream('gzip'))
    return JSON.parse(new TextDecoder().decode(json))
}
