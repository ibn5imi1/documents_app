// فتح القوائم والقوائم الجانبية بالضغط بدل المرور (hover)
export function initNavClick() {
  // إغلاق عنصر جانبي مع كل ما بداخله من قوائم مفتوحة
  const collapse = (el) => {
    el.classList.remove("open");
    el.querySelectorAll(".has-sub.open").forEach((x) =>
      x.classList.remove("open"),
    );
  };

  const closeAll = (except) => {
    document
      .querySelectorAll(".navbar .nav-item.open")
      .forEach((el) => el !== except && collapse(el));
  };

  document.addEventListener("click", (e) => {
    const item = e.target.closest(".navbar .nav-item");

    // ضغط خارج النافبار: أغلق الكل
    if (!item) return closeAll();

    // عنصر بلا قائمة (صفحة مباشرة)
    if (!item.querySelector(":scope > .dropdown")) return closeAll();

    // ضغط على عنوان قائمة جانبية (الميزان / ميزان المراجعة الشهري)
    const li = e.target.closest("li");
    if (li && li.classList.contains("has-sub")) {
      const willOpen = !li.classList.contains("open");
      li.parentElement
        .querySelectorAll(":scope > .has-sub.open")
        .forEach(collapse);
      if (willOpen) li.classList.add("open");
      return;
    }

    // ضغط على خيار نهائي داخل أي قائمة: أغلق الكل
    if (e.target.closest(".dropdown")) return closeAll();

    // ضغط على عنوان قائمة رئيسية (التقارير ...)
    const willOpen = !item.classList.contains("open");
    closeAll(item);
    item.classList.toggle("open", willOpen);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });
}
