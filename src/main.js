import "./style.css";
import "./core/titleBar.js"; // شريط عنوان البرنامج بشكل كروم (نسخة سطح المكتب فقط)
import "./core/lockedSelect.js"; // تحديد ونسخ محتوى الحقول المقفلة بـ Ctrl+A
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
import analyticalStatements from "./pages/registers/analyticalStatements.js"; // الكشوفات التحليلية
// القوائم المالية
import balanceSheet from "./pages/financial/balanceSheet.js";
import currentOpsStatement from "./pages/financial/currentOpsStatement.js";
import currentOpsReport from "./pages/financial/currentOpsReport.js";
import currentOpsCompanies from "./pages/financial/currentOpsCompanies.js";
import equityChanges from "./pages/financial/equityChanges.js";
import cashFlow from "./pages/financial/cashFlow.js";
import addCurrency from "./pages/settings/currencies.js";
import addDepartment from "./pages/settings/departments.js";
import addEntryType from "./pages/settings/entryTypes.js";
import addFiscalYear from "./pages/settings/fiscalYears.js"; // إضافات ← سنة مالية جديدة
import monthlyBalances from "./pages/balance/monthlyBalances.js";
import monthlyTotals from "./pages/balance/monthlyTotals.js";
import trialAnnualBefore from "./pages/balance/annualBeforeClosing.js";
import trialAnnualAfter from "./pages/balance/annualAfterClosing.js";
import addPosition from "./pages/settings/positions.js";
import addFixedSigners from "./pages/settings/fixedSigners.js"; // التواقيع الثابتة في الطباعة
import appSettings from "./pages/settings/appSettings.js"; // صفحة الإعدادات
import awwaliyat from "./pages/awwaliyat/awwaliyat.js"; // «الأوليات»: ملفات كل قسم
import { initDeptSidebar } from "./core/deptSidebar.js";
import { initFiscalYear } from "./core/fiscalYear.js"; // السنة المالية بجانب الجهة المستفيدة // شعار القسم وملفاته في القائمة الجانبية
import {
  checkLogin,
  getDefaultLogin,
  getOrgProfile,
} from "./core/appProfile.js";
import { showNotice } from "./core/confirm.js"; // نافذة «تغيير الجهة المستفيدة»
import { attachPrintButtons } from "./core/printDesigner.js";
import "./core/forgotPassword.js"; // «نسيت كلمة المرور؟» في شاشة الدخول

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
  analyticalStatements,
  balanceSheet,
  currentOpsStatement,
  currentOpsReport,
  currentOpsCompanies,
  equityChanges,
  cashFlow,
  monthlyBalances,
  monthlyTotals,
  trialAnnualBefore,
  trialAnnualAfter,
  addCurrency,
  addDepartment,
  addFiscalYear,
  addEntryType,
  addPosition,
  addFixedSigners,
  appSettings,
  awwaliyat,
];

// خاص للطباعة: يربط كل صفحة بزر الطباعة الخاص بها (إن وُجد)
attachPrintButtons(PAGES);

// حساب الدخول يُدار من صفحة «الإعدادات» (الافتراضي: admin / admin)
const pageMap = {};
let currentPageId = "page-home";

/* ================== بناء الصفحات ================== */
const content = $("#content");
for (const page of PAGES) {
  pageMap[page.id] = page;
  content.appendChild(page.el);
}

