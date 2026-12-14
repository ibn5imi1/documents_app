import { state, DEPARTMENTS } from "./state.js";
import { getDepartment } from "./settings.js";
import { fileBadge } from "./fileTypes.js";
import { navigate } from "./nav.js";
import { getAwwaliyat, openRow } from "../pages/awwaliyat/awwaliyat.js";

// أعلى القائمة الجانبية: شعار القسم المختار واسمه، ورابط «الأوليات» وآخر ملفاته
// عند اختيار «الكل» يختفي هذا الجزء كله
const RECENT = 5;

export function initDeptSidebar() {
  const box = document.querySelector(".sidebar-dept");
  if (!box) return;
  const img = box.querySelector(".sd-logo img");
  const letter = box.querySelector(".sd-logo-letter");
  const list = box.querySelector(".sd-files");

  function render() {
    const dept = state.dept;
    const isAll = dept === "all" || !(dept in DEPARTMENTS);
    box.classList.toggle("hidden", isAll);
    if (isAll) return;

    const info = getDepartment(dept);
    const logo = info?.logo ?? "";
    img.classList.toggle("hidden", !logo);
    if (logo) img.src = logo;
    else img.removeAttribute("src");
    letter.textContent = logo ? "" : DEPARTMENTS[dept].trim().charAt(0);
    box.querySelector(".sd-name").textContent = DEPARTMENTS[dept];

    const rows = getAwwaliyat(dept);
    box.querySelector(".sd-count").textContent = rows.length || "";

    // آخر الملفات المضافة: الضغط على الملف يفتحه مباشرة
    list.replaceChildren(
      ...rows
        .slice(-RECENT)
        .reverse()
        .map((row) => {
          const li = document.createElement("li");
          li.title = `فتح: ${row.fileName}`;
          const name = document.createElement("span");
          name.className = "sd-file-name";
          name.textContent = row.name;
          li.append(fileBadge(row.fileName, "file-badge sd-badge"), name);
          li.addEventListener("click", () => openRow(row));
          return li;
        }),
    );
    if (rows.length > RECENT) {
      const more = document.createElement("li");
      more.className = "sd-more";
      more.dataset.page = "page-awwaliyat";
      more.textContent = `عرض كل الملفات (${rows.length})`;
      more.addEventListener("click", () => navigate("page-awwaliyat"));
      list.append(more);
    }
  }

  for (const name of [
    "dept-changed",
    "settings-changed",
    "awwaliyat-changed",
    "dept-logo-changed",
    "data-refreshed",
  ]) {
    window.addEventListener(name, render);
  }
  render();
  return render;
}
