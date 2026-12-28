import { loadRows, saveRows } from "./storage.js";

// بيانات المؤسسة (الاسم والشعار) وحساب الدخول، وتُحفظ مثل بقية البيانات
const PROFILE_STORE = "app-profile"; // [{ orgName, logo }]
const USERS_STORE = "app-users"; // [{ username, name, salt, hash }]

// الحساب الافتراضي قبل أن يغيّره المستخدم من صفحة الإعدادات
const DEFAULT_USER = { username: "admin", password: "admin", name: "المدير" };

/* ================== المؤسسة ================== */
export function getOrgProfile() {
  const row = loadRows(PROFILE_STORE, "all")[0] ?? {};
  return { orgName: row.orgName ?? "", logo: row.logo ?? "" };
}

export function saveOrgProfile({ orgName, logo }) {
  const clean = String(orgName ?? "")
    .replace(/\s+/g, " ")
    .trim();
  saveRows(PROFILE_STORE, "all", [{ orgName: clean, logo: logo ?? "" }]);
  window.dispatchEvent(new Event("profile-changed"));
}

// الشعار يُصغَّر قبل حفظه حتى لا يكبر ملف البيانات
export function readLogo(file, maxSide = 400) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/"))
      return reject(new Error("not an image"));
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * k));
        canvas.height = Math.max(1, Math.round(img.height * k));
        canvas
          .getContext("2d")
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ================== حساب الدخول ================== */
// كلمة المرور لا تُحفظ كما هي، بل بصمة (hash) منها
async function hashPassword(password, salt) {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  if (!crypto?.subtle) return `plain:${password}`; // احتياط لمتصفح قديم جداً
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const newSalt = () =>
  Math.random().toString(36).slice(2) + Date.now().toString(36);

function getStoredUser() {
  return loadRows(USERS_STORE, "all")[0] ?? null;
}

// اسم المستخدم والاسم الظاهر في المستندات للحساب الحالي
export function getAccount() {
  const user = getStoredUser();
  return user
    ? { username: user.username, name: user.name }
    : { username: DEFAULT_USER.username, name: DEFAULT_USER.name };
}

async function passwordMatches(password) {
  const user = getStoredUser();
  if (!user) return password === DEFAULT_USER.password;
  return (await hashPassword(password, user.salt)) === user.hash;
}

// يرجع المستخدم إذا كانت البيانات صحيحة، وإلا null
export async function checkLogin(username, password) {
  const account = getAccount();
  if (username !== account.username) return null;
  return (await passwordMatches(password)) ? account : null;
}

// بيانات الدخول الافتراضية ما دامت هي المستخدمة فعلاً، وإلا null
// (تُعرض فوق صندوق الدخول حتى يغيّر المستخدم اسمه أو كلمة المرور)
export async function getDefaultLogin() {
  const { username, password } = DEFAULT_USER;
  return (await checkLogin(username, password)) ? { username, password } : null;
}

// تغيير اسم المستخدم و/أو كلمة المرور (يتطلب كلمة المرور الحالية)
export async function changeAccount({
  currentPassword,
  username,
  newPassword,
}) {
  if (!(await passwordMatches(currentPassword))) {
    return { ok: false, error: "كلمة المرور الحالية غير صحيحة" };
  }

  const cleanUser = String(username ?? "").trim();
  const cleanName = getAccount().name; // الاسم الظاهر في المستندات يبقى كما هو
  if (!cleanUser) return { ok: false, error: "اكتب اسم المستخدم" };
  if (/\s/.test(cleanUser))
    return { ok: false, error: "اسم المستخدم لا يحتوي على مسافات" };
  if (newPassword && newPassword.length < 4) {
    return {
      ok: false,
      error: "كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل",
    };
  }

  const salt = newSalt();
  const hash = await hashPassword(newPassword || currentPassword, salt);
  saveRows(USERS_STORE, "all", [
    { username: cleanUser, name: cleanName, salt, hash },
  ]);
  window.dispatchEvent(new Event("account-changed"));
  return { ok: true, account: { username: cleanUser, name: cleanName } };
}

// «نسيت كلمة المرور»: يرجع الدخول إلى الحساب الافتراضي (admin / admin)
// بقية البيانات لا تتغير
export function resetAccountToDefault() {
  saveRows(USERS_STORE, "all", []);
  window.dispatchEvent(new Event("account-changed"));
  return { username: DEFAULT_USER.username, password: DEFAULT_USER.password };
}