initNavClick(); // القوائم تُفتح بالضغط
initDeptSidebar(); // شعار القسم و«الأوليات» أعلى القائمة الجانبية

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
  if (id === "page-home") renderHome(document.getElementById("page-home"));
  document.body.classList.toggle("is-home", id === "page-home");
  // تمييز الصفحة المفتوحة في القائمة الجانبية
  document
    .querySelectorAll("#sidebar [data-page]")
    .forEach((el) => el.classList.toggle("active", el.dataset.page === id));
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
  window.dispatchEvent(new Event("dept-changed"));
  // نفس نافذة «تغيير السنة المالية»: البيانات تظهر بحركة ناعمة ثم تنبيه بالجهة المختارة
  const content = document.getElementById("content");
  if (content) {
    content.classList.remove("year-fade");
    void content.offsetWidth; // إعادة تشغيل الحركة
    content.classList.add("year-fade");
  }
  showNotice(
    "تغيير الجهة المستفيدة",
    "أنت الآن في هذه الجهة المستفيدة",
    DEPARTMENTS[state.dept] ?? DEPARTMENTS.all,
  );
  // «الأوليات» خاصة بكل قسم: عند اختيار «الكل» نرجع للصفحة الرئيسية
  if (state.dept === "all" && currentPageId === "page-awwaliyat") {
    return showPage("page-home");
  }
  pageMap[currentPageId]?.render();
});

// عند إضافة قسم أو حذفه (أو أي إضافة): نحدّث القائمة والصفحة المفتوحة
window.addEventListener("settings-changed", () => {
  fillDeptSelect();
  if (state.dept === "all" && currentPageId === "page-awwaliyat") {
    return showPage("page-home");
  }
  pageMap[currentPageId]?.render();
});

/* ================== السنة المالية ================== */
// عند تغيير السنة: نماذج جديدة (ترقيم السنة المختارة) ونحدّث الصفحة المفتوحة
initFiscalYear($("#year-select"), () => {
  PAGES.forEach((p) => p.reset?.());
  pageMap[currentPageId]?.render();
});

/* ================== شعار واسم المؤسسة ================== */
// يظهران في الشريط العلوي وشاشة الدخول، ويتحدثان عند الحفظ من صفحة الإعدادات
function applyBrand() {
  const { orgName, logo } = getOrgProfile();
  document.querySelectorAll(".nav-brand, .login-brand").forEach((box) => {
    box.classList.toggle("hidden", !orgName && !logo);
    box.querySelector(".org-name").textContent = orgName;
    const img = box.querySelector(".org-logo");
    img.classList.toggle("hidden", !logo);
    if (logo) img.src = logo;
    else img.removeAttribute("src");
  });
  document.title = orgName ? `${orgName} - تنظيم مستندات` : "تنظيم مستندات";
}
applyBrand();
window.addEventListener("profile-changed", applyBrand);
window.addEventListener("data-refreshed", applyBrand);

/* ================== بيانات الدخول الأولى ================== */
// تظهر فوق صندوق الدخول ما دام الحساب هو الافتراضي، وتختفي بعد تغيير
// اسم المستخدم أو كلمة المرور من «الإعدادات»
async function applyLoginWelcome() {
  const login = await getDefaultLogin();
  $("#login-welcome").classList.toggle("hidden", !login);
  $("#login-welcome-user").textContent = login?.username ?? "";
  $("#login-welcome-pass").textContent = login?.password ?? "";
}
applyLoginWelcome();
window.addEventListener("account-changed", applyLoginWelcome);
window.addEventListener("data-refreshed", applyLoginWelcome);

/* ================== تسجيل الدخول والخروج ================== */
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = $("#username").value.trim();
  const password = $("#password").value;

  const user = await checkLogin(username, password);
  $("#login-error").classList.remove("ok");
  if (!user) {
    $("#login-error").textContent = "اسم المستخدم أو كلمة المرور غير صحيحة";
    return;
  }

  $("#login-error").textContent = "";
  state.user = { username: user.username, name: user.name };
  state.dept = deptSelect.value;
  window.dispatchEvent(new Event("dept-changed"));
  PAGES.forEach((p) => p.reset?.()); // نماذج نظيفة باسم المحاسب الحالي
  showScreen("main-layout");
  showPage("page-home"); // الصفحة البيضاء أولاً
});

$("#btn-logout").addEventListener("click", () => {
  $("#password").value = "";
  state.user = null;
  PAGES.forEach((p) => p.reset?.()); // تفريغ أي مستند غير محفوظ
  applyLoginWelcome();
  showScreen("screen-login");
});
