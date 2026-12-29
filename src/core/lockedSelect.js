// الحقول المقفلة (disabled) لا تأخذ التركيز، فكان Ctrl+A بعد الضغط عليها يحدد الصفحة كلها.
// هنا يحدد محتوى الحقل المقفل الذي ضغط عليه المستخدم فقط، حتى يستطيع نسخه
let lastLocked = null;

document.addEventListener(
  "pointerdown",
  (e) => {
    lastLocked =
      e.target.closest?.("input:disabled, textarea:disabled") ?? null;
  },
  true,
);

// يرجع true إذا حُدد حقل مقفل
function selectLockedField() {
  const active = document.activeElement;
  if (active && active !== document.body && active.matches("input, textarea"))
    return false; // المستخدم داخل حقل عادي: تحديده المعتاد
  if (!lastLocked?.isConnected || !lastLocked.disabled) return false;
  selectDisabled(lastLocked);
  return true;
}

// المتصفح لا يحدد حقلاً مقفلاً مباشرة: نفتحه للقراءة فقط لحظة التحديد ثم نعيد قفله.
// نوقف أحداث التركيز أثناء ذلك حتى لا يتغيّر تنسيق المبلغ (الفواصل)
function selectDisabled(field) {
  const stop = (e) => e.stopImmediatePropagation();
  const events = ["focus", "focusin", "blur", "focusout"];
  const wasReadOnly = field.readOnly;
  events.forEach((name) => window.addEventListener(name, stop, true));
  try {
    field.readOnly = true;
    field.disabled = false;
    field.focus({ preventScroll: true });
    field.select();
  } finally {
    field.disabled = true;
    field.readOnly = wasReadOnly;
    events.forEach((name) => window.removeEventListener(name, stop, true));
  }
}

// تستعملها «تحديد الكل» في قائمة الزر الأيمن (electron/contextMenu.js)
window.selectLockedField = selectLockedField;

document.addEventListener("keydown", (e) => {
  // e.code حتى يعمل الاختصار مع لوحة المفاتيح العربية أيضاً
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyA") {
    if (selectLockedField()) e.preventDefault();
  }
});
