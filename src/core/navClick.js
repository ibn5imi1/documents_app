// القائمة الجانبية: تفتح من زر اليمين، وتُغلق بالضغط خارجها أو بزر ✕ أو Esc
// وداخلها: القوائم والقوائم الفرعية تنفتح وتنطوي بالضغط (أكورديون)
export function initNavClick() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("btn-sidebar");

  // إغلاق عنصر مع كل ما بداخله من قوائم مفتوحة
  const collapse = (el) => {
    el.classList.remove("open");
    el.querySelectorAll(".open").forEach((x) => x.classList.remove("open"));
  };

  const closeAll = (except) => {
    sidebar
      .querySelectorAll(".nav-item.open")
      .forEach((el) => el !== except && collapse(el));
  };

  // نضع نص كل عنصر داخل span حتى يكون خط الهوفر بعرض الكلمة فقط
  sidebar
    .querySelectorAll(".nav-link, .sub-label, li[data-page]")
    .forEach((el) => {
      [...el.childNodes]
        .filter((n) => n.nodeType === 3 && n.textContent.trim())
        .forEach((n) => {
          const span = document.createElement("span");
          span.className = "nav-text";
          span.textContent = n.textContent.trim();
          n.replaceWith(span);
        });
    });

  const isOpen = () => document.body.classList.contains("sidebar-open");

  const setOpen = (open) => {
    document.body.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    sidebar.setAttribute("aria-hidden", String(!open));
    if (!open) closeAll();
  };

  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(!isOpen());
  });

  document
    .getElementById("btn-sidebar-close")
    .addEventListener("click", () => setOpen(false));

  // ضغط في أي مكان خارج القائمة الجانبية: تُغلق
  document.addEventListener("click", (e) => {
    if (isOpen() && !sidebar.contains(e.target)) setOpen(false);
  });

  // الضغط داخل القائمة الجانبية
  sidebar.addEventListener("click", (e) => {
    // خيار يفتح صفحة: ننتقل (main.js) ثم نغلق القائمة
    if (e.target.closest("[data-page]")) return setOpen(false);

    // عنوان قائمة فرعية (الميزان / ميزان المراجعة الشهري)
    const li = e.target.closest("li");
    if (li && li.classList.contains("has-sub")) {
      const willOpen = !li.classList.contains("open");
      li.parentElement
        .querySelectorAll(":scope > .has-sub.open")
        .forEach(collapse);
      if (willOpen) li.classList.add("open");
      return;
    }

    // عنوان قائمة رئيسية (الدليل، مستندات ...)
    const item = e.target.closest(".nav-item");
    if (item && e.target.closest(".nav-link")) {
      const willOpen = !item.classList.contains("open");
      closeAll(item);
      item.classList.toggle("open", willOpen);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) setOpen(false);
  });

  // عند الخروج من البرنامج تُغلق القائمة
  document
    .getElementById("btn-logout")
    ?.addEventListener("click", () => setOpen(false));
}
