// شاشة التفعيل: تعرض رقم الجهاز وتستقبل المفتاح (التحقق نفسه في license.js)
const $ = (id) => document.getElementById(id);
const { license, window: win } = window.desktopApp;

const ERRORS = {
    save: "المفتاح صحيح، لكن تعذّر حفظه على هذا الجهاز.",
    revoked: "أُلغي ترخيص هذا الجهاز. تواصل معنا لإعادة تفعيله.",
};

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
    say("جارٍ التحقق من المفتاح...", true);
    const result = await license.activate(key);
    if (result.ok) return say("تم التفعيل، شكراً لك.", true);
    $("activate").disabled = false;
    say(
        ERRORS[result.error] ?? "المفتاح غير صحيح لهذا الجهاز. تأكد من نسخه كاملاً.",
    );
});

// بعد إعادة التفعيل من صاحب البرنامج
$("refresh").addEventListener("click", async () => {
    $("refresh").disabled = true;
    say("جارٍ التحقق...", true);
    const status = await license.refresh();
    $("refresh").disabled = false;
    if (status?.allowed) return say("أُعيد التفعيل، شكراً لك.", true);
    if (!status?.online)
        return say("تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة.");
    if (status.revoked)
        return say(
            "الترخيص ما زال ملغى. إذا أُعيد تفعيله الآن فأعد المحاولة بعد دقيقة.",
        );
    location.reload(); // لم يعد ملغى لكنه يحتاج إلى مفتاح
});

license.status().then((status) => {
    $("phone").textContent = status.contact.phone;
    $("email").textContent = status.contact.email;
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
    } else if (status.revoked) {
        $("title").textContent = "أُلغي ترخيص هذا الجهاز";
        $("lead").textContent =
            "تواصل معنا لإعادة التفعيل. بعدها يُفتح البرنامج وحده خلال دقائق والجهاز متصل بالإنترنت. بياناتك محفوظة ولم تتأثر.";
        $("keyPart").hidden = true;
        $("refresh").hidden = false;
    } else {
        $("title").textContent = "انتهت الفترة التجريبية";
        $("lead").textContent =
            "فعّل البرنامج بدفعة واحدة مدى الحياة للمتابعة. بياناتك محفوظة وستظهر كما هي بعد التفعيل.";
    }
});
