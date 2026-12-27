// شريط العنوان العلوي للبرنامج (نسخة سطح المكتب فقط) بشكل يشبه Google Chrome:
// شعار + اسم البرنامج، وأزرار تصغير / تكبير أو استعادة / إغلاق.
// في الموقع (المتصفح) لا يظهر شيء، لأن window.desktopApp غير موجود هناك.
import logoUrl from "../assets/logo.png";

const ICONS = {
  minimize: `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5.5h10" /></svg>`,
  maximize: `<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="0.5" y="0.5" width="9" height="9" rx="1" /></svg>`,
  restore: `<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="0.5" y="2.5" width="7" height="7" rx="1" /><path d="M2.5 2.5V1.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1" /></svg>`,
  close: `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0.5 0.5l9 9M9.5 0.5l-9 9" /></svg>`,
};

function initTitleBar() {
  const win = window.desktopApp?.window;
  if (!win) return;

  const bar = document.createElement("header");
  bar.className = "app-titlebar";
  bar.innerHTML = `
    <div class="tb-brand">
      <img src="${logoUrl}" alt="" />
      <span class="tb-title">DOCS FLOW</span>
      <button type="button" class="tb-trial" hidden></button>
    </div>
    <div class="tb-controls">
      <button type="button" class="tb-btn" data-act="minimize" title="تصغير">${ICONS.minimize}</button>
      <button type="button" class="tb-btn" data-act="maximize" title="تكبير">${ICONS.maximize}</button>
      <button type="button" class="tb-btn tb-close" data-act="close" title="إغلاق">${ICONS.close}</button>
    </div>
  `;
  document.body.prepend(bar);
  document.documentElement.classList.add("has-titlebar");

  const maxBtn = bar.querySelector('[data-act="maximize"]');
  const setMaximized = (maximized) => {
    document.documentElement.classList.toggle("win-maximized", maximized);
    maxBtn.innerHTML = maximized ? ICONS.restore : ICONS.maximize;
    maxBtn.title = maximized ? "استعادة" : "تكبير";
  };

  bar.addEventListener("click", (e) => {
    const act = e.target.closest(".tb-btn")?.dataset.act;
    if (act === "minimize") win.minimize();
    else if (act === "maximize") win.toggleMaximize();
    else if (act === "close") win.close();
  });

  win.onStateChange(({ maximized }) => setMaximized(maximized));
  win.isMaximized().then(setMaximized);
  initTrialBadge(bar.querySelector(".tb-trial"));
}

// أثناء التجربة المجانية: زر يعرض الأيام الباقية ويفتح نافذة التفعيل
async function initTrialBadge(badge) {
  const license = window.desktopApp.license;
  if (!license) return;
  badge.addEventListener("click", () => license.openActivation());
  license.onActivated(() => (badge.hidden = true));

  const { licensed, daysLeft } = await license.status();
  if (licensed) return;
  badge.textContent = `نسخة تجريبية، الأيام الباقية: ${daysLeft} (تفعيل)`;
  badge.hidden = false;
}

initTitleBar();
