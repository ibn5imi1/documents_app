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

// نافذة تنبيه بزر «حسناً» فقط (مثل: تغيير السنة المالية).
// تظهر وتختفي بحركة ناعمة، والنص والزر في المنتصف. big = نص كبير اختياري (مثل رقم السنة)
let notice = null;
export function showNotice(title, text, big = "") {
  return new Promise((resolve) => {
    if (!notice) {
      notice = document.createElement("dialog");
      notice.className = "notice-dialog";
      notice.innerHTML = `
        <h3 class="notice-title"></h3>
        <p class="notice-big"></p>
        <p class="notice-text"></p>
        <div class="notice-actions">
          <button type="button" class="btn btn-primary btn-ok">حسناً</button>
        </div>
      `;
      document.body.appendChild(notice);
    }
    notice.classList.remove("closing");
    if (notice.open) notice.close();
    notice.querySelector(".notice-title").textContent = title;
    notice.querySelector(".notice-big").textContent = big;
    notice.querySelector(".notice-big").hidden = !big;
    notice.querySelector(".notice-text").textContent = text;

    // الإغلاق بحركة: نشغّل حركة الاختفاء ثم نغلق النافذة
    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      notice.classList.add("closing");
      setTimeout(() => {
        notice.classList.remove("closing");
        notice.close();
        resolve();
      }, 200);
    };
    notice.querySelector(".btn-ok").onclick = close;
    notice.oncancel = (e) => {
      e.preventDefault(); // زر Esc: نفس حركة الإغلاق
      close();
    };
    notice.showModal();
    notice.querySelector(".btn-ok").focus();
  });
}
