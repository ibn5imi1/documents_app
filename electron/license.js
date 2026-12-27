// الترخيص: تجربة مجانية 14 يوماً تبدأ تلقائياً، ثم مفتاح تفعيل مدى الحياة لكل جهاز.
// كل شيء يعمل بدون إنترنت. القرار هنا (وليس في الواجهة) حتى لا يمكن تجاوزه من الصفحة.
import { createHmac } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { clean, group, makeDeviceId, verifyKey } from "./licenseCodes.js";

export const TRIAL_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

const run = promisify(execFile);
const exec = async (file, args) =>
    (await run(file, args, { windowsHide: true, timeout: 20000 })).stdout;

/* ================== رقم الجهاز ================== */
// رقم ثابت يضعه النظام عند تثبيته: لا يتغير بحذف البرنامج وإعادة تثبيته
export async function readMachineId(platform = process.platform) {
    if (platform === "win32") {
        const key = "HKLM\\SOFTWARE\\Microsoft\\Cryptography";
        const find = (text) =>
            text.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0];
        let id = await exec("reg", [
            "query",
            key,
            "/v",
            "MachineGuid",
            "/reg:64",
        ]).then(find, () => null);
        // بعض أجهزة الشركات تمنع الأمر reg، فنقرأ نفس القيمة بطريقة أخرى
        id ||= await exec("powershell", [
            "-NoProfile",
            "-Command",
            "[Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine','Registry64').OpenSubKey('SOFTWARE\\Microsoft\\Cryptography').GetValue('MachineGuid')",
        ]).then(find, () => null);
        if (!id) throw new Error("MachineGuid not found");
        return id.toLowerCase();
    }
    if (platform === "darwin") {
        const out = await exec("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"]);
        const id = out.match(/"IOPlatformUUID" = "([^"]+)"/)?.[1];
        if (!id) throw new Error("IOPlatformUUID not found");
        return id;
    }
    return (await readFile("/etc/machine-id", "utf8")).trim();
}

/* ================== أماكن حفظ السجل ================== */
export const fileStore = (file) => ({
    read: () => readFile(file, "utf8"),
    async write(text) {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, text);
    },
});

const REG_KEY = "HKCU\\Software\\ibn5imi1\\DocsFlow";
const registryStore = {
    read: async () =>
        (await exec("reg", ["query", REG_KEY, "/v", "State"])).match(
            /REG_SZ\s+(\S+)/,
        )?.[1],
    write: (text) =>
        exec("reg", ["add", REG_KEY, "/v", "State", "/d", text, "/f"]),
};

// نحفظ السجل في أكثر من مكان خارج مجلد البرنامج، فلا يزول بحذف البرنامج
// ولا بحذف مجلد بياناته. يكفي أن يبقى واحد منها.
export function defaultStores(userData, home) {
    const stores = [fileStore(path.join(userData, "license.dat"))];
    if (process.platform === "win32") {
        const shared = process.env.ProgramData || "C:\\ProgramData";
        stores.push(fileStore(path.join(shared, "ibn5imi1", "df-state.dat")));
        stores.push(registryStore);
    } else {
        stores.push(fileStore(path.join(home, ".ibn5imi1", "df-state.dat")));
    }
    return stores;
}

/* ================== السجل ================== */
// السجل موقّع برقم الجهاز: تعديله باليد أو نسخه من جهاز آخر يجعله مرفوضاً
const sign = (body, deviceId) =>
    createHmac("sha256", `docs-flow-state:${deviceId}`)
        .update(body)
        .digest("base64url");

function pack(record, deviceId) {
    const body = Buffer.from(JSON.stringify(record)).toString("base64url");
    return `${body}.${sign(body, deviceId)}`;
}

function unpack(text, deviceId) {
    const [body, mac] = String(text ?? "")
        .trim()
        .split(".");
    if (!mac || mac !== sign(body, deviceId)) return null;
    const record = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return Number.isFinite(record.start) && Number.isFinite(record.seen)
        ? record
        : null;
}

/* ================== الترخيص ================== */
// record: { start: بداية التجربة، seen: آخر وقت شوهد، key: مفتاح التفعيل }
export async function createLicense({
    publicKey,
    stores,
    machineId,
    now = Date.now,
}) {
    const deviceId = makeDeviceId(machineId);

    async function load() {
        const found = (
            await Promise.all(
                stores.map(async (store) => {
                    try {
                        return unpack(await store.read(), deviceId);
                    } catch {
                        return null; // المكان غير موجود بعد أو لا يمكن قراءته
                    }
                }),
            )
        ).filter(Boolean);
        // أقدم بداية وأحدث وقت: حذف بعض النسخ أو إرجاع تاريخ الجهاز لا يفيد
        return {
            start: Math.min(now(), ...found.map((r) => r.start)),
            seen: Math.max(now(), ...found.map((r) => r.seen)),
            key: found.find((r) => verifyKey(r.key, deviceId, publicKey))?.key ?? "",
        };
    }

    async function save(record) {
        const text = pack(record, deviceId);
        const results = await Promise.allSettled(
            stores.map(async (store) => store.write(text)),
        );
        return results.some((r) => r.status === "fulfilled");
    }

    function describe(record) {
        const licensed = Boolean(record.key);
        const left = record.start + TRIAL_DAYS * DAY - record.seen;
        const daysLeft = Math.max(0, Math.ceil(left / DAY));
        return { deviceId, licensed, daysLeft, allowed: licensed || daysLeft > 0 };
    }

    // يقرأ الحالة ويحدّث «آخر وقت شوهد» في كل الأماكن
    async function check() {
        const record = await load();
        await save(record);
        return describe(record);
    }

    async function activate(key) {
        if (!verifyKey(key, deviceId, publicKey)) return { ok: false };
        const record = { ...(await load()), key: group(clean(key), 5) };
        if (!(await save(record))) return { ok: false, error: "save" };
        return { ok: true, status: describe(record) };
    }

    // عملية واحدة في كل مرة، حتى لا يكتب فحص قديم فوق مفتاح حُفظ للتو
    let queue = Promise.resolve();
    const inOrder =
        (task) =>
            (...args) =>
                (queue = queue.catch(() => { }).then(() => task(...args)));

    return { check: inOrder(check), activate: inOrder(activate) };
}
