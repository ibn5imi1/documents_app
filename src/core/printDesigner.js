// مصمم الطباعة: معاينة + تصميم الرأس والتذييل + حفظ التصاميم وإعادة استعمالها
import "../styles/shared/printSheet.css";
import "../styles/shared/printDesigner.css";
import sheetCss from "../styles/shared/printSheet.css?inline";
import { state, DEPARTMENTS } from "./state.js";
import { loadRows, saveRows } from "./storage.js";
import { showToast } from "./toast.js";
import { getOrgProfile } from "./appProfile.js";
import { getDepartment } from "./settings.js";
import { amountToWords } from "./amountWords.js";
import { FIXED_SIGNER_PAGES, fixedSignersForPrint } from "./fixedSigners.js";

const STORE = "print-templates"; // التصاميم المحفوظة (عامة لكل الكشوف)
const LAST_KEY = "print-last-template"; // آخر تصميم استُعمل
const MM = 96 / 25.4; // بكسل لكل مليمتر

const PAPERS = {
  A4: [210, 297],
  A3: [297, 420],
  A5: [148, 210],
  Letter: [215.9, 279.4],
};
const FONTS = [
  "Tahoma",
  "Arial",
  "Segoe UI",
  "Times New Roman",
  "Traditional Arabic",
  "Simplified Arabic",
  "Courier New",
];
const MIN = { w: 3, h: 3, size: 4, thick: 0.1 }; // أقل قيم مقبولة أثناء الكتابة

/* ================== أدوات ================== */
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = (obj) => JSON.parse(JSON.stringify(obj));
const round = (n) => Math.round(n * 10) / 10;
const num = (value, fallback = 0) => {
  const n = parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
};
const esc = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const options = (list) =>
  list
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join("");

const pageSize = (tpl) => {
  const [w, h] = PAPERS[tpl.paper] ?? PAPERS.A4;
  return tpl.orientation === "landscape" ? [h, w] : [w, h];
};
const contentWidth = (tpl) => pageSize(tpl)[0] - 2 * tpl.margin;

/* ================== التصميم الافتراضي والتخزين ================== */
const textItem = (extra) => ({
  id: uid(),
  zone: "header",
  type: "text",
  x: 0,
  y: 0,
  w: 190,
  text: "",
  font: "Tahoma",
  size: 11,
  bold: false,
  italic: false,
  underline: false,
  color: "#000000",
  align: "center",
  opacity: 1,
  rotate: 0,
  ...extra,
});

// الشعار: عنصر خاص تُؤخذ صورته وقت الطباعة
// «الكل» = شعار الكلية (من إعدادات البرنامج)، جهة مستفيدة = شعارها (وإن لم يكن لها شعار فشعار الكلية)
const LOGO_SIZE = 24;
const logoItem = (cw = 190, extra = {}) => ({
  id: uid(),
  zone: "header",
  type: "logo",
  source: "auto", // auto | org | dept
  x: round(Math.max(0, cw - LOGO_SIZE)),
  y: 2,
  w: LOGO_SIZE,
  h: LOGO_SIZE,
  opacity: 1,
  ...extra,
});

function defaultTemplate() {
  return {
    id: "default",
    name: "التصميم الافتراضي",
    paper: "A4",
    orientation: "portrait",
    margin: 10,
    headerH: 36,
    footerH: 12,
    headerMode: "all", // all | first | last | custom | none
    headerPages: "",
    footerMode: "all",
    footerPages: "",
    signY: 8, // المسافة (مم) بين آخر جدول وخانات التواقيع، تُسحب بالفأرة للأعلى والأسفل
    table: {
      fontSize: 9,
      headBg: "#e8eef7",
      headColor: "#111111",
      border: "#888888",
      zebra: true,
      wide: "split",
      repeat: 0,
      equalRows: true,
      keepDocs: true,
      keepTables: true,
    },
    watermark: {
      on: false,
      text: "",
      size: 60,
      color: "#888888",
      opacity: 0.15,
      rotate: -30,
      bold: true,
      src: "",
      ratio: 1,
      w: 120,
    },
    logoV: 1, // أُضيف الشعار لهذا التصميم (لا نعيد إضافته إذا حذفه المستخدم)
    items: [
      textItem({ y: 3, size: 16, bold: true, text: "{العنوان}" }),
      textItem({ y: 13, size: 11, text: "الجهة المستفيدة: {الجهة المستفيدة}" }),
      textItem({ y: 20, size: 9, color: "#444444", text: "{الملاحظة}" }),
      {
        id: uid(),
        zone: "header",
        type: "line",
        x: 0,
        y: 32,
        w: 190,
        thick: 0.5,
        color: "#000000",
      },
      textItem({
        zone: "footer",
        y: 4,
        size: 9,
        color: "#444444",
        text: "تاريخ الطباعة: {التاريخ}",
      }),
      logoItem(), // آخر عنصر حتى يكون فوق النصوص فيسهل الضغط عليه وسحبه
    ],
  };
}

// يكمل أي حقول ناقصة في تصميم محفوظ
function normalize(tpl) {
  const base = defaultTemplate();
  const out = {
    ...base,
    ...tpl,
    table: { ...base.table, ...(tpl.table ?? {}) },
    watermark: { ...base.watermark, ...(tpl.watermark ?? {}) },
    // عناصر «وسط الصفحة» القديمة تنتقل إلى الرأس (العلامة المائية لها قسم خاص الآن)
    items: (Array.isArray(tpl.items) ? tpl.items : []).map((item) => {
      if (item.zone === "page") item = { ...item, zone: "header" };
      // «القسم» صار «الجهة المستفيدة»: نحدّث النص في التصاميم المحفوظة سابقاً
      if (typeof item.text === "string" && item.text.includes("القسم"))
        item = {
          ...item,
          text: item.text
            .replace(/\{\s*القسم\s*\}/g, "{الجهة المستفيدة}")
            .replace(/القسم\s*:/g, "الجهة المستفيدة:"),
        };
      return item;
    }),
  };
  // التصاميم المحفوظة قبل إضافة الشعار: نضيفه مرة واحدة في أعلى يمين الرأس
  if (!tpl.logoV) {
    out.logoV = 1;
    if (!out.items.some((item) => item.type === "logo"))
      out.items.push(logoItem(contentWidth(out)));
  }
  return out;
}

const readSaved = () => {
  try {
    return loadRows(STORE, "all");
  } catch {
    return [];
  }
};

function allTemplates() {
  const saved = readSaved();
  const hasDefault = saved.some((t) => t.id === "default");
  const list = hasDefault ? saved : [defaultTemplate(), ...saved];
  return [
    ...list.filter((t) => t.id === "default"),
    ...list.filter((t) => t.id !== "default"),
  ];
}

function writeSaved(list) {
  try {
    saveRows(STORE, "all", list);
    return true;
  } catch {
    showToast("تعذّر الحفظ: مساحة التخزين ممتلئة (جرّب صورة أصغر)", "delete");
    return false;
  }
}

/* ================== المصدر: ما يُطبع من الصفحة ================== */
// صف «عنوان» داخل رأس الجدول (data-pd-caption)، مثل بيانات الحساب في سجل الأستاذ:
// يظهر فوق عناوين الأعمدة ويتكرر معها، لكنه ليس عنوان عمود (لا يدخل في أسماء الأعمدة ولا حذفها)
const isCaptionRow = (row) => row.hasAttribute("data-pd-caption");
const headerRows = (table) =>
  table.tHead ? [...table.tHead.rows].filter((row) => !isCaptionRow(row)) : [];

function dropActionColumns(table) {
  const headRows = headerRows(table);
  if (headRows.length !== 1) return;

  const index = [...headRows[0].cells].findIndex((cell) =>
    /^\s*(إجراءات|إجراء|خيارات)\s*$/.test(cell.textContent),
  );
  if (index < 0) return;

  for (const row of table.rows) {
    let pos = 0;
    for (const cell of [...row.cells]) {
      const span = cell.colSpan || 1;
      if (index >= pos && index < pos + span) {
        if (span > 1) cell.colSpan = span - 1;
        else cell.remove();
        break;
      }
      pos += span;
    }
  }
}

// بجانب كلمة «المجموع» أسفل الجدول: المبلغ كتابة (مدين = دائن: مبلغ واحد، وإلا الاثنان)
function addTotalWords(table, currency) {
  const amount = (text) =>
    Number(
      text
        .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
        .replace(/[^\d.]/g, ""),
    );
  for (const row of table.tFoot ? table.tFoot.rows : []) {
    const cells = [...row.cells];
    const label = cells.find((cell) =>
      /^المجموع/.test(cell.textContent.trim()),
    );
    if (!label) continue;
    const given = label.querySelector("[data-words]");
    if (given) {
      given.className = "pd-total-words";
      given.removeAttribute("data-words");
      given.textContent = ` / ${given.textContent.replace(/^\s*\/\s*/, "")}`;
      continue;
    }
    const nums = cells
      .filter((cell) => cell !== label && NUMERIC.test(cell.textContent.trim()))
      .map((cell) => amount(cell.textContent));
    if (!nums.length) continue;
    let text;
    if (nums.length === 1) text = amountToWords(nums[0], currency);
    else {
      const [debit, credit] = nums.slice(-2);
      text =
        debit === credit
          ? amountToWords(debit, currency)
          : `مدين: ${amountToWords(debit, currency)} — دائن: ${amountToWords(credit, currency)}`;
    }
    const words = document.createElement("span");
    words.className = "pd-total-words";
    // الفاصل داخل النص نفسه حتى يظهر دائماً: «المجموع / فقط ... لا غير»
    words.textContent = ` / ${text}`;
    label.append(words);
  }
}

// totalWords: المبلغ كتابة بجانب «المجموع» — للمستندات فقط (صرف، قيد، قبض) وليس للسجلات والكشوف
function cleanTable(source, currency = "", totalWords = false) {
  const table = source.cloneNode(true);
  table
    .querySelectorAll(
      ".no-print, .print-spacer, .hidden, colgroup, script, button, .btn",
    )
    .forEach((node) => node.remove());
  table
    .querySelectorAll("[style]")
    .forEach((node) => node.removeAttribute("style"));
  table.removeAttribute("style");
  table.removeAttribute("id");
  dropActionColumns(table);
  // نحذف أسماء الأصناف حتى لا يؤثر تنسيق الصفحة الأصلية، فتتطابق المعاينة مع الطباعة
  table
    .querySelectorAll("[class]")
    .forEach((node) => node.removeAttribute("class"));
  // الخلية الفارغة تحمل مسافة غير منكسرة، فيأخذ صفها ارتفاع سطر كامل مثل الصفوف الممتلئة
  table.querySelectorAll("td").forEach((cell) => {
    if (!cell.children.length && !cell.textContent.trim())
      cell.textContent = "\u00a0";
  });
  table.className = "pd-table";
  if (totalWords) addTotalWords(table, currency);
  else table.querySelectorAll("[data-words]").forEach((node) => node.remove());
  return table;
}

// يجمع الجداول الظاهرة الآن في الصفحة + العنوان والملاحظات
function collectSource(pageEl) {
  const tables = [...pageEl.querySelectorAll("table")].filter(
    (table) => table.offsetParent !== null && table.tBodies[0]?.rows.length,
  );
  if (!tables.length) return null;

  const titleEl = pageEl.querySelector(".page-title")?.cloneNode(true);
  titleEl?.querySelectorAll(".dept-badge").forEach((node) => node.remove());

  const notes = [...pageEl.querySelectorAll(".count, .print-meta")]
    .filter((node) => node.offsetParent !== null && node.textContent.trim())
    .map((node) => node.textContent.trim().replace(/\s+/g, " "));

  return {
    title: titleEl?.textContent.trim() || "كشف",
    notes,
    tables: tables.map((table) => cleanTable(table)),
  };
}

/* ================== توزيع الأعمدة على أوراق ================== */
const COL_CAP = 80 * MM; // أقصى عرض نحسبه للعمود الواحد (الأعمدة الأعرض تلتف نصوصها)

// عدد الأعمدة + «الكتل» التي لا تنفصل (العمود مع الأعمدة الفرعية تحته، مثل مدين ودائن)
function columnInfo(table) {
  const headRows = headerRows(table);
  let first = headRows[0] ?? table.tBodies[0]?.rows[0];
  if (headRows.length > 1 && headRows[0].cells.length === 1)
    first = headRows[1];
  if (!first) return { n: 0, blocks: [] };

  const blocks = [];
  let pos = 0;
  for (const cell of first.cells) {
    const span = cell.colSpan || 1;
    blocks.push([pos, pos + span]);
    pos += span;
  }
  return { n: pos, blocks };
}

