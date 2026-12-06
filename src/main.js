import "./style.css";
import { state, DEPARTMENTS } from "./core/state.js";
import { $ } from "./core/utils.js";
import { setNavigator } from "./core/nav.js";
import "./core/settings.js"; // يحمّل العملات والأقسام وأنواع القيد المضافة قبل بناء الصفحات

import "./core/dropdown.js"; // يحوّل كل القوائم المنسدلة إلى التصميم الموحد
import { initNavClick } from "./core/navClick.js"; // فتح القوائم بالضغط
import { renderHome } from "./core/homeSplash.js"; // الصفحة البيضاء عند الدخول
// ===== صفحات النافبار: كل صفحة في ملفها =====
import accounts from "./pages/guide/accounts.js";
import costCenters from "./pages/guide/costcenters.js";
import payment from "./pages/documents/payment.js";
import journal from "./pages/documents/journal.js";
import receipt from "./pages/documents/receipt.js";
import paymentReport from "./pages/reports/paymentReport.js";
import journalReport from "./pages/reports/journalReport.js";
import receiptReport from "./pages/reports/receiptReport.js";
import generalJournal from "./pages/registers/generalJournal.js";
import generalLedger from "./pages/registers/generalLedger.js";
import addCurrency from "./pages/settings/currencies.js";
import addDepartment from "./pages/settings/departments.js";
import addEntryType from "./pages/settings/entryTypes.js";
import monthlyBalances from "./pages/balance/monthlyBalances.js";
import monthlyTotals from "./pages/balance/monthlyTotals.js";
import trialAnnualBefore from "./pages/balance/annualBeforeClosing.js";
import trialAnnualAfter from "./pages/balance/annualAfterClosing.js";
import addPosition from './pages/settings/positions.js'
import { attachPrintButtons } from "./core/printDesigner.js";

const PAGES = [
  accounts,
  costCenters,
  payment,
  journal,
  receipt,
  paymentReport,
  journalReport,
  receiptReport,
  generalJournal,
  generalLedger,
  monthlyBalances,
  monthlyTotals,
  trialAnnualBefore,
  trialAnnualAfter,
  addCurrency,
  addDepartment,
  addEntryType,
  addPosition,
];

// خاص للطباعة: يربط كل صفحة بزر الطباعة الخاص بها (إن وُجد)
attachPrintButtons(PAGES);

// ===== مؤقت للتجربة، لاحقاً يُستبدل بقاعدة البيانات =====
// name = اسم المحاسب الذي يظهر مسبقاً في المستندات
const USERS = [{ username: "admin", password: "1234", name: "المدير" }];

const pageMap = {};
let currentPageId = "page-home";

/* ================== بناء الصفحات ================== */
const content = $("#content");
for (const page of PAGES) {
  pageMap[page.id] = page;
  content.appendChild(page.el);
}

initNavClick(); // القوائم تُفتح بالضغط

/* ================== التنقل ================== */
function showScreen(id) {
  document
    .querySelectorAll(".screen")
    .forEach((s) => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
  if (id === "screen-login") document.body.classList.remove("is-home");
}

function showPage(id) {
  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
  if (id === 'page-home') renderHome(document.getElementById('page-home'))
  document.body.classList.toggle("is-home", id === "page-home");
  currentPageId = id;
  pageMap[id]?.render();
}

setNavigator(showPage); // ليتمكن أي ملف من الانتقال لصفحة أخرى

// عند العودة للنافذة بعد تعديل من متصفح آخر: نحدّث الصفحة المفتوحة
window.addEventListener("data-refreshed", () =>
  pageMap[currentPageId]?.render(),
);

document.querySelectorAll("[data-page]").forEach((item) => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

/* ================== قائمة الأقسام ================== */
const deptSelect = $("#dept-select");

// الأقسام تأتي من «إضافات ← قسم جديد» (و«الكل» أساسي)
function fillDeptSelect() {
  deptSelect.replaceChildren();
  for (const [key, label] of Object.entries(DEPARTMENTS)) {
    deptSelect.append(new Option(label, key));
  }
  deptSelect.value = state.dept in DEPARTMENTS ? state.dept : "all";
}
fillDeptSelect();

deptSelect.addEventListener("change", () => {
  state.dept = deptSelect.value;
  pageMap[currentPageId]?.render();
});

// عند إضافة قسم أو حذفه (أو أي إضافة): نحدّث القائمة والصفحة المفتوحة
window.addEventListener("settings-changed", () => {
  fillDeptSelect();
  pageMap[currentPageId]?.render();
});

/* ================== تسجيل الدخول والخروج ================== */
$("#login-form").addEventListener("submit", (e) => {
  e.preventDefault();

  const username = $("#username").value.trim();
  const password = $("#password").value;

  const user = USERS.find(
    (u) => u.username === username && u.password === password,
  );
  if (!user) {
    $("#login-error").textContent = "اسم المستخدم أو كلمة المرور غير صحيحة";
    return;
  }

  $("#login-error").textContent = "";
  state.user = { username: user.username, name: user.name };
  state.dept = deptSelect.value;
  PAGES.forEach((p) => p.reset?.()); // نماذج نظيفة باسم المحاسب الحالي
  showScreen("main-layout");
  showPage("page-home"); // الصفحة البيضاء أولاً
});

$("#btn-logout").addEventListener("click", () => {
  $("#password").value = "";
  state.user = null;
  PAGES.forEach((p) => p.reset?.()); // تفريغ أي مستند غير محفوظ
  showScreen("screen-login");
});
