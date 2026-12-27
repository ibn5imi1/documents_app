// شاشة التفعيل: تعرض رقم الجهاز وتستقبل المفتاح (التحقق نفسه في license.js)
const $ = (id) => document.getElementById(id);
const { license, window: win } = window.desktopApp;

function say(text, ok = false) {
    $("message").textContent = text;
    $("message").classList.toggle("ok", ok);
}

$("close").addEventListener("click", () => win.close());

$("copy").addEventListener("click", async () => {
    await license.copyDeviceId();
    say("نُسخ رقم الجهاز.", true);
});

$("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const key = $("key").value.trim();
    if (!key) return say("الصق مفتاح التفعيل أولاً.");
    $("activate").disabled = true;
    const result = await license.activate(key);
    if (result.ok) return say("تم التفعيل، شكراً لك.", true);
    $("activate").disabled = false;
    say(
        result.error === "save"
            ? "المفتاح صحيح، لكن تعذّر حفظه على هذا الجهاز."
            : "المفتاح غير صحيح لهذا الجهاز. تأكد من نسخه كاملاً.",
    );
});

license.status().then((status) => {
    $("contact").textContent = status.contact;
    if (status.error) {
        $("title").textContent = "تعذّرت قراءة رقم الجهاز";
        $("lead").textContent =
            "أعد تشغيل الجهاز ثم افتح البرنامج. بياناتك محفوظة ولم تتأثر.";
        $("form").hidden = true;
        return;
    }
    $("device").textContent = status.deviceId;
    if (status.allowed) {
        $("lead").textContent =
            `باقي ${status.daysLeft} من 14 يوماً في التجربة المجانية. التفعيل دفعة واحدة مدى الحياة.`;
    } else {
        $("title").textContent = "انتهت الفترة التجريبية";
        $("lead").textContent =
            "فعّل البرنامج بدفعة واحدة مدى الحياة للمتابعة. بياناتك محفوظة وستظهر كما هي بعد التفعيل.";
    }
});
