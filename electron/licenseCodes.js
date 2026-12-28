// ترميز «رقم الجهاز» و«مفتاح التفعيل»
// ملاحظة: أداة التراخيص (license-tool.mjs) فيها نفس الترميز، فلا تغيّر أحدهما وحده
import { createHash, createPublicKey, verify } from "node:crypto";

// حروف وأرقام لا تتشابه (بدون I و L و O و U)
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEY_BYTES = 64; // طول توقيع Ed25519

export function encode(bytes) {
    let out = "";
    let bits = 0;
    let value = 0;
    for (const byte of bytes) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
        value &= (1 << bits) - 1;
    }
    if (bits) out += ALPHABET[(value << (5 - bits)) & 31];
    return out;
}

export function decode(text) {
    const out = [];
    let bits = 0;
    let value = 0;
    for (const ch of text) {
        value = (value << 5) | ALPHABET.indexOf(ch);
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
        value &= (1 << bits) - 1;
    }
    return Buffer.from(out);
}

// يحذف المسافات والشرطات وما يضيفه واتساب، ويصحح الحروف المتشابهة
export function clean(text) {
    return String(text ?? "")
        .toUpperCase()
        .replace(/O/g, "0")
        .replace(/[IL]/g, "1")
        .replace(/[^0-9A-HJKMNP-TV-Z]/g, "");
}

export const group = (text, size) =>
    text.match(new RegExp(`.{1,${size}}`, "g")).join("-");

const sha256 = (text) => createHash("sha256").update(text).digest();

// 15 خانة من بصمة الجهاز + خانة تحقق تكشف الخطأ في الكتابة
export function makeDeviceId(machineId) {
    const body = encode(sha256(`docs-flow-device:${machineId}`)).slice(0, 15);
    return group(body + encode(sha256(body))[0], 4);
}

const importPublicKey = (publicKey) =>
    createPublicKey({
        key: Buffer.from(publicKey, "base64"),
        format: "der",
        type: "spki",
    });

// هل المفتاح صادر من صاحب البرنامج لهذا الجهاز بالذات؟
export function verifyKey(key, deviceId, publicKey) {
    const signature = decode(clean(key));
    if (!publicKey || signature.length !== KEY_BYTES) return false;
    try {
        const message = Buffer.from(`docs-flow-lifetime:${clean(deviceId)}`);
        return verify(null, message, importPublicKey(publicKey), signature);
    } catch {
        return false;
    }
}

// قائمة التراخيص الملغاة: { issued: وقت الإصدار، revoked: [أرقام الأجهزة] }
// القائمة موقّعة مثل المفاتيح، فلا يستطيع أحد غير صاحب البرنامج إلغاء ترخيص
export function readRevokedList(text, publicKey) {
    const found = String(text ?? "").match(/([\w-]{20,})\.([\w-]{86})(?![\w-])/);
    if (!publicKey || !found) return null;
    try {
        const message = Buffer.from(`docs-flow-revoked:${found[1]}`);
        const signature = Buffer.from(found[2], "base64url");
        if (!verify(null, message, importPublicKey(publicKey), signature))
            return null;
        const list = JSON.parse(Buffer.from(found[1], "base64url").toString());
        return Number.isFinite(list.issued) && Array.isArray(list.revoked)
            ? list
            : null;
    } catch {
        return null;
    }
}