// اسم كل عمود (عنوان المجموعة / العنوان الفرعي) لاستعماله في إخفاء الأعمدة وضبط عرضها
function columnLabels(table) {
  const { n } = columnInfo(table);
  const parts = Array.from({ length: n }, () => []);
  const carry = [];
  for (const row of headerRows(table)) {
    let pos = 0;
    for (const cell of row.cells) {
      while (carry[pos] > 0) pos++;
      const span = cell.colSpan || 1;
      const text = cell.textContent.trim().replace(/\s+/g, " ");
      for (let c = pos; c < pos + span && c < n; c++) parts[c].push(text);
      if ((cell.rowSpan || 1) > 1)
        for (let c = pos; c < pos + span; c++) carry[c] = cell.rowSpan;
      pos += span;
    }
    for (let c = 0; c < carry.length; c++) if (carry[c] > 0) carry[c]--;
  }

  const seen = new Map();
  return parts.map((list, i) => {
    let label =
      list.filter((text, k) => text && list.indexOf(text) === k).join(" / ") ||
      `عمود ${i + 1}`;
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    if (count > 1) label += ` (${count})`;
    return label;
  });
}

const NUMERIC = /^[+\-−(]?[\d٠-٩][\d٠-٩,٬.٫\s)]*$/;

const leafLabel = (label) => String(label).split(" / ").pop();
const isAmountLabel = (label) =>
  /مدين|دائن|المبلغ|الرصيد/.test(leafLabel(label));

// «مدين» و«دائن» المتجاورتان تُعدّان كتلة واحدة فلا تنفصلان على ورقتين
function mergeDebitCredit(blocks, labels) {
  const out = [];
  for (const block of blocks) {
    const last = out[out.length - 1];
    const single = (b) => b[1] - b[0] === 1;
    if (
      last &&
      single(last) &&
      single(block) &&
      leafLabel(labels[last[0]]) === "مدين" &&
      leafLabel(labels[block[0]]) === "دائن"
    ) {
      last[1] = block[1];
    } else {
      out.push([...block]);
    }
  }
  return out;
}

// جدول جديد فيه الأعمدة المطلوبة فقط (بنفس الترتيب)، مع مراعاة colspan وrowspan
function buildSlice(table, cols) {
  const out = table.cloneNode(false);
  for (const section of table.children) {
    if (!/^(THEAD|TBODY|TFOOT)$/.test(section.tagName)) continue;
    const newSection = section.cloneNode(false);
    const carry = []; // أعمدة مشغولة بخلية rowspan من صف سابق

    for (const row of section.rows) {
      const newRow = row.cloneNode(false);
      let pos = 0;
      for (const cell of row.cells) {
        while (carry[pos] > 0) pos++;
        const span = cell.colSpan || 1;
        let kept = 0;
        for (let c = pos; c < pos + span; c++) if (cols.has(c)) kept++;

        if (kept) {
          const copy = cell.cloneNode(true);
          copy.colSpan = kept;
          // الجزء الذي بدأ في ورقة سابقة (صف العنوان يبقى نصه في كل ورقة)
          if (!cols.has(pos) && !isCaptionRow(row)) copy.textContent = "\u00a0";
          newRow.append(copy);
        }
        const rowSpan = cell.rowSpan || 1;
        if (rowSpan > 1)
          for (let c = pos; c < pos + span; c++) carry[c] = rowSpan;
        pos += span;
      }
      for (let c = 0; c < carry.length; c++) if (carry[c] > 0) carry[c]--;
      newSection.append(newRow);
    }
    out.append(newSection);
  }
  return out;
}

// صورة الشعار حسب الجهة المستفيدة المختارة الآن
function currentLogos() {
  const org = getOrgProfile().logo || "";
  const dept =
    state.dept !== "all" && state.dept in DEPARTMENTS
      ? getDepartment(state.dept)?.logo || ""
      : "";
  return {
    org,
    dept,
    isAll: state.dept === "all" || !(state.dept in DEPARTMENTS),
  };
}

function logoSrc(item, logos) {
  if (item.source === "org") return logos.org;
  if (item.source === "dept") return logos.dept;
  return logos.isAll ? logos.org : logos.dept || logos.org;
}

function makeContext(source) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return {
    logos: currentLogos(),
    title: source.title,
    dept: DEPARTMENTS[state.dept] ?? "",
    date: `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`,
    note: source.notes.join("\n"),
    fields: source.fields ?? {},
  };
}

const arabicToLatin = (text) =>
  String(text).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

// أرقام الصفحات من نص مثل «1,3-5» (الفاصلة العربية والأرقام العربية مقبولة)
function parsePages(text) {
  const pages = new Set();
  for (const token of arabicToLatin(text).split(/[,،\s]+/)) {
    const m = token.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b) && i <= 2000; i++)
      pages.add(i);
  }
  return pages;
}

// هل يظهر الرأس/التذييل في الصفحة رقم page من total؟
function visibleOn(mode, pagesText, page, total) {
  if (mode === "none") return false;
  if (mode === "first") return page === 1;
  if (mode === "last") return page === total;
  if (mode === "custom") return parsePages(pagesText).has(page);
  return true;
}

// اسم البرنامج صغيراً أسفل يسار كل ورقة
const BRAND_HTML = '<span class="pd-brand">DOCS FLOW</span>';

const REPEAT_OPTIONS = [
  ["all", "كل الصفحات"],
  ["first", "الصفحة الأولى فقط"],
  ["last", "الصفحة الأخيرة فقط"],
  ["custom", "صفحات معينة"],
  ["none", "بدون (لا تظهر)"],
];

const fill = (text, ctx, info = {}) =>
  String(text ?? "").replace(/\{([^{}]+)\}/g, (whole, key) => {
    key = key.trim();
    const map = {
      العنوان: ctx.title,
      "الجهة المستفيدة": ctx.dept,
      القسم: ctx.dept, // الاسم القديم: يبقى يعمل في التصاميم المحفوظة سابقاً
      المؤسسة: getOrgProfile().orgName,
      التاريخ: ctx.date,
      الملاحظة: ctx.note,
      الصفحة: info.no,
      "عدد الصفحات": info.total,
      ...(ctx.fields ?? {}),
    };
    return key in map ? (map[key] ?? "") : whole;
  });

