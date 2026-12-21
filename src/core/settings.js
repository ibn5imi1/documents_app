import {
  state,
  DEPARTMENTS,
  CURRENCIES,
  BUILT_IN_CURRENCIES,
  ENTRY_TYPES,
  BUILT_IN_ENTRY_TYPES,
  POSITIONS,
  BUILT_IN_POSITIONS,
} from "./state.js";
import { loadRows, saveRows, scopeHasData } from "./storage.js";
import { normalize } from "./utils.js";

// الإضافات تُحفظ مثل بقية البيانات
const STORE = {
  currencies: "setting-currencies",
  departments: "setting-departments",
  // اسم «الكل» بعد تعديله (الاسم الافتراضي «الكل»)
  allName: "setting-dept-all-name",
  entryTypes: "setting-entry-types",
  positions: "setting-positions",
};

export const getItems = (kind) => loadRows(STORE[kind], "all");

const cleanName = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();

// أسماء أساسية لا يجوز تكرارها ولا حذفها
function reservedNames(kind) {
  if (kind === "currencies") return BUILT_IN_CURRENCIES;
  if (kind === "departments") return [getAllName()];
  if (kind === "entryTypes") return BUILT_IN_ENTRY_TYPES;
  if (kind === "positions") return BUILT_IN_POSITIONS;
  return [];
}

// تحميل الإضافات إلى القوائم التي يقرأ منها البرنامج، ثم إعلام الصفحات
export function applySettings() {
  // «دينار» أساسية: نحذف أي نسخة منها أُضيفت سابقاً بيد المستخدم
  const storedCurrencies = getItems("currencies");
  const addedCurrencies = storedCurrencies.filter(
    (item) =>
      !BUILT_IN_CURRENCIES.some(
        (name) => normalize(name) === normalize(item.name),
      ),
  );
  if (addedCurrencies.length !== storedCurrencies.length) {
    saveRows(STORE.currencies, "all", addedCurrencies);
  }

  CURRENCIES.splice(
    0,
    CURRENCIES.length,
    ...BUILT_IN_CURRENCIES,
    ...addedCurrencies.map((item) => item.name),
  );

  for (const key of Object.keys(DEPARTMENTS)) {
    if (key !== "all") delete DEPARTMENTS[key];
  }
  DEPARTMENTS.all = getAllName();
  for (const item of getItems("departments")) DEPARTMENTS[item.id] = item.name;

  // نوع أصبح أساسياً (مثل «قيد إثبات الإيرادات») وكان مضافاً بيد المستخدم: نحذف النسخة المضافة
  const storedTypes = getItems("entryTypes");
  const addedTypes = storedTypes.filter(
    (item) =>
      !BUILT_IN_ENTRY_TYPES.some(
        (name) => normalize(name) === normalize(item.name),
      ),
  );
  if (addedTypes.length !== storedTypes.length) {
    saveRows(STORE.entryTypes, "all", addedTypes);
  }

  ENTRY_TYPES.splice(
    0,
    ENTRY_TYPES.length,
    ...BUILT_IN_ENTRY_TYPES,
    ...addedTypes.map((item) => item.name),
  );

  POSITIONS.splice(
    0,
    POSITIONS.length,
    ...BUILT_IN_POSITIONS,
    ...getItems("positions").map((item) => item.name),
  );

  // إذا حُذف القسم الحالي نرجع إلى «الكل»
  if (!(state.dept in DEPARTMENTS)) state.dept = "all";

  window.dispatchEvent(new Event("settings-changed"));
}

export function addItem(kind, rawName) {
  const name = cleanName(rawName);
  if (!name) return { ok: false, error: "اكتب الاسم أولاً" };

  const items = getItems(kind);
  const taken = [...items.map((item) => item.name), ...reservedNames(kind)];
  if (taken.some((existing) => normalize(existing) === normalize(name))) {
    return { ok: false, error: `«${name}» موجود مسبقاً` };
  }

  // رقم القسم يُستعمل مفتاحاً للتخزين فيجب أن يكون أحرفاً لاتينية وأرقاماً
  const id = kind === "departments" ? `d${Date.now()}` : String(Date.now());
  const item = { id, name };
  items.push(item);
  saveRows(STORE[kind], "all", items);

  applySettings();
  return { ok: true, item };
}

/* ================== تعديل اسم الجهة المستفيدة (ومنها «الكل») ================== */
export const DEFAULT_ALL_NAME = "الكل";
export const getAllName = () =>
  cleanName(loadRows(STORE.allName, "all")[0]?.name) || DEFAULT_ALL_NAME;

// id = "all" لتعديل اسم «الكل». البيانات محفوظة برقم الجهة لا باسمها، فلا يتأثر شيء
export function renameItem(kind, id, rawName) {
  const name = cleanName(rawName);
  if (!name) return { ok: false, error: "اكتب الاسم أولاً" };

  const items = getItems(kind);
  const isAll = kind === "departments" && String(id) === "all";
  const item = isAll
    ? { id: "all", name: getAllName() }
    : items.find((entry) => String(entry.id) === String(id));
  if (!item) return { ok: false, error: "العنصر غير موجود" };

  const others = [
    ...items.filter((e) => String(e.id) !== String(id)).map((e) => e.name),
    ...(kind === "departments"
      ? isAll
        ? []
        : [getAllName()]
      : reservedNames(kind)),
  ];
  if (others.some((existing) => normalize(existing) === normalize(name))) {
    return { ok: false, error: `«${name}» موجود مسبقاً` };
  }

  const oldName = item.name;
  if (isAll) saveRows(STORE.allName, "all", [{ name }]);
  else {
    item.name = name;
    saveRows(STORE[kind], "all", items);
  }
  applySettings();
  return { ok: true, item: { ...item, name }, oldName };
}

export function removeItem(kind, id) {
  const items = getItems(kind);
  const item = items.find((entry) => String(entry.id) === String(id));
  if (!item) return { ok: false, error: "العنصر غير موجود" };

  if (kind === "departments" && scopeHasData(item.id)) {
    return {
      ok: false,
      error: `لا يمكن حذف الجهة المستفيدة «${item.name}» لأن فيها بيانات محفوظة`,
    };
  }

  saveRows(
    STORE[kind],
    "all",
    items.filter((entry) => String(entry.id) !== String(id)),
  );
  applySettings();
  return { ok: true, item };
}

// عند تعديل البيانات من متصفح آخر نعيد القراءة
window.addEventListener("data-refreshed", applySettings);

applySettings(); // عند فتح البرنامج

/* ================== شعار القسم ================== */
// يُحفظ مع القسم نفسه (setting-departments) فيدخل في النسخة الاحتياطية تلقائياً
export function getDepartment(id) {
  return (
    getItems("departments").find((d) => String(d.id) === String(id)) ?? null
  );
}

export function setDepartmentLogo(id, logo) {
  const items = getItems("departments");
  const item = items.find((d) => String(d.id) === String(id));
  if (!item) return false;
  if (logo) item.logo = logo;
  else delete item.logo;
  saveRows(STORE.departments, "all", items);
  window.dispatchEvent(new Event("dept-logo-changed"));
  return true;
}
