let dialog = null;

// يعرض نافذة تأكيد حذف، ويرجع true إذا ضغط المستخدم "تأكيد الحذف"
export function confirmDelete(text) {
  return new Promise((resolve) => {
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.className = "confirm-dialog";
      dialog.innerHTML = `
        <h3>تأكيد الحذف</h3>
        <p class="confirm-text"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-danger btn-yes">تأكيد الحذف</button>
          <button type="button" class="btn btn-light btn-no">إلغاء</button>
        </div>
      `;
      document.body.appendChild(dialog);
    }

    if (dialog.open) dialog.close();

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      resolve(value);
    };

    dialog.querySelector(".confirm-text").textContent = text;
    dialog.querySelector(".btn-yes").onclick = () => finish(true);
    dialog.querySelector(".btn-no").onclick = () => finish(false);
    dialog.onclose = () => finish(false); // الإغلاق بزر Esc
    dialog.showModal();
  });
}

// نافذة تنبيه بحركة ناعمة، والنص والأزرار في المنتصف.
// big = نص كبير اختياري (مثل رقم السنة)، items = قائمة نقاط اختيارية.
// cancelText: إذا أُعطي تظهر نافذة تأكيد بزرين، وترجع true عند «موافق» و false عند الإلغاء.
// warn: عنوان بلون التحذير
let notice = null;
export function showDialog({
  title,
  text = "",
  big = "",
  items = [],
  okText = "حسناً",
  cancelText = "",
  warn = false,
}) {
  return new Promise((resolve) => {
    if (!notice) {
      notice = document.createElement("dialog");
      notice.className = "notice-dialog";
      notice.innerHTML = `
        <h3 class="notice-title"></h3>
        <p class="notice-big"></p>
        <p class="notice-text"></p>
        <ul class="notice-items"></ul>
        <div class="notice-actions">
          <button type="button" class="btn btn-primary btn-ok"></button>
          <button type="button" class="btn btn-light btn-cancel"></button>
        </div>
      `;
      document.body.appendChild(notice);
    }
    notice.classList.remove("closing");
    if (notice.open) notice.close();
    notice.classList.toggle("warn", warn);
    notice.querySelector(".notice-title").textContent = title;
    notice.querySelector(".notice-big").textContent = big;
    notice.querySelector(".notice-big").hidden = !big;
    notice.querySelector(".notice-text").textContent = text;
    notice.querySelector(".notice-text").hidden = !text;
    const list = notice.querySelector(".notice-items");
    list.replaceChildren(
      ...items.map((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        return li;
      }),
    );
    list.hidden = !items.length;
    const ok = notice.querySelector(".btn-ok");
    const cancel = notice.querySelector(".btn-cancel");
    ok.textContent = okText;
    ok.className = `btn ${warn && cancelText ? "btn-danger" : "btn-primary"} btn-ok`;
    cancel.textContent = cancelText;
    cancel.hidden = !cancelText;

    // الإغلاق بحركة: نشغّل حركة الاختفاء ثم نغلق النافذة
    let closing = false;
    const close = (value) => {
      if (closing) return;
      closing = true;
      notice.classList.add("closing");
      setTimeout(() => {
        notice.classList.remove("closing");
        notice.close();
        resolve(value);
      }, 200);
    };
    ok.onclick = () => close(true);
    cancel.onclick = () => close(false);
    notice.oncancel = (e) => {
      e.preventDefault(); // زر Esc: إلغاء بنفس حركة الإغلاق
      close(false);
    };
    notice.showModal();
    (cancelText ? cancel : ok).focus();
  });
}

// نافذة تنبيه بزر «حسناً» فقط (مثل: تغيير السنة المالية)
export const showNotice = (title, text, big = "") =>
  showDialog({ title, text, big });