/* ================== الصور ================== */
// الصورة تُصغَّر قبل حفظها داخل التصميم حتى لا تمتلئ مساحة التخزين
function readImage(file, maxSide = 600) {
  return new Promise((resolve, reject) => {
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
        const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
        resolve({
          src: canvas.toDataURL(type, 0.9),
          ratio: canvas.width / canvas.height,
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ================== النافذة ================== */
let overlay = null;

export function openPrintDesigner({ el }) {
  if (overlay) return;
  const source = collectSource(el);
  if (!source)
    return showToast("اعرض الكشف أولاً (لا توجد بيانات للطباعة)", "delete");
  // الموازين وسجل اليومية العامة: التواقيع الثابتة من «إضافات ← التواقيع الثابتة»
  if (FIXED_SIGNER_PAGES.includes(el.id))
    source.signers = fixedSignersForPrint();
  buildDesigner(source);
}

// فتح المصمم بمصدر جاهز (مثل مستند واحد): { title, notes: [نصوص], tables: [عناصر table] }
// signers: [{ position, name }] خانات التواقيع (المحاسبون...) تُطبع على عرض الصفحة أسفل الجداول
export function openPrintDesignerWith({
  title,
  notes = [],
  tables = [],
  fields = {},
  currency = "",
  signers = [],
  totalWords = false,
}) {
  if (overlay) return;
  if (!tables.length) return showToast("لا توجد بيانات للطباعة", "delete");
  buildDesigner({
    title,
    notes,
    fields,
    signers,
    tables: tables.map((table) => cleanTable(table, currency, totalWords)),
  });
}

function buildDesigner(source) {
  const ctx = makeContext(source);

  let templates = allTemplates();
  let tpl = null; // التصميم الجاري تعديله (نسخة)
  let selectedId = null;
  let dirty = false;
  let zoomMode = "fit";
  let deleteArmed = false;
  let deleteTimer = null;

  overlay = document.createElement("div");
  overlay.className = "pd-overlay pd-edit";
  overlay.dir = "rtl";
  overlay.innerHTML = `
    <div class="pd-top">
      <div class="pd-row pd-row-main">
        <div class="pd-row pd-row-fields">
        <strong class="pd-title">مصمم الطباعة</strong>
        <label class="pd-f">التصميم <select class="pd-tpl"></select></label>
        <label class="pd-f">اسم التصميم <input class="pd-name" type="text" autocomplete="off" /></label>
        <button class="btn btn-primary pd-save" type="button">حفظ</button>
        <button class="btn btn-light pd-saveas" type="button">حفظ كتصميم جديد</button>
        <button class="btn btn-light pd-del" type="button">حذف التصميم</button>
        <span class="pd-dirty"></span>
        </div>
        <!-- أزرار المعاينة والطباعة والإغلاق: ثابتة في أعلى اليسار بكل أحجام الشاشات -->
        <div class="pd-top-actions">
          <button class="btn btn-light pd-mode" type="button">معاينة</button>
          <button class="btn btn-primary pd-print" type="button">طباعة</button>
          <button class="btn btn-light pd-close" type="button">إغلاق</button>
        </div>
      </div>
      <div class="pd-row">
        <label class="pd-f">الورق
          <select data-g="page" data-k="paper">${options(Object.keys(PAPERS).map((p) => [p, p]))}</select></label>
        <label class="pd-f">الاتجاه
          <select data-g="page" data-k="orientation">${options([
            ["portrait", "طولي"],
            ["landscape", "عرضي"],
          ])}</select></label>
        <label class="pd-f">الهامش (مم)
          <input data-g="page" data-k="margin" data-t="num" type="number" min="0" max="40" step="1" /></label>
        <label class="pd-f">ارتفاع الرأس (مم)
          <input data-g="page" data-k="headerH" data-t="num" type="number" min="0" max="150" step="1" /></label>
        <label class="pd-f">ارتفاع التذييل (مم)
          <input data-g="page" data-k="footerH" data-t="num" type="number" min="0" max="100" step="1" /></label>
        <label class="pd-f">التكبير
          <select class="pd-zoom">${options([
            ["fit", "ملاءمة"],
            ["page", "صفحة واحدة"],
            ["0.5", "50%"],
            ["0.75", "75%"],
            ["1", "100%"],
            ["1.25", "125%"],
            ["1.5", "150%"],
            ["2", "200%"],
          ])}</select></label>
        <label class="pd-f">الذهاب إلى
          <select class="pd-goto"></select></label>
      </div>
    </div>

    <div class="pd-main">
      <aside class="pd-side">
        <div class="pd-box">
          <h4>إضافة عنصر</h4>
          <label class="pd-pf">أضفه في
            <select class="pd-add-zone">${options([
              ["header", "الرأس"],
              ["footer", "التذييل"],
            ])}</select></label>
          <div class="pd-btns" style="margin-top:8px">
            <button class="btn btn-light pd-add-text" type="button">+ نص</button>
            <button class="btn btn-light pd-add-image" type="button">+ صورة / لوغو</button>
            <button class="btn btn-light pd-add-line" type="button">+ خط</button>
            <button class="btn btn-light pd-add-logo" type="button">+ الشعار</button>
          </div>
          <input class="pd-file" type="file" accept="image/*" hidden />
          <p class="pd-hint">اسحب العنصر داخل الرأس أو التذييل لتحريكه، واسحب المربع الأزرق في زاويته لتغيير عرضه.</p>
        </div>
        <div class="pd-box pd-props"></div>
        <div class="pd-box">
          <h4>تكرار الرأس والتذييل</h4>
          <div class="pd-grid">
            <label class="pd-pf wide">الرأس
              <select data-g="page" data-k="headerMode">${options(REPEAT_OPTIONS)}</select></label>
            <label class="pd-pf wide pd-pages-input" data-for="header">أرقام الصفحات
              <input data-g="page" data-k="headerPages" type="text" autocomplete="off" placeholder="مثال: 1,3-5" /></label>
            <label class="pd-pf wide">التذييل
              <select data-g="page" data-k="footerMode">${options(REPEAT_OPTIONS)}</select></label>
            <label class="pd-pf wide pd-pages-input" data-for="footer">أرقام الصفحات
              <input data-g="page" data-k="footerPages" type="text" autocomplete="off" placeholder="مثال: 1,3-5" /></label>
          </div>
          <p class="pd-hint">يمكنك كتابة {الصفحة} و{عدد الصفحات} داخل أي نص فيظهر رقم كل صفحة. في المعاينة تظهر الصفحات كلها، وتبقى الصفحة الأولى قابلة للتحرير (وتظهر باهتة منطقة لا تُطبع فيها).</p>
        </div>
        <div class="pd-box pd-wm-box">
          <h4>علامة مائية (وسط الصفحة)</h4>
          <div class="pd-grid">
            <label class="pd-pf pd-ck wide"><input data-g="wm" data-k="on" data-t="bool" type="checkbox" /> تفعيل العلامة المائية في كل صفحة</label>
            <label class="pd-pf wide">النص
              <input data-g="wm" data-k="text" type="text" autocomplete="off" placeholder="مثال: نسخة للمراجعة" /></label>
            <label class="pd-pf">حجم النص (pt)
              <input data-g="wm" data-k="size" data-t="num" type="number" min="10" max="200" step="2" /></label>
            <label class="pd-pf">اللون
              <input data-g="wm" data-k="color" type="color" /></label>
            <label class="pd-pf">الشفافية (0.05–1)
              <input data-g="wm" data-k="opacity" data-t="num" type="number" min="0.05" max="1" step="0.05" /></label>
            <label class="pd-pf">الدوران (درجة)
              <input data-g="wm" data-k="rotate" data-t="num" type="number" min="-180" max="180" step="5" /></label>
            <label class="pd-pf pd-ck wide"><input data-g="wm" data-k="bold" data-t="bool" type="checkbox" /> عريض</label>
            <label class="pd-pf">عرض الصورة (مم)
              <input data-g="wm" data-k="w" data-t="num" type="number" min="10" max="300" step="5" /></label>
            <div class="pd-pf" style="justify-content:flex-end">
              <button class="btn btn-light pd-wm-image" type="button">صورة كعلامة مائية</button>
            </div>
            <button class="btn btn-light pd-wm-clear wide" type="button">إزالة الصورة</button>
          </div>
          <input class="pd-wm-file" type="file" accept="image/*" hidden />
          <p class="pd-hint">تظهر في منتصف كل صفحة مطبوعة (نصاً أو صورة أو الاثنين). في المعاينة تظهر على الصفحة الأولى.</p>
        </div>
        <div class="pd-box pd-cols"></div>
        <div class="pd-box">
          <h4>شكل الجدول</h4>
          <div class="pd-grid">
            <label class="pd-pf">حجم الخط (pt)
              <input data-g="table" data-k="fontSize" data-t="num" type="number" min="5" max="20" step="0.5" /></label>
            <label class="pd-pf">لون الحدود
              <input data-g="table" data-k="border" type="color" /></label>
            <label class="pd-pf">خلفية العنوان
              <input data-g="table" data-k="headBg" type="color" /></label>
            <label class="pd-pf">لون نص العنوان
              <input data-g="table" data-k="headColor" type="color" /></label>
            <label class="pd-pf pd-ck wide"><input data-g="table" data-k="zebra" data-t="bool" type="checkbox" /> تلوين الصفوف بالتناوب</label>
            <label class="pd-pf pd-ck wide"><input data-g="table" data-k="equalRows" data-t="bool" type="checkbox" /> جعل ارتفاع كل الصفوف متساوياً</label>
            <label class="pd-pf pd-ck wide"><input data-g="table" data-k="keepDocs" data-t="bool" type="checkbox" /> عدم تقسيم المستند الواحد بين صفحتين</label>
            <label class="pd-pf pd-ck wide"><input data-g="table" data-k="keepTables" data-t="bool" type="checkbox" /> عدم تقسيم الجدول بين صفحتين (ينتقل كاملاً للصفحة التالية، ولا يُقسم إلا إذا كان أطول من صفحة)</label>
            <label class="pd-pf wide">الجدول العريض
              <select data-g="table" data-k="wide">${options([
                ["split", "نقل الأعمدة الزائدة إلى ورقة بجانبها (A1، A2 ...)"],
                ["shrink", "تصغيره ليلائم عرض الصفحة"],
              ])}</select></label>
            <label class="pd-pf wide">أعمدة تتكرر في كل ورقة (من البداية)
              <input data-g="table" data-k="repeat" data-t="num" type="number" min="0" max="5" step="1" /></label>
          </div>
        </div>
      </aside>
      <div class="pd-stage"><div class="pd-scale"></div></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const q = (selector) => overlay.querySelector(selector);
  const stage = q(".pd-stage");
  const scaleBox = q(".pd-scale");
  const propsBox = q(".pd-props");
  const tplSelect = q(".pd-tpl");
  const nameInput = q(".pd-name");
  const fileInput = q(".pd-file");

  /* ---------- الورقة (تُبنى مرة واحدة، والجدول لا يُعاد رسمه) ---------- */
  const sheet = document.createElement("div");
  sheet.className = "pd-sheet";
  const inner = document.createElement("div");
  inner.className = "pd-inner";
  inner.innerHTML = '<div class="pd-papers"></div>';
  sheet.appendChild(inner);
  scaleBox.appendChild(sheet);

  const papers = inner.querySelector(".pd-papers");

  /* ---------- تفضيلات الأعمدة (لكل كشف على حدة، وليست جزءاً من التصميم) ---------- */
  // «مستند صرف رقم 12» و«مستند صرف رقم 13» يشتركان في نفس التفضيلات (إخفاء المحاسبين مثلاً)
  const PREFS_KEY = `print-cols:${source.title.replace(/\s+رقم\s+\S+$/, "")}`;
  let prefs = { hidden: {}, mm: {}, amountMm: 0, hideSigners: false };
  try {
    const stored = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (stored)
      prefs = {
        hidden: stored.hidden ?? {},
        mm: stored.mm ?? {},
        amountMm: stored.amountMm ?? 0,
        hideSigners: Boolean(stored.hideSigners),
      };
  } catch {
    /* لا يهم */
  }
  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* لا يهم */
    }
  };

  // عرض كل عمود (بالبكسل) من عيّنة صفوف، وهل هو عمود أرقام
  function measureColumns(table, n) {
    const probe = document.createElement("div");
    probe.className = "pd-measure";
    const copy = table.cloneNode(false);
    for (const section of table.children) {
      if (!/^(THEAD|TBODY|TFOOT)$/.test(section.tagName)) continue;
      const part = section.cloneNode(false);
      const limit = section.tagName === "TBODY" ? 60 : 20;
      [...section.rows]
        .slice(0, limit)
        .forEach((row) => part.append(row.cloneNode(true)));
      copy.append(part);
    }
    probe.append(copy);
    inner.append(probe);

    const full = [...copy.rows].find(
      (row) =>
        row.cells.length === n &&
        [...row.cells].every((cell) => cell.colSpan === 1),
    );
    let result = null;
    if (full) {
      const widths = [...full.cells].map((cell) =>
        Math.min(cell.offsetWidth, COL_CAP),
      );
      const filled = new Array(n).fill(0);
      const numeric = new Array(n).fill(0);
      const length = new Array(n).fill(0);
      for (const row of copy.tBodies[0]?.rows ?? []) {
        if (row.cells.length !== n) continue;
        [...row.cells].forEach((cell, c) => {
          const text = cell.textContent.trim();
          if (!text) return;
          filled[c]++;
          if (NUMERIC.test(text)) numeric[c]++;
          length[c] += text.length;
        });
      }
      result = {
        widths,
        numeric: filled.map(
          (count, c) => count > 0 && numeric[c] / count >= 0.9,
        ),
        money: filled.map(
          (count, c) =>
            count > 0 && numeric[c] / count >= 0.9 && length[c] / count >= 7,
        ),
      };
    }
    probe.remove();
    return result;
  }

  // أعمدة المبالغ (مدين/دائن...) بعرض واحد متساوي، والبيان وأمثاله أعرض، وما يكتبه المستخدم بالمليمتر هو الأقوى
  function columnWeights(measured, labels) {
    const { widths, numeric, money } = measured;
    // عمود مبالغ: اسمه مدين/دائن/المبلغ/الرصيد، أو أرقام طويلة بفواصل (وليس رقم مستند أو صك)
    const amount = widths.map(
      (_, c) => isAmountLabel(labels[c]) || (numeric[c] && money[c]),
    );
    const autoAmount = Math.max(24 * MM, ...widths.filter((_, c) => amount[c]));
    const amountWidth = prefs.amountMm > 0 ? prefs.amountMm * MM : autoAmount;

    const weights = [];
    const fixed = [];
    widths.forEach((natural, c) => {
      const custom = prefs.mm[labels[c]];
      if (custom > 0) {
        weights.push(custom * MM);
        fixed.push(true);
      } else if (amount[c]) {
        weights.push(amountWidth);
        fixed.push(true);
      } else if (
        /البيان|الشرح|التفاصيل|الملاحظات/.test(labels[c]) ||
        natural >= COL_CAP * 0.6
      ) {
        weights.push(
          Math.min(Math.max(natural, autoAmount * 2.2), COL_CAP * 1.6),
        );
        fixed.push(false);
      } else {
        weights.push(natural);
        fixed.push(false);
      }
    });
    return { weights, fixed };
  }

  // يقسم الكتل على أوراق: كل كتلة (عمود أو عمود مع فروعه) تبقى كاملة في ورقة واحدة
  function planSlices(table, weights, labels) {
    const blocks = mergeDebitCredit(columnInfo(table).blocks, labels);
    if (blocks.length < 2) return null;

    const avail = contentWidth(tpl) * MM;
    const blockWidth = ([a, b]) =>
      weights.slice(a, b).reduce((sum, w) => sum + w, 0);
    if (blocks.reduce((sum, block) => sum + blockWidth(block), 0) <= avail)
      return null; // تكفي ورقة واحدة

    let repeat = Math.max(
      0,
      Math.min(Math.floor(tpl.table.repeat || 0), blocks.length - 1),
    );
    let base = blocks.slice(0, repeat);
    let baseWidth = base.reduce((sum, block) => sum + blockWidth(block), 0);
    if (baseWidth >= avail * 0.7) {
      // الأعمدة المتكررة تأخذ مساحة كبيرة: نلغي التكرار
      repeat = 0;
      base = [];
      baseWidth = 0;
    }

    const groups = [];
    let current = [];
    let used = baseWidth;
    for (const block of blocks.slice(repeat)) {
      const w = blockWidth(block);
      if (current.length && used + w > avail) {
        groups.push(current);
        current = [];
        used = baseWidth;
      }
      current.push(block);
      used += w;
    }
    if (current.length) groups.push(current);
    if (groups.length < 2) return null;

    return groups.map((group) => {
      const cols = new Set();
      for (const [a, b] of [...base, ...group])
        for (let c = a; c < b; c++) cols.add(c);
      return cols;
    });
  }

  // عرض ثابت لكل عمود: المبالغ والأعمدة المحددة بالمليمتر تبقى بعرضها بالضبط،
  // والأعمدة الأخرى تتقاسم المساحة المتبقية من الصفحة
  function applyWidths(table, weights, fixed) {
    const avail = contentWidth(tpl) * MM;
    let widths = [...weights];
    const sum = widths.reduce((total, w) => total + w, 0);
    let tableWidth = `${Math.round(sum)}px`;
    let asPercent = false;

    if (sum < avail) {
      const flexSum = widths.reduce(
        (total, w, c) => total + (fixed[c] ? 0 : w),
        0,
      );
      if (flexSum > 0) {
        const factor = (flexSum + (avail - sum)) / flexSum;
        widths = widths.map((w, c) => (fixed[c] ? w : w * factor));
        asPercent = true;
        tableWidth = "100%";
      }
    }

    const total = widths.reduce((t, w) => t + w, 0);
    const group = document.createElement("colgroup");
    for (const w of widths) {
      const col = document.createElement("col");
      col.style.width = asPercent
        ? `${((w / total) * 100).toFixed(3)}%`
        : `${Math.round(w)}px`;
      group.append(col);
    }
    table.insertBefore(group, table.firstChild);
    table.style.tableLayout = "fixed";
    table.style.width = tableWidth;
  }

  const autoWidths = {}; // العرض المحسوب لكل عمود (لإظهاره في خانة العرض)

  // يبني أجزاء الجداول ثم يوزعها على الصفحات (تُعاد عند تغيير الورق أو الهامش أو الأعمدة...)
  function buildBody() {
    for (const key of Object.keys(autoWidths)) delete autoWidths[key];
    const list = [];
    let groupSeq = 0;

    for (const table of source.tables) {
      // 1) الأعمدة المحذوفة
      const labels = columnLabels(table);
      markHeadCols(table, labels);
      const visible = labels
        .map((_, c) => c)
        .filter((c) => !prefs.hidden[labels[c]]);
      if (!visible.length) continue; // كل أعمدة الجدول محذوفة (مثل خانات المحاسبين): لا يُطبع الجدول أصلاً
      const working =
        visible.length < labels.length
          ? buildSlice(table, new Set(visible))
          : table;
      const visLabels = visible.map((c) => labels[c]);

      // 2) عرض الأعمدة وتوزيعها على الأوراق
      const { n } = columnInfo(working);
      const measured = n ? measureColumns(working, n) : null;
      const sized = measured ? columnWeights(measured, visLabels) : null;
      const weights = sized?.weights ?? null;
      const plan =
        weights && tpl.table.wide === "split"
          ? planSlices(working, weights, visLabels)
          : null;
      if (weights)
        visLabels.forEach((label, c) => (autoWidths[label] = weights[c]));

      const parts = plan
        ? plan.map((cols) => ({
            node: buildSlice(working, cols),
            cols: [...cols].sort((a, b) => a - b),
          }))
        : [{ node: working.cloneNode(true), cols: visLabels.map((_, c) => c) }];

      const group = parts.length > 1 ? groupSeq++ : null;
      parts.forEach(({ node, cols }, index) => {
        if (weights)
          applyWidths(
            node,
            cols.map((c) => weights[c]),
            cols.map((c) => sized.fixed[c]),
          );
        list.push({
          node,
          newpage: index > 0,
          labelText: "", // بدون «الجزء 1 من 3»: ترتيب الأوراق يظهر أسفل يمينها (A1، A2...)
          group,
          groupSize: parts.length,
        });
      });
    }

    layoutPages(measureParts(list), measureSigners());
    showAutoWidths();
  }

  /* ---------- خانات التواقيع: على عرض الصفحة، في الوسط (وواحدة فقط: باليمين) ---------- */
  // نسخة قابلة للتعديل والحذف لهذه الطباعة فقط (الأصل لا يتغير)
  const originalSigners = () =>
    (source.signers ?? [])
      .filter((s) => s && (s.position || s.name))
      .map((s) => ({ position: s.position ?? "", name: s.name ?? "" }));
  let signers = originalSigners();
  const signerList = () =>
    prefs.hideSigners
      ? []
      : signers.filter((s) => s.position.trim() || s.name.trim());

  function signersNode() {
    const list = signerList();
    const box = document.createElement("div");
    box.className = `pd-signers${list.length === 1 ? " pd-single" : ""}`;
    box.style.marginTop = `${Math.max(0, num(tpl.signY, 8))}mm`;
    box.title = "اسحب للأعلى أو الأسفل";
    for (const s of list) {
      const one = document.createElement("div");
      one.className = "pd-signer";
      one.dataset.signer = String(signers.indexOf(s));
      const pos = document.createElement("div");
      pos.className = "pd-sign-pos";
      pos.textContent = s.position || "\u00a0";
      const name = document.createElement("div");
      name.className = "pd-sign-name";
      name.textContent = s.name || "\u00a0";
      one.append(pos, name);
      box.append(one);
    }
    return box;
  }

  // ارتفاع خانات التواقيع (بدون المسافة فوقها)
  function measureSigners() {
    if (!signerList().length) return 0;
    const box = document.createElement("div");
    box.className = "pd-measure-page";
    box.style.width = `${contentWidth(tpl)}mm`;
    const node = signersNode();
    node.style.marginTop = "0";
    box.append(node);
    inner.append(box);
    const k = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
    const h = node.getBoundingClientRect().height / k;
    box.remove();
    return h;
  }

  // يكتب على كل خلية عنوان أسماء الأعمدة التي تغطيها (لزر حذف العمود في المعاينة)
  function markHeadCols(table, labels) {
    const carry = [];
    for (const row of headerRows(table)) {
      let pos = 0;
      for (const cell of row.cells) {
        while (carry[pos] > 0) pos++;
        const span = cell.colSpan || 1;
        cell.dataset.pdCols = labels.slice(pos, pos + span).join("\n");
        if ((cell.rowSpan || 1) > 1)
          for (let c = pos; c < pos + span; c++) carry[c] = cell.rowSpan;
        pos += span;
      }
      for (let c = 0; c < carry.length; c++) if (carry[c] > 0) carry[c]--;
    }
  }

  // يقيس ارتفاع كل صف (وعنوان الجدول والمجاميع) بالعرض الحقيقي للصفحة
  function measureParts(list) {
    const box = document.createElement("div");
    box.className = "pd-measure-page";
    box.style.width = `${contentWidth(tpl)}mm`;
    inner.append(box);

    const holders = list.map((part) => {
      const wrap = document.createElement("div");
      wrap.className = "pd-tablewrap";
      if (part.labelText) {
        const label = document.createElement("div");
        label.className = "pd-part";
        label.textContent = part.labelText;
        wrap.append(label);
      }
      wrap.append(part.node);
      box.append(wrap);
      return wrap;
    });

    // الجدول الأعرض من الصفحة يُصغَّر ليلائمها
    holders.forEach((wrap) => {
      const avail = wrap.clientWidth;
      const need = wrap.querySelector(".pd-table").offsetWidth;
      if (avail && need > avail + 1)
        wrap.style.zoom = String(Math.floor((avail / need) * 1000) / 1000);
    });

    // ارتفاع موحّد لكل الصفوف = ارتفاع أطولها (مستندات متعددة الأسطر تُعامل كمجموعة)
    if (tpl.table.equalRows) {
      let tallest = 0;
      for (const wrap of holders) {
        for (const tb of wrap.querySelector(".pd-table").tBodies) {
          for (const row of tb.rows) {
            tallest = Math.max(tallest, row.offsetHeight);
          }
        }
      }
      if (tallest) {
        for (const wrap of holders) {
          for (const tb of wrap.querySelector(".pd-table").tBodies) {
            for (const row of tb.rows) row.style.height = `${tallest}px`;
          }
        }
      }
    }

    const k = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
    const height = (node) =>
      node ? node.getBoundingClientRect().height / k : 0;

    // يحدد بداية كل «مستند»: tbody مستقل، أو صفوف يربطها rowspan، أو صف عادي
    const markDocs = (table) => {
      const rows = [];
      const multi = table.tBodies.length > 1;
      for (const tb of table.tBodies) {
        let until = -1;
        [...tb.rows].forEach((row, i) => {
          const inside = i < until;
          rows.push({ node: row, h: height(row), start: !inside });
          if (!inside)
            until =
              i + Math.max(1, ...[...row.cells].map((c) => c.rowSpan || 1));
          else rows[rows.length - 1].start = false;
        });
        if (multi) rows.find((r) => r.node === tb.rows[0]).start = true;
      }
      // ارتفاع المستند كاملاً يُسجَّل على أول صف فيه
      let g = -1;
      rows.forEach((r, i) => {
        if (r.start) {
          g = i;
          r.gh = 0;
        }
        rows[g].gh += r.h;
      });
      return rows;
    };

    const measured = holders.map((wrap, i) => {
      const table = wrap.querySelector(".pd-table");
      return {
        table,
        newpage: list[i].newpage,
        labelText: list[i].labelText,
        group: list[i].group,
        groupSize: list[i].groupSize,
        zoom: wrap.style.zoom,
        labelH: list[i].labelText
          ? height(wrap.querySelector(".pd-part")) + 1.5 * MM
          : 0,
        theadH: height(table.tHead),
        tfootH: height(table.tFoot),
        rows: markDocs(table),
      };
    });
    box.remove();
    return measured;
  }

  // يوزع الصفوف على الصفحات حسب المساحة المتبقية، ثم يرسم الصفحات
  // أجزاء الجدول العريض الواحد تُدمج في «جزء مركّب»: صفوفه بارتفاع أطول نسخة منها،
  // فتنقسم كل الأجزاء عند نفس الصفوف وتُطبع أوراقها متجاورة (A1 بجانبها A2 ...)
  function mergeGroups(parts) {
    const items = [];
    for (let i = 0; i < parts.length; ) {
      const part = parts[i];
      if (part.group == null) {
        items.push(part);
        i++;
        continue;
      }
      const slices = parts
        .slice(i, i + part.groupSize)
        .filter((s) => s.group === part.group);
      i += slices.length;
      const count = slices[0].rows.length;
      if (slices.length < 2 || !slices.every((s) => s.rows.length === count)) {
        items.push(...slices); // احتياط: الطريقة القديمة (كل جزء تحت الآخر)
        continue;
      }
      const max = (key) => Math.max(...slices.map((s) => s[key]));
      const rows = slices[0].rows.map((_, x) => ({
        h: Math.max(...slices.map((s) => s.rows[x].h)),
        start: slices.every((s) => s.rows[x].start),
      }));
      let g = -1;
      rows.forEach((r, x) => {
        if (r.start || g < 0) {
          g = x;
          r.gh = 0;
        }
        rows[g].gh += r.h;
      });
      items.push({
        slices,
        rows,
        labelH: max("labelH"),
        theadH: max("theadH"),
        tfootH: max("tfootH"),
      });
    }
    return items;
  }

  function layoutPages(rawParts, signH = 0) {
    const parts = mergeGroups(rawParts);
    const [, ph] = pageSize(tpl);
    const contentH = ph - 2 * tpl.margin;
    const capacity = (contentH - 1) * MM;
    const gap = 4 * MM;
    const keep = Boolean(tpl.table.keepDocs);
    const keepTables = Boolean(tpl.table.keepTables);
    const headPx = tpl.headerH * MM;
    const footPx = tpl.footerH * MM;

    function paginate(total) {
      const pages = [];
      let nextNo = 1;
      const capFor = (no) => {
        const hv = visibleOn(tpl.headerMode, tpl.headerPages, no, total);
        const fv = visibleOn(tpl.footerMode, tpl.footerPages, no, total);
        return capacity - (hv ? headPx : 0) - (fv ? footPx : 0);
      };
      // width = عدد الأوراق المتجاورة (أجزاء الجدول العريض)، والمساحة = أضيقها
      const newPage = (width = 1) => {
        const no = nextNo;
        let left = Infinity;
        for (let k = 0; k < width; k++) left = Math.min(left, capFor(no + k));
        nextNo += width;
        const page = { no, width, chunks: [], left };
        pages.push(page);
        return page;
      };

      let page = newPage();
      for (const part of parts) {
        const width = part.slices ? part.slices.length : 1;
        if (page.width !== width) {
          if (page.chunks.length) page = newPage(width);
          else {
            pages.pop();
            nextNo -= page.width;
            page = newPage(width);
          }
        } else if (part.newpage && page.chunks.length) page = newPage(width);
        const count = part.rows.length;

        // الجدول كله لا يتسع فيما بقي من الصفحة لكنه يتسع في صفحة جديدة: ننقله كاملاً
        if (keepTables && page.chunks.length) {
          const whole =
            part.labelH +
            part.theadH +
            part.tfootH +
            part.rows.reduce((sum, r) => sum + r.h, 0);
          let fresh = Infinity;
          for (let k = 0; k < width; k++)
            fresh = Math.min(fresh, capFor(nextNo + k));
          if (whole > page.left && whole <= fresh) page = newPage(width);
        }
        let i = 0;
        let first = true;

        while (i < count) {
          const head = (first ? part.labelH : 0) + part.theadH;
          const need = keep
            ? Math.min(part.rows[i].gh ?? part.rows[i].h, capacity - head)
            : part.rows[i].h;
          if (page.chunks.length && page.left < head + need) {
            page = newPage(width);
            continue;
          }

          let used = head;
          let j = i;
          while (j < count && used + part.rows[j].h <= page.left) {
            used += part.rows[j].h;
            j++;
          }
          // لا نقطع مستنداً في المنتصف: نرجع إلى آخر بداية مستند
          if (keep && j < count && !part.rows[j].start) {
            let b = j;
            while (b > i && !part.rows[b].start) b--;
            if (b > i) {
              for (let x = b; x < j; x++) used -= part.rows[x].h;
              j = b;
            }
          }
          if (j === i) {
            used += part.rows[j].h; // صف أطول من الصفحة: نضعه على أي حال
            j++;
          }

          let foot = false;
          if (j >= count) {
            if (used + part.tfootH <= page.left || j - i <= 1) {
              used += part.tfootH;
              foot = true;
            } else {
              j--; // المجاميع لا تتسع: ننقل آخر صف معها إلى الصفحة التالية
              used -= part.rows[j].h;
            }
          }

          page.chunks.push({ part, from: i, to: j, foot, label: first });
          page.left -= used;
          first = false;
          i = j;
        }
        page.left -= gap;
      }

      // خانات التواقيع بعد آخر جدول، في ورقة عادية (وإن لم تتسع: في صفحة جديدة)
      if (signH) {
        const need = signH + Math.max(0, num(tpl.signY, 8)) * MM;
        if (page.width !== 1 || (page.chunks.length && page.left < need))
          page = newPage(1);
        page.signers = true;
        page.left -= need;
      }
      return { pages, count: nextNo - 1 };
    }

    // عدد الصفحات يؤثر في «الصفحة الأخيرة فقط»، لذلك نكرر الحساب حتى يستقر
    let total = 1;
    let result = paginate(total);
    for (let attempt = 0; attempt < 4 && result.count !== total; attempt++) {
      total = result.count;
      result = paginate(total);
    }
    renderPages(expandPages(result.pages));
  }

  // حرف الصف: A..Z ثم AA, AB ...
  const tileLetter = (n) => {
    let s = "";
    for (n += 1; n > 0; n = Math.floor((n - 1) / 26))
      s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
  };

  // يحوّل الصفحات إلى صفوف عرض: أوراق الجدول العريض متجاورة (A1 A2، ثم B1 B2 ...)،
  // والصفحات العادية كل صفحتين متجاورتين (1 وبجانبها 2، ثم 3 و4 ...)
  function expandPages(pages) {
    const bands = [];
    let single = null;
    let band = 0;
    for (const page of pages) {
      if (page.width > 1) {
        single = null;
        const letter = tileLetter(band++);
        const row = [];
        for (let k = 0; k < page.width; k++) {
          row.push({
            no: page.no + k,
            tile: `${letter}${k + 1}`,
            chunks: page.chunks.map((chunk) => ({
              ...chunk,
              part: chunk.part.slices[k],
            })),
          });
        }
        bands.push(row);
      } else {
        if (!single || single.length >= 2) {
          single = [];
          bands.push(single);
        }
        single.push({
          no: page.no,
          tile: "",
          chunks: page.chunks,
          signers: page.signers,
        });
      }
    }
    return bands;
  }

  // عرض الورقة في المعاينة = أكبر عدد أوراق متجاورة
  const BAND_GAP = 8; // مم بين الأوراق المتجاورة
  let sheetCols = 1;
  function sizeSheet() {
    const [pw] = pageSize(tpl);
    sheet.style.width = `${sheetCols * pw + (sheetCols - 1) * BAND_GAP}mm`;
  }

  // جزء من جدول (رأس الجدول + صفوف من..إلى + المجاميع إن كان الأخير)
  function chunkNode(chunk) {
    const { part } = chunk;
    const wrap = document.createElement("div");
    wrap.className = "pd-tablewrap";
    if (part.zoom) wrap.style.zoom = part.zoom;

    if (chunk.label && part.labelText) {
      const label = document.createElement("div");
      label.className = "pd-part";
      label.textContent = part.labelText;
      wrap.append(label);
    }

    const table = part.table.cloneNode(false);
    const colgroup = part.table.querySelector("colgroup");
    if (colgroup) table.append(colgroup.cloneNode(true));
    if (part.table.tHead) table.append(part.table.tHead.cloneNode(true));
    const tbody = document.createElement("tbody");
    part.rows
      .slice(chunk.from, chunk.to)
      .forEach((row) => tbody.append(row.node.cloneNode(true)));
    table.append(tbody);
    if (chunk.foot && part.table.tFoot)
      table.append(part.table.tFoot.cloneNode(true));
    wrap.append(table);
    return wrap;
  }

  function renderPages(bands) {
    const [pw, ph] = pageSize(tpl);
    const total = bands.reduce((sum, row) => sum + row.length, 0);
    papers.replaceChildren();
    sheetCols = Math.max(1, ...bands.map((row) => row.length));
    sizeSheet();

    for (const row of bands) {
      const bandEl = document.createElement("div");
      bandEl.className = "pd-band";
      bandEl.style.gap = `${BAND_GAP}mm`;
      papers.append(bandEl);
      for (const page of row) {
        const paper = document.createElement("div");
        paper.className = "pd-paper";
        paper.style.width = `${pw}mm`;
        paper.style.height = `${ph}mm`;
        paper.style.padding = `${tpl.margin}mm`;

        const pg = document.createElement("div");
        pg.className = "pd-page";
        pg.dataset.no = String(page.no);
        pg.dataset.total = String(total);
        if (page.tile) pg.dataset.tile = page.tile;
        // ترتيب الورقة أسفل يمينها: رمز الجدول العريض (A1) أو «عدد الصفحات/رقم الصفحة» (9/1)
        if (total > 1) pg.dataset.mark = page.tile || `${total}/${page.no}`;
        // أقل بقليل من ارتفاع الصفحة حتى لا تظهر صفحة فارغة زائدة
        pg.style.height = `${ph - 2 * tpl.margin - 0.4}mm`;

        const zone = (name, label, height, ghost) => {
          const node = document.createElement("div");
          node.className = `pd-zone pd-${name}${ghost ? " pd-ghost" : ""}`;
          node.dataset.zone = name;
          node.dataset.label = ghost
            ? `${label} (لا تظهر في هذه الصفحة)`
            : label;
          node.style.height = `${height}mm`;
          return node;
        };

        const headerShown = visibleOn(
          tpl.headerMode,
          tpl.headerPages,
          page.no,
          total,
        );
        const footerShown = visibleOn(
          tpl.footerMode,
          tpl.footerPages,
          page.no,
          total,
        );

        // الصفحة الأولى تحتفظ دائماً بمنطقتين للتحرير (باهتتان إن لم تظهرا في الطباعة)
        if (headerShown || page.no === 1)
          pg.append(zone("header", "الرأس", tpl.headerH, !headerShown));

        const content = document.createElement("div");
        content.className = "pd-content";
        page.chunks.forEach((chunk) => content.append(chunkNode(chunk)));
        if (page.signers) content.append(signersNode());
        pg.append(content);

        if (footerShown || page.no === 1)
          pg.append(zone("footer", "التذييل", tpl.footerH, !footerShown));

        paper.append(pg);
        paper.insertAdjacentHTML("beforeend", BRAND_HTML);
        if (pg.dataset.mark) paper.append(tileNode(pg.dataset.mark));
        bandEl.append(paper);
      }
    }

    renderWatermark();
    renderItems();
    fillGoto();
  }

  // رمز الورقة (A1، A2 ...) في هامش الورقة العلوي ليسهل تجميع الأوراق
  function tileNode(text) {
    const node = document.createElement("div");
    node.className = "pd-tile";
    node.textContent = text;
    // التنسيق داخل العنصر نفسه حتى يظهر في الطباعة وملف PDF دائماً
    node.style.cssText =
      "position:absolute;right:5mm;bottom:2.5mm;z-index:7;direction:ltr;unicode-bidi:isolate;" +
      'font-family:"Segoe UI",Arial,sans-serif;font-size:7pt;letter-spacing:0.05em;color:#9aa3b2;';
    return node;
  }

  /* ---------- لوحة الأعمدة: إخفاء عمود أو تحديد عرضه بالمليمتر ---------- */
  const colsBox = q(".pd-cols");

  // يعرض العرض التلقائي (بالمليمتر) داخل الخانات الفارغة
  function showAutoWidths() {
    colsBox.querySelectorAll("[data-colw]").forEach((input) => {
      const px = autoWidths[input.dataset.colw];
      input.placeholder = px ? `${Math.round(px / MM)}` : "تلقائي";
    });
  }

  function renderColumnsPanel() {
    colsBox.replaceChildren();
    const title = document.createElement("h4");
    title.textContent = "أعمدة الجدول";
    colsBox.append(title);

    const amountRow = document.createElement("label");
    amountRow.className = "pd-pf";
    amountRow.textContent =
      "عرض أعمدة المبالغ (مدين / دائن) بالمليمتر — متساوية دائماً";
    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.min = "8";
    amountInput.max = "120";
    amountInput.step = "1";
    amountInput.placeholder = "تلقائي";
    amountInput.dataset.amount = "1";
    amountInput.value = prefs.amountMm || "";
    amountRow.append(amountInput);
    colsBox.append(amountRow);

    const hint = document.createElement("p");
    hint.className = "pd-hint";
    hint.textContent =
      "ألغِ العلامة لحذف العمود من المطبوع (أو مرّر الفأرة على عنوانه في الورقة واضغط ×). وعلامة «الجدول» تحذف أعمدته كلها مرة واحدة. واكتب عرضه بالمليمتر في الخانة (الرقم الباهت هو العرض الحالي)، أو اتركها فارغة للتلقائي. يُحفظ هذا لهذا الكشف.";
    colsBox.append(hint);

    source.tables.forEach((table, t) => {
      const labels = columnLabels(table);
      if (source.tables.length > 1) {
        const head = document.createElement("label");
        head.className = "pd-colrow pd-colgroup";
        const all = document.createElement("input");
        all.type = "checkbox";
        all.dataset.table = String(t);
        const shown = labels.filter((label) => !prefs.hidden[label]).length;
        all.checked = shown > 0;
        all.indeterminate = shown > 0 && shown < labels.length;
        const name = document.createElement("span");
        name.textContent = `الجدول ${t + 1}: ${labels.slice(0, 3).join("، ")}${labels.length > 3 ? "..." : ""}`;
        name.title = labels.join("، ");
        head.append(all, name);
        colsBox.append(head);
      }
      for (const label of labels) {
        const row = document.createElement("div");
        row.className = "pd-colrow";

        const check = document.createElement("input");
        check.type = "checkbox";
        check.checked = !prefs.hidden[label];
        check.dataset.col = label;

        const name = document.createElement("span");
        name.textContent = label;
        name.title = label;

        const width = document.createElement("input");
        width.type = "number";
        width.min = "5";
        width.max = "400";
        width.step = "1";
        width.dataset.colw = label;
        width.value = prefs.mm[label] || "";

        row.append(check, name, width);
        colsBox.append(row);
      }
    });

    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "btn btn-light pd-cols-reset";
    reset.textContent = "إظهار كل الأعمدة وإعادة العرض";
    colsBox.append(reset);
    showAutoWidths();
  }

  // الأرقام تُطبَّق عند الانتهاء من الكتابة (وليس مع كل رقم)
  colsBox.addEventListener("change", (e) => {
    const check = e.target.closest("[data-col]");
    const group = e.target.closest("[data-table]");
    const width = e.target.closest("[data-colw]");
    const amount = e.target.closest("[data-amount]");

    if (check || group) {
      const labels = check
        ? [check.dataset.col]
        : columnLabels(source.tables[Number(group.dataset.table)]);
      if (!setHidden(labels, !(check || group).checked)) {
        renderColumnsPanel();
        return;
      }
      renderColumnsPanel();
    } else if (width) {
      const value = num(width.value, 0);
      if (value >= 5) prefs.mm[width.dataset.colw] = value;
      else {
        delete prefs.mm[width.dataset.colw];
        width.value = "";
      }
    } else if (amount) {
      const value = num(amount.value, 0);
      prefs.amountMm = value >= 8 ? value : 0;
      if (!prefs.amountMm) amount.value = "";
    } else {
      return;
    }

    savePrefs();
    applyPage(true);
  });

  // إخفاء أعمدة أو إظهارها (لا نسمح بحذف كل أعمدة كل الجداول)
  function setHidden(labels, hide) {
    const before = { ...prefs.hidden };
    for (const label of labels) {
      if (hide) prefs.hidden[label] = true;
      else delete prefs.hidden[label];
    }
    const all = source.tables.flatMap((table) => columnLabels(table));
    if (all.every((name) => prefs.hidden[name])) {
      prefs.hidden = before;
      showToast("يجب أن يبقى عمود واحد على الأقل", "delete");
      return false;
    }
    return true;
  }

  /* ---------- زر حذف العمود من المعاينة: مرّر الفأرة على عنوان العمود ثم اضغط × ---------- */
  const colX = document.createElement("button");
  colX.type = "button";
  colX.className = "pd-colx";
  colX.textContent = "×";
  colX.hidden = true;
  overlay.append(colX);
  let colXTimer = null;
  const hideColX = () => {
    clearTimeout(colXTimer);
    colXTimer = setTimeout(() => (colX.hidden = true), 250);
  };

  stage.addEventListener("pointerover", (e) => {
    const th = e.target.closest(".pd-page th[data-pd-cols]");
    if (!th || !editing()) return hideColX();
    clearTimeout(colXTimer);
    const r = th.getBoundingClientRect();
    const labels = th.dataset.pdCols.split("\n");
    colX.dataset.cols = th.dataset.pdCols;
    colX.title = `حذف العمود: ${labels.join("، ")}`;
    colX.style.left = `${r.left + 2}px`;
    colX.style.top = `${r.top + 2}px`;
    colX.hidden = false;
  });
  stage.addEventListener("pointerleave", hideColX);
  stage.addEventListener("scroll", () => (colX.hidden = true));
  colX.addEventListener("pointerenter", () => clearTimeout(colXTimer));
  colX.addEventListener("pointerleave", hideColX);
  colX.addEventListener("click", () => {
    colX.hidden = true;
    if (!setHidden(colX.dataset.cols.split("\n"), true)) return;
    savePrefs();
    renderColumnsPanel();
    applyPage(true);
    showToast("حُذف العمود من الطباعة (تعيده من «أعمدة الجدول»)");
  });

  colsBox.addEventListener("click", (e) => {
    if (!e.target.closest(".pd-cols-reset")) return;
    prefs = { hidden: {}, mm: {}, amountMm: 0, hideSigners: false };
    savePrefs();
    renderColumnsPanel();
    renderSignersPanel();
    applyPage(true);
  });

  /* ---------- خانات التواقيع: إظهار/إخفاء، تعديل المنصب والاسم، حذف وإضافة (لهذه الطباعة فقط) ---------- */
  const signBox = document.createElement("div");
  signBox.className = "pd-box pd-signbox";
  colsBox.after(signBox);

  function renderSignersPanel() {
    signBox.replaceChildren();
    const title = document.createElement("h4");
    title.textContent = "خانات التواقيع";
    signBox.append(title);

    const showRow = document.createElement("label");
    showRow.className = "pd-colrow pd-colgroup";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.dataset.signShow = "1";
    check.checked = !prefs.hideSigners;
    const showText = document.createElement("span");
    showText.textContent = "إظهار خانات التواقيع في هذا الكشف";
    showRow.append(check, showText);
    signBox.append(showRow);

    signers.forEach((s, i) => {
      const row = document.createElement("div");
      row.className = "pd-signrow";
      const pos = document.createElement("input");
      pos.type = "text";
      pos.autocomplete = "off";
      pos.placeholder = "المنصب";
      pos.value = s.position;
      pos.dataset.signPos = String(i);
      const name = document.createElement("input");
      name.type = "text";
      name.autocomplete = "off";
      name.placeholder = "الاسم";
      name.value = s.name;
      name.dataset.signName = String(i);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "pd-signdel";
      del.textContent = "×";
      del.title = "حذف هذا التوقيع من هذه الطباعة";
      del.dataset.signDel = String(i);
      row.append(pos, name, del);
      signBox.append(row);
    });

    const btns = document.createElement("div");
    btns.className = "pd-btns";
    btns.style.marginTop = "8px";
    const add = document.createElement("button");
    add.type = "button";
    add.className = "btn btn-light";
    add.dataset.signAdd = "1";
    add.textContent = "+ توقيع";
    btns.append(add);
    if (originalSigners().length) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "btn btn-light";
      restore.dataset.signRestore = "1";
      restore.textContent = "إرجاع التواقيع الأصلية";
      btns.append(restore);
    }
    signBox.append(btns);

    const hint = document.createElement("p");
    hint.className = "pd-hint";
    hint.textContent =
      "تعديل المنصب أو الاسم أو حذفه هنا (أو بالضغط على × فوق التوقيع في الورقة) يخص هذه الطباعة فقط. ولتغيير الأسماء دائماً للموازين والسجلات: «إضافات ← التواقيع الثابتة». الترتيب من اليمين، واسحب الخانات في الورقة للأعلى أو الأسفل.";
    signBox.append(hint);
  }

  // الكتابة: تحديث الورقة بعد توقف قصير (وليس مع كل حرف)
  let signTimer = null;
  signBox.addEventListener("input", (e) => {
    const pos = e.target.closest("[data-sign-pos]");
    const name = e.target.closest("[data-sign-name]");
    if (!pos && !name) return;
    const s =
      signers[Number((pos ?? name).dataset[pos ? "signPos" : "signName"])];
    if (!s) return;
    if (pos) s.position = pos.value;
    else s.name = name.value;
    clearTimeout(signTimer);
    signTimer = setTimeout(() => applyPage(true), 300);
  });

  signBox.addEventListener("change", (e) => {
    if (!e.target.closest("[data-sign-show]")) return;
    prefs.hideSigners = !e.target.checked;
    savePrefs();
    applyPage(true);
  });

  function removeSigner(i) {
    if (!signers[i]) return;
    signers.splice(i, 1);
    renderSignersPanel();
    applyPage(true);
  }

  signBox.addEventListener("click", (e) => {
    const del = e.target.closest("[data-sign-del]");
    if (del) return removeSigner(Number(del.dataset.signDel));
    if (e.target.closest("[data-sign-add]")) {
      signers.push({ position: "", name: "" });
      if (prefs.hideSigners) {
        prefs.hideSigners = false;
        savePrefs();
      }
      renderSignersPanel();
      signBox.querySelector(`[data-sign-pos="${signers.length - 1}"]`)?.focus();
      return;
    }
    if (e.target.closest("[data-sign-restore]")) {
      signers = originalSigners();
      renderSignersPanel();
      applyPage(true);
    }
  });

  /* ---------- زر حذف التوقيع من المعاينة: مرّر الفأرة على التوقيع ثم اضغط × ---------- */
  const signX = document.createElement("button");
  signX.type = "button";
  signX.className = "pd-colx";
  signX.textContent = "×";
  signX.hidden = true;
  overlay.append(signX);
  let signXTimer = null;
  const hideSignX = () => {
    clearTimeout(signXTimer);
    signXTimer = setTimeout(() => (signX.hidden = true), 250);
  };
  stage.addEventListener("pointerover", (e) => {
    const one = e.target.closest(".pd-page .pd-signer[data-signer]");
    if (!one || !editing()) return hideSignX();
    clearTimeout(signXTimer);
    const r = one.getBoundingClientRect();
    const s = signers[Number(one.dataset.signer)];
    signX.dataset.signer = one.dataset.signer;
    signX.title = `حذف التوقيع من هذه الطباعة: ${[s?.position, s?.name].filter(Boolean).join(" — ")}`;
    signX.style.left = `${r.left - 10}px`;
    signX.style.top = `${r.top - 10}px`;
    signX.hidden = false;
  });
  stage.addEventListener("pointerleave", hideSignX);
  stage.addEventListener("scroll", () => (signX.hidden = true));
  signX.addEventListener("pointerenter", () => clearTimeout(signXTimer));
  signX.addEventListener("pointerleave", hideSignX);
  signX.addEventListener("click", () => {
    signX.hidden = true;
    removeSigner(Number(signX.dataset.signer));
    showToast("حُذف التوقيع من هذه الطباعة (تعيده من «خانات التواقيع»)");
  });

  // نقرتان على التوقيع في الورقة: الانتقال إلى خانته للتعديل
  stage.addEventListener("dblclick", (e) => {
    const one = editing()
      ? e.target.closest(".pd-page .pd-signer[data-signer]")
      : null;
    if (!one) return;
    const input = signBox.querySelector(
      `[data-sign-name="${one.dataset.signer}"]`,
    );
    input?.scrollIntoView({ block: "center" });
    input?.focus();
    input?.select();
  });

  const getItem = (id) => tpl.items.find((item) => item.id === id);
  const editing = () => overlay.classList.contains("pd-edit");

  /* ---------- حالة "غير محفوظ" ---------- */
  const updateDirty = () => {
    q(".pd-dirty").textContent = dirty ? "● تعديلات غير محفوظة" : "";
  };
  const markDirty = () => {
    dirty = true;
    updateDirty();
  };

  /* ---------- تطبيق إعدادات الصفحة ---------- */
  function updateScaleBox() {
    const fitTo = (width) =>
      Math.min(2, Math.max(0.2, (stage.clientWidth - 48) / width));
    const z =
      zoomMode === "fit"
        ? Math.min(1.5, fitTo(sheet.offsetWidth))
        : zoomMode === "page"
          ? fitTo(pageSize(tpl)[0] * MM)
          : num(zoomMode, 1);
    sheet.style.transform = `scale(${z})`;
    scaleBox.style.width = `${sheet.offsetWidth * z}px`;
    scaleBox.style.height = `${sheet.offsetHeight * z}px`;
  }

  function applyPage(rebuild = true) {
    sizeSheet();

    const t = tpl.table;
    inner.style.setProperty("--pd-fs", `${t.fontSize}pt`);
    inner.style.setProperty("--pd-head-bg", t.headBg);
    inner.style.setProperty("--pd-head-color", t.headColor);
    inner.style.setProperty("--pd-border", t.border);
    inner.classList.toggle("pd-zebra", Boolean(t.zebra));

    if (rebuild) buildBody();
    updateScaleBox();
  }

  /* ---------- عناصر الرأس والتذييل ---------- */
  function buildItem(item, info) {
    const node = document.createElement("div");
    node.className = `pd-item pd-${item.type}`;
    node.dataset.id = item.id;
    node.style.left = `${item.x}mm`;
    node.style.top = `${item.y}mm`;
    node.style.width = `${item.w}mm`;

    if (item.type === "text") {
      node.textContent = fill(item.text, ctx, info);
      node.style.fontFamily = `${item.font}, Tahoma, Arial, sans-serif`;
      node.style.fontSize = `${item.size}pt`;
      node.style.fontWeight = item.bold ? "700" : "400";
      node.style.fontStyle = item.italic ? "italic" : "normal";
      node.style.textDecoration = item.underline ? "underline" : "none";
      node.style.color = item.color;
      node.style.textAlign = item.align;
      node.style.opacity = String(item.opacity ?? 1);
      if (item.rotate) node.style.transform = `rotate(${item.rotate}deg)`;
    } else if (item.type === "image") {
      node.style.height = `${item.h}mm`;
      node.style.opacity = String(item.opacity ?? 1);
      if (item.rotate) node.style.transform = `rotate(${item.rotate}deg)`;
      const img = document.createElement("img");
      img.src = item.src;
      img.alt = "";
      img.draggable = false;
      node.appendChild(img);
    } else if (item.type === "logo") {
      // بدون أي خلفية حتى يبقى الشعار شفافاً كما هو
      node.classList.add("pd-image");
      node.style.height = `${item.h}mm`;
      node.style.background = "transparent";
      node.style.opacity = String(item.opacity ?? 1);
      const src = logoSrc(item, ctx.logos);
      if (src) {
        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        img.draggable = false;
        img.style.cssText =
          "display:block;width:100%;height:100%;object-fit:contain;background:transparent";
        node.appendChild(img);
      } else {
        // لا يوجد شعار محفوظ: مكان فارغ يظهر في التحرير فقط ولا يُطبع
        node.classList.add("pd-logo-empty");
        node.style.cssText +=
          ";border:1px dashed #9aa5b1;color:#8a96a3;font-size:8pt;display:flex;align-items:center;justify-content:center;text-align:center;white-space:normal";
        node.textContent = "الشعار";
      }
    } else {
      node.style.height = `${item.thick}mm`;
      node.style.background = item.color;
    }
    return node;
  }

  function markSelected() {
    inner
      .querySelectorAll(".pd-selected")
      .forEach((node) => node.classList.remove("pd-selected"));
    inner.querySelectorAll(".pd-handle").forEach((node) => node.remove());
    if (!selectedId) return;
    const node = inner.querySelector(`.pd-item[data-id="${selectedId}"]`);
    if (!node) return;
    node.classList.add("pd-selected");
    const handle = document.createElement("span");
    handle.className = "pd-handle";
    node.appendChild(handle);
  }

  function renderItems() {
    inner.querySelectorAll(".pd-zone[data-zone]").forEach((zone) => {
      const page = zone.closest(".pd-page");
      const info = {
        no: Number(page.dataset.no),
        total: Number(page.dataset.total),
      };
      zone.replaceChildren(
        ...tpl.items
          .filter((item) => item.zone === zone.dataset.zone)
          .map((item) => buildItem(item, info)),
      );
    });
    markSelected();
    updateScaleBox();
  }

  /* ---------- لوحة خصائص العنصر ---------- */
  function renderProps() {
    const item = getItem(selectedId);
    if (!item) {
      propsBox.innerHTML = `<h4>خصائص العنصر</h4>
        <p class="pd-hint">اضغط على أي عنصر في الورقة لتعديله، أو أضف عنصراً جديداً من الأعلى.</p>`;
      return;
    }

    const pos = `
      <label class="pd-pf">المنطقة
        <select data-k="zone">${options([
          ["header", "الرأس"],
          ["footer", "التذييل"],
        ])}</select></label>
      <label class="pd-pf">العرض (مم)
        <input data-k="w" data-t="num" type="number" step="0.5" min="3" /></label>
      <label class="pd-pf">المسافة من اليسار (مم)
        <input data-k="x" data-t="num" type="number" step="0.5" /></label>
      <label class="pd-pf">المسافة من الأعلى (مم)
        <input data-k="y" data-t="num" type="number" step="0.5" /></label>`;

    let specific = "";
    if (item.type === "text") {
      specific = `
        <label class="pd-pf wide">النص
          <textarea data-k="text" rows="3"></textarea></label>
        <label class="pd-pf">الخط
          <select data-k="font">${options(FONTS.map((f) => [f, f]))}</select></label>
        <label class="pd-pf">الحجم (pt)
          <input data-k="size" data-t="num" type="number" min="4" max="72" step="1" /></label>
        <label class="pd-pf">اللون
          <input data-k="color" type="color" /></label>
        <label class="pd-pf">المحاذاة
          <select data-k="align">${options([
            ["right", "يمين"],
            ["center", "وسط"],
            ["left", "يسار"],
          ])}</select></label>
        <label class="pd-pf">الشفافية (0.05–1)
          <input data-k="opacity" data-t="num" type="number" min="0.05" max="1" step="0.05" /></label>
        <label class="pd-pf">الدوران (درجة)
          <input data-k="rotate" data-t="num" type="number" min="-90" max="90" step="5" /></label>
        <label class="pd-pf pd-ck"><input data-k="bold" data-t="bool" type="checkbox" /> عريض</label>
        <label class="pd-pf pd-ck"><input data-k="italic" data-t="bool" type="checkbox" /> مائل</label>
        <label class="pd-pf pd-ck"><input data-k="underline" data-t="bool" type="checkbox" /> تحته خط</label>`;
    } else if (item.type === "image") {
      specific = `
        <label class="pd-pf">الارتفاع (مم)
          <input data-k="h" data-t="num" type="number" min="3" step="0.5" /></label>
        <label class="pd-pf">الدوران (درجة)
          <input data-k="rotate" data-t="num" type="number" min="-180" max="180" step="5" /></label>
        <label class="pd-pf">الشفافية (0.05–1)
          <input data-k="opacity" data-t="num" type="number" min="0.05" max="1" step="0.05" /></label>
        <label class="pd-pf pd-ck"><input class="pd-lock" type="checkbox" checked /> حفظ النسبة</label>
        <button class="btn btn-light pd-replace wide" type="button">تغيير الصورة</button>`;
    } else if (item.type === "logo") {
      specific = `
        <label class="pd-pf wide">أي شعار
          <select data-k="source">${options([
            ["auto", "تلقائي: الكل = شعار الكلية، الجهة = شعارها"],
            ["org", "شعار الكلية دائماً"],
            ["dept", "شعار الجهة المستفيدة فقط"],
          ])}</select></label>
        <label class="pd-pf">الارتفاع (مم)
          <input data-k="h" data-t="num" type="number" min="3" step="0.5" /></label>
        <label class="pd-pf">الشفافية (0.05–1)
          <input data-k="opacity" data-t="num" type="number" min="0.05" max="1" step="0.05" /></label>
        <label class="pd-pf pd-ck"><input class="pd-lock" type="checkbox" checked /> حفظ النسبة</label>`;
    } else {
      specific = `
        <label class="pd-pf">السماكة (مم)
          <input data-k="thick" data-t="num" type="number" min="0.1" step="0.1" /></label>
        <label class="pd-pf">اللون
          <input data-k="color" type="color" /></label>`;
    }

    const titles = { text: "نص", image: "صورة", line: "خط", logo: "الشعار" };
    propsBox.innerHTML = `
      <h4>خصائص ${titles[item.type]}</h4>
      <div class="pd-grid">${specific}${pos}</div>
      ${
        item.type === "logo"
          ? `<p class="pd-hint">${ctx.logos.isAll ? "المختار الآن «الكل»" : `المختار الآن «${esc(ctx.dept)}»`}. شعار الكلية يُغيَّر من «الإعدادات»، وشعار الجهة من صفحة «الأوليات». اسحب الشعار لتحريكه، واسحب المربع الأزرق لتكبيره أو تصغيره.</p>`
          : ""
      }
      ${
        item.type === "text"
          ? `<p class="pd-hint">يمكنك كتابة: {العنوان} {المؤسسة} {الجهة المستفيدة} {التاريخ} {الملاحظة} {الصفحة} {عدد الصفحات}${Object.keys(
              ctx.fields ?? {},
            )
              .map((k) => ` {${k}}`)
              .join("")} فتُستبدل بالقيم الحالية.</p>`
          : ""
      }
      <div class="pd-actions">
        <button class="btn btn-light pd-center-h" type="button">توسيط أفقي</button>
      </div>
      <div class="pd-actions">
        <button class="btn btn-light pd-dup" type="button">نسخ</button>
        <button class="btn btn-light pd-rm" type="button">حذف العنصر</button>
      </div>`;

    propsBox.querySelectorAll("[data-k]").forEach((input) => {
      const value = item[input.dataset.k];
      if (input.type === "checkbox") input.checked = Boolean(value);
      else input.value = value ?? "";
    });
  }

  function select(id) {
    selectedId = id;
    markSelected();
    renderProps();
  }

  function removeSelected() {
    if (!selectedId) return;
    tpl.items = tpl.items.filter((item) => item.id !== selectedId);
    markDirty();
    select(null);
    renderItems();
  }

  /* ---------- تعديل الخصائص (العنصر / الصفحة / الجدول) ---------- */
  function readValue(input) {
    if (input.type === "checkbox") return input.checked;
    if (input.dataset.t === "num") return num(input.value, NaN);
    return input.value;
  }

  function onField(e) {
    const input = e.target;
    const key = input.dataset?.k;
    if (!key) return;

    const value = readValue(input);
    if (typeof value === "number" && Number.isNaN(value)) return; // حقل فارغ أثناء الكتابة

    const group = input.dataset.g;
    if (group === "wm") {
      if (key === "opacity" && (value < 0.05 || value > 1)) return;
      tpl.watermark[key] = value;
      markDirty();
      renderWatermark();
      return;
    }
    if (group === "page") {
      if (key === "margin" && (value < 0 || value > 40)) return;
      tpl[key] = value;
      markDirty();
      syncRepeatUI();
      applyPage(true);
      return;
    }
    if (group === "table") {
      tpl.table[key] = value;
      markDirty();
      applyPage(
        [
          "fontSize",
          "wide",
          "repeat",
          "equalRows",
          "keepDocs",
          "keepTables",
        ].includes(key),
      );
      return;
    }

    const item = getItem(selectedId);
    if (!item) return;
    if (typeof value === "number" && key in MIN && value < MIN[key]) return;
    if (key === "opacity" && (value < 0.05 || value > 1)) return;

    const prevRatio = item.w / (item.h || 1);
    item[key] = value;

    // الشعار: حفظ النسبة الحالية بين العرض والارتفاع
    if (
      item.type === "logo" &&
      (key === "w" || key === "h") &&
      propsBox.querySelector(".pd-lock")?.checked
    ) {
      const k = prevRatio;
      if (key === "w") item.h = round(value / k);
      else item.w = round(value * k);
      propsBox.querySelector('[data-k="w"]').value = item.w;
      propsBox.querySelector('[data-k="h"]').value = item.h;
    }

    // صورة: حفظ النسبة بين العرض والارتفاع
    if (
      item.type === "image" &&
      (key === "w" || key === "h") &&
      propsBox.querySelector(".pd-lock")?.checked
    ) {
      if (key === "w") item.h = round(value / item.ratio);
      else item.w = round(value * item.ratio);
      propsBox.querySelector('[data-k="w"]').value = item.w;
      propsBox.querySelector('[data-k="h"]').value = item.h;
    }

    markDirty();
    renderItems();
  }
  overlay.addEventListener("input", onField);
  overlay.addEventListener("change", onField);

  /* ---------- القوائم والحقول العلوية ---------- */
  function fillTplSelect() {
    tplSelect.replaceChildren(
      ...templates.map((t) => new Option(t.name, t.id)),
    );
    tplSelect.value = tpl.id;
  }

  // خانة أرقام الصفحات تظهر فقط عند اختيار «صفحات معينة»
  function syncRepeatUI() {
    overlay.querySelectorAll(".pd-pages-input").forEach((label) => {
      const mode = tpl[`${label.dataset.for}Mode`];
      label.style.display = mode === "custom" ? "" : "none";
    });
  }

  function syncControls() {
    overlay.querySelectorAll("[data-g]").forEach((input) => {
      const source =
        input.dataset.g === "table"
          ? tpl.table
          : input.dataset.g === "wm"
            ? tpl.watermark
            : tpl;
      const value = source[input.dataset.k];
      if (input.type === "checkbox") input.checked = Boolean(value);
      else input.value = value ?? "";
    });
    nameInput.value = tpl.name;
    fillTplSelect();
    syncRepeatUI();
  }

  function loadTemplate(id) {
    const found = templates.find((t) => t.id === id) ?? templates[0];
    tpl = normalize(clone(found));
    selectedId = null;
    dirty = false;
    try {
      localStorage.setItem(LAST_KEY, tpl.id);
    } catch {
      /* لا يهم */
    }
    syncControls();
    applyPage();
    renderProps();
    updateDirty();
  }

  tplSelect.addEventListener("change", () => loadTemplate(tplSelect.value));
  nameInput.addEventListener("input", () => {
    tpl.name = nameInput.value;
    markDirty();
  });

  q(".pd-zoom").addEventListener("change", (e) => {
    zoomMode = e.target.value;
    updateScaleBox();
  });

  /* ---------- الانتقال إلى صفحة وتكبيرها ---------- */
  const gotoSelect = q(".pd-goto");
  function fillGoto() {
    const list = [...inner.querySelectorAll(".pd-page")];
    gotoSelect.innerHTML = list
      .map((pg) => {
        const no = pg.dataset.no;
        const text = pg.dataset.tile
          ? `${pg.dataset.tile} · صفحة ${no}`
          : `صفحة ${no}`;
        return `<option value="${no}">${text} من ${pg.dataset.total}</option>`;
      })
      .join("");
  }

  // يمرّر المعاينة حتى تظهر الصفحة في أعلى الشاشة، ويميّزها لحظة
  function scrollToPage(no) {
    const paper = inner
      .querySelector(`.pd-page[data-no="${no}"]`)
      ?.closest(".pd-paper");
    if (!paper) return;
    const pr = paper.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    stage.scrollBy({
      left: pr.left - sr.left - 20,
      top: pr.top - sr.top - 16,
      behavior: "smooth",
    });
    paper.classList.remove("pd-flash");
    void paper.offsetWidth;
    paper.classList.add("pd-flash");
    gotoSelect.value = String(no);
  }

  gotoSelect.addEventListener("change", (e) => scrollToPage(e.target.value));

  // نقرتان على أي صفحة: تكبيرها لتملأ الشاشة، ونقرتان مرة أخرى: العودة لعرض كل الصفحات
  stage.addEventListener("dblclick", (e) => {
    if (e.target.closest(".pd-item")) return;
    const page = e.target.closest(".pd-paper")?.querySelector(".pd-page");
    if (!page) return;
    zoomMode = zoomMode === "page" ? "fit" : "page";
    q(".pd-zoom").value = zoomMode;
    updateScaleBox();
    requestAnimationFrame(() => scrollToPage(page.dataset.no));
  });

  /* ---------- حفظ التصاميم وحذفها ---------- */
  function save(asNew) {
    const name = nameInput.value.trim();
    if (!name) return showToast("اكتب اسم التصميم أولاً", "delete");

    const copy = clone(tpl);
    copy.name = name;
    if (asNew) {
      copy.id = uid();
      if (templates.some((t) => t.name === name)) copy.name = `${name} (نسخة)`;
    }

    const saved = readSaved();
    const index = saved.findIndex((t) => t.id === copy.id);
    if (index >= 0) saved[index] = copy;
    else saved.push(copy);
    if (!writeSaved(saved)) return;

    templates = allTemplates();
    tpl.id = copy.id;
    tpl.name = copy.name;
    dirty = false;
    try {
      localStorage.setItem(LAST_KEY, tpl.id);
    } catch {
      /* لا يهم */
    }
    syncControls();
    updateDirty();
    showToast(`تم حفظ التصميم «${tpl.name}»`, "success");
  }

  q(".pd-save").addEventListener("click", () => save(false));
  q(".pd-saveas").addEventListener("click", () => save(true));

  const delButton = q(".pd-del");
  delButton.addEventListener("click", () => {
    // ضغطتان: الأولى تطلب التأكيد، والثانية تحذف
    if (!deleteArmed) {
      deleteArmed = true;
      delButton.textContent = "اضغط للتأكيد";
      deleteTimer = setTimeout(() => {
        deleteArmed = false;
        delButton.textContent = "حذف التصميم";
      }, 3000);
      return;
    }
    clearTimeout(deleteTimer);
    deleteArmed = false;
    delButton.textContent = "حذف التصميم";

    const saved = readSaved();
    if (!saved.some((t) => t.id === tpl.id))
      return showToast("هذا التصميم غير محفوظ أصلاً", "delete");
    if (!writeSaved(saved.filter((t) => t.id !== tpl.id))) return;

    const removed = tpl.name;
    templates = allTemplates();
    loadTemplate("default");
    showToast(`تم حذف التصميم «${removed}»`, "delete");
  });

  /* ---------- إضافة العناصر ---------- */
  // المنطقة التي تُضاف إليها العناصر الجديدة: الرأس أو التذييل
  const addZone = () => q(".pd-add-zone").value;
  // العنصر الجديد في التذييل يُوضع تحت آخر عنصر موجود حتى لا يتراكب عليه
  const startY = (zone) => {
    if (zone !== "footer") return 2;
    const ys = tpl.items
      .filter((item) => item.zone === "footer")
      .map((item) => item.y);
    return ys.length
      ? Math.max(0, Math.min(tpl.footerH - 4, round(Math.max(...ys) + 5)))
      : 2;
  };

  q(".pd-add-text").addEventListener("click", () => {
    const zone = addZone();
    const w = Math.min(80, contentWidth(tpl));
    const item = textItem({
      zone,
      x: round((contentWidth(tpl) - w) / 2),
      y: startY(zone),
      w,
      text: "نص جديد",
      size: 12,
    });
    tpl.items.push(item);
    markDirty();
    renderItems();
    select(item.id);
  });

  q(".pd-add-line").addEventListener("click", () => {
    const zone = addZone();
    const item = {
      id: uid(),
      zone,
      type: "line",
      x: 0,
      y: zone === "footer" ? 1 : Math.max(0, tpl.headerH - 3),
      w: contentWidth(tpl),
      thick: 0.5,
      color: "#000000",
    };
    tpl.items.push(item);
    markDirty();
    renderItems();
    select(item.id);
  });

  q(".pd-add-logo").addEventListener("click", () => {
    const zone = addZone();
    const item = logoItem(contentWidth(tpl), { zone, y: startY(zone) });
    tpl.items.push(item);
    markDirty();
    renderItems();
    select(item.id);
  });

  let replacingId = null;
  q(".pd-add-image").addEventListener("click", () => {
    replacingId = null;
    fileInput.value = "";
    fileInput.click();
  });
  propsBox.addEventListener("click", (e) => {
    if (e.target.closest(".pd-replace")) {
      replacingId = selectedId;
      fileInput.value = "";
      fileInput.click();
    }
    if (e.target.closest(".pd-rm")) removeSelected();
    if (e.target.closest(".pd-center-h")) {
      const item = getItem(selectedId);
      if (!item) return;
      item.x = round((contentWidth(tpl) - item.w) / 2);
      markDirty();
      renderItems();
      renderProps();
    }
    if (e.target.closest(".pd-dup")) {
      const item = getItem(selectedId);
      if (!item) return;
      const copy = {
        ...clone(item),
        id: uid(),
        x: round(item.x + 5),
        y: round(item.y + 3),
      };
      tpl.items.push(copy);
      markDirty();
      renderItems();
      select(copy.id);
    }
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      const { src, ratio } = await readImage(file);
      const existing = replacingId ? getItem(replacingId) : null;
      if (existing) {
        existing.src = src;
        existing.ratio = ratio;
        existing.h = round(existing.w / ratio);
        select(existing.id);
      } else {
        const w = 28;
        const zone = addZone();
        const item = {
          id: uid(),
          zone,
          type: "image",
          x: 0,
          y: startY(zone),
          w,
          h: round(w / ratio),
          src,
          ratio,
          rotate: 0,
          opacity: 1,
        };
        tpl.items.push(item);
        select(item.id);
      }
      markDirty();
      renderItems();
    } catch {
      showToast("تعذّر قراءة الصورة", "delete");
    }
  });

  /* ---------- العلامة المائية ---------- */
  function renderWatermark() {
    const wm = tpl.watermark;
    inner.querySelectorAll(".pd-page").forEach((page) => {
      page.querySelectorAll(":scope > .pd-wm").forEach((node) => node.remove());
      if (!wm.on || (!wm.text.trim() && !wm.src)) return;

      const box = document.createElement("div");
      box.className = "pd-wm";
      box.style.opacity = String(wm.opacity);
      box.style.transform = `rotate(${wm.rotate}deg)`;

      if (wm.src) {
        const img = document.createElement("img");
        img.src = wm.src;
        img.alt = "";
        img.style.width = `${wm.w}mm`;
        box.append(img);
      }
      if (wm.text.trim()) {
        const text = document.createElement("div");
        text.className = "pd-wm-text";
        text.textContent = fill(wm.text, ctx, {
          no: Number(page.dataset.no),
          total: Number(page.dataset.total),
        });
        text.style.fontSize = `${wm.size}pt`;
        text.style.color = wm.color;
        text.style.fontWeight = wm.bold ? "700" : "400";
        box.append(text);
      }
      page.append(box);
    });
  }

  const wmFile = q(".pd-wm-file");
  q(".pd-wm-image").addEventListener("click", () => {
    wmFile.value = "";
    wmFile.click();
  });
  wmFile.addEventListener("change", async () => {
    const file = wmFile.files[0];
    if (!file) return;
    try {
      const { src, ratio } = await readImage(file, 800);
      Object.assign(tpl.watermark, { src, ratio, on: true });
      syncControls();
      markDirty();
      renderWatermark();
    } catch {
      showToast("تعذّر قراءة الصورة", "delete");
    }
  });
  q(".pd-wm-clear").addEventListener("click", () => {
    tpl.watermark.src = "";
    markDirty();
    renderWatermark();
  });

  /* ---------- السحب: تحريك وتغيير العرض ---------- */
  let drag = null;

  function onMove(e) {
    if (!drag) return;
    const dx = (e.clientX - drag.sx) / drag.pxPerMm;
    const dy = (e.clientY - drag.sy) / drag.pxPerMm;
    const { item, nodes } = drag;
    const maxX = contentWidth(tpl) - 2;

    if (drag.mode === "move") {
      item.x = round(Math.min(maxX, Math.max(-item.w + 2, drag.x + dx)));
      item.y = round(Math.max(0, drag.y + dy));
      nodes.forEach((n) => {
        n.style.left = `${item.x}mm`;
        n.style.top = `${item.y}mm`;
      });
    } else {
      item.w = round(Math.max(MIN.w, drag.w + dx));
      const ratioed =
        (item.type === "image" && item.ratio) || item.type === "logo";
      if (item.type === "logo")
        item.h = round(Math.max(MIN.h, (drag.h * item.w) / drag.w));
      else if (ratioed) item.h = round(item.w / item.ratio);
      nodes.forEach((n) => {
        n.style.width = `${item.w}mm`;
        if (ratioed) n.style.height = `${item.h}mm`;
      });
    }
  }

  function onUp() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (!drag) return;
    drag = null;
    markDirty();
    renderItems();
    renderProps();
  }

  // سحب خانات التواقيع للأعلى والأسفل فقط (في وضع التحرير)
  stage.addEventListener("pointerdown", (e) => {
    const box =
      editing() && !e.target.closest(".pd-item")
        ? e.target.closest(".pd-signers")
        : null;
    if (!box) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const pxPerMm = (box.getBoundingClientRect().width / box.offsetWidth) * MM;
    const startY = e.clientY;
    const startMm = Math.max(0, num(tpl.signY, 8));
    let value = startMm;
    box.classList.add("pd-dragging");
    const move = (ev) => {
      value = Math.max(
        0,
        Math.min(250, round(startMm + (ev.clientY - startY) / pxPerMm)),
      );
      box.style.marginTop = `${value}mm`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      box.classList.remove("pd-dragging");
      if (value === startMm) return;
      tpl.signY = value;
      markDirty();
      applyPage(true); // قد تنتقل الخانات إلى صفحة جديدة
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });

  stage.addEventListener("pointerdown", (e) => {
    if (!editing()) return;
    const node = e.target.closest(".pd-item");
    if (!node) {
      if (selectedId) select(null);
      return;
    }

    const item = getItem(node.dataset.id);
    if (!item) return;
    if (selectedId !== item.id) select(item.id);

    const zone = node.parentElement;
    const pxPerMm =
      (zone.getBoundingClientRect().width / zone.offsetWidth) * MM;
    drag = {
      item,
      nodes: [...inner.querySelectorAll(`.pd-item[data-id="${item.id}"]`)],
      mode: e.target.closest(".pd-handle") ? "resize" : "move",
      sx: e.clientX,
      sy: e.clientY,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      pxPerMm,
    };
    e.preventDefault();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  /* ---------- لوحة المفاتيح ---------- */
  function onKey(e) {
    if (e.key === "Escape") {
      // لا نغلق إذا كان المستخدم يكتب أو عنده تعديلات غير محفوظة
      if (!dirty && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
        close();
      return;
    }
    if (!editing() || !selectedId) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

    const item = getItem(selectedId);
    const step = e.shiftKey ? 5 : 0.5;
    const moves = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelected();
    } else if (moves[e.key] && item) {
      e.preventDefault();
      item.x = round(item.x + moves[e.key][0]);
      item.y = round(Math.max(0, item.y + moves[e.key][1]));
      markDirty();
      renderItems();
      renderProps();
    }
  }
  document.addEventListener("keydown", onKey);

  /* ---------- معاينة / تحرير ---------- */
  const modeButton = q(".pd-mode");
  modeButton.addEventListener("click", () => {
    const toPreview = editing();
    overlay.classList.toggle("pd-edit", !toPreview);
    modeButton.textContent = toPreview ? "العودة للتحرير" : "معاينة";
    if (toPreview) select(null);
  });

  /* ---------- الطباعة ---------- */
  async function doPrint() {
    // الصفحات فقط (بدون إطار الورقة في المعاينة)، وبدون عناصر التحرير
    const [pw, ph] = pageSize(tpl);
    const copy = inner.cloneNode(false);
    inner.querySelectorAll(".pd-page").forEach((page) => {
      const node = page.cloneNode(true);
      node
        .querySelectorAll(".pd-ghost, .pd-handle, .pd-logo-empty")
        .forEach((n) => n.remove());
      node
        .querySelectorAll(".pd-selected")
        .forEach((n) => n.classList.remove("pd-selected"));

      // الهامش نصنعه بأنفسنا (وليس بـ @page) حتى يختفي عنوان المتصفح وتاريخ الطباعة والرابط
      const paper = document.createElement("div");
      paper.className = "pd-printpaper";
      paper.style.cssText = `width:${pw}mm;height:${ph - 0.3}mm;padding:${tpl.margin}mm`;
      paper.append(node);
      paper.insertAdjacentHTML("beforeend", BRAND_HTML);
      if (page.dataset.mark) paper.append(tileNode(page.dataset.mark));
      copy.append(paper);
    });

    const html = `<!doctype html>
<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>DOCS FLOW</title>
<style>${sheetCss}
@page { size: ${pw}mm ${ph}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
</style></head><body>${copy.outerHTML}</body></html>`;

    // في البرنامج (Electron): معاينة PDF حقيقية بدل نافذة ويندوز التي لا تعرض الصفحات
    if (window.desktopApp?.printPreview) {
      const button = q(".pd-print");
      button.disabled = true;
      showToast("جارٍ تجهيز معاينة الطباعة...");
      try {
        await window.desktopApp.printPreview(html, source.title);
        return;
      } catch (error) {
        console.error(error);
        showToast("تعذّرت المعاينة، ستُفتح نافذة الطباعة مباشرة", "delete");
      } finally {
        button.disabled = false;
      }
    }

    const frame = document.createElement("iframe");
    frame.style.cssText =
      "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
    document.body.appendChild(frame);

    const doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();

    await new Promise((resolve) => {
      if (doc.readyState === "complete") resolve();
      else frame.addEventListener("load", resolve, { once: true });
    });
    await Promise.all(
      [...doc.images].map((img) => img.decode?.().catch(() => {})),
    );

    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1500);
  }
  q(".pd-print").addEventListener("click", doPrint);

  /* ---------- الإغلاق ---------- */
  const resizeObserver = new ResizeObserver(() => updateScaleBox());
  resizeObserver.observe(sheet);
  resizeObserver.observe(stage);

  function close() {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    clearTimeout(deleteTimer);
    resizeObserver.disconnect();
    overlay?.remove();
    overlay = null;
  }
  // تعديلات غير محفوظة: الضغطة الأولى تحذّر والثانية تغلق
  const closeButton = q(".pd-close");
  let closeArmed = false;
  closeButton.addEventListener("click", () => {
    if (dirty && !closeArmed) {
      closeArmed = true;
      closeButton.textContent = "لم تُحفظ التعديلات — اضغط للإغلاق";
      setTimeout(() => {
        closeArmed = false;
        closeButton.textContent = "إغلاق";
      }, 3000);
      return;
    }
    close();
  });

  /* ---------- البداية: آخر تصميم استُعمل ---------- */
  let last = "default";
  try {
    last = localStorage.getItem(LAST_KEY) ?? "default";
  } catch {
    /* لا يهم */
  }
  renderColumnsPanel();
  renderSignersPanel();
  loadTemplate(templates.some((t) => t.id === last) ? last : "default");
}

/* ================== زر الطباعة في الصفحات ================== */
// يضيف زر «طباعة» لكل صفحة فيها جدول (عدا نماذج المستندات)،
// وإذا كانت الصفحة فيها زر طباعة قديم (window.print) يحوّله إلى المصمم
export function attachPrintButtons(pages) {
  const list = Array.isArray(pages) ? pages : Object.values(pages);

  for (const page of list) {
    const el = page?.el;
    if (!el || el.querySelector(".voucher-form") || !el.querySelector("table"))
      continue;

    const open = () => openPrintDesigner({ el });

    const old = el.querySelector(".btn-print");
    if (old) {
      old.addEventListener(
        "click",
        (e) => {
          e.stopImmediatePropagation();
          open();
        },
        true,
      );
      continue;
    }

    if (el.querySelector(".pd-print-btn")) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-light pd-print-btn no-print";
    button.textContent = "طباعة";
    button.addEventListener("click", open);

    const exportButton = el.querySelector('button[class*="export"]');
    if (exportButton) exportButton.after(button);
    else el.querySelector(".page-title")?.after(button);
  }
}
