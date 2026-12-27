// يعمل قبل بناء المثبّت: يمنع إصدار نسخة لا يمكن تفعيلها
import { createPublicKey } from "node:crypto";
import { LICENSE_PUBLIC_KEY } from "../electron/licenseConfig.js";

try {
    const key = createPublicKey({
        key: Buffer.from(LICENSE_PUBLIC_KEY, "base64"),
        format: "der",
        type: "spki",
    });
    if (key.asymmetricKeyType !== "ed25519") throw new Error("wrong key type");
} catch {
    console.error(
        "\nBUILD STOPPED: electron/licenseConfig.js has no valid license key." +
        "\nRun license-tool, download licenseConfig.js, and put it in the electron folder." +
        "\n\nتوقف البناء: شغّل أداة التراخيص، ونزّل منها الملف licenseConfig.js، وضعه في مجلد electron ثم أعد المحاولة.\n",
    );
    process.exit(1);
}
