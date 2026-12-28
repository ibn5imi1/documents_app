// يعمل قبل بناء المثبّت: يمنع إصدار نسخة لا يمكن تفعيلها
import { createPublicKey } from "node:crypto";
import * as config from "../electron/licenseConfig.js";

try {
    const key = createPublicKey({
        key: Buffer.from(config.LICENSE_PUBLIC_KEY ?? "", "base64"),
        format: "der",
        type: "spki",
    });
    if (key.asymmetricKeyType !== "ed25519") throw new Error("wrong key type");
    // بدون رابط قائمة الإلغاء لا يمكن إلغاء ترخيص أي زبون يثبّت هذه النسخة
    if (!config.LICENSE_REVOKE_URLS?.length) throw new Error("no revoke url");
} catch {
    console.error(
        "\nBUILD STOPPED: electron/licenseConfig.js is missing the license key or the revoke link." +
        "\nRun license-tool, download licenseConfig.js, and put it in the electron folder." +
        "\n\nتوقف البناء: شغّل أداة التراخيص، وأكمل الإعداد فيها، ونزّل منها الملف licenseConfig.js، وضعه في مجلد electron ثم أعد المحاولة.\n",
    );
    process.exit(1);
}
