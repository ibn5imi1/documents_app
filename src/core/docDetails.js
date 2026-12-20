// نافذة «كشف»: تعرض كل معلومات مستند واحد (صرف / قيد / قبض)
// ومنها يمكن طباعة المستند أو تصديره إلى Excel
// التنسيق داخل هذا الملف نفسه حتى لا يحتاج ملف CSS منفصل
import { DEPARTMENTS } from "./state.js";
import { formatDate } from "./dates.js";
import { printVoucher } from "./voucherPrint.js";
import { exportToExcel } from "./excelExport.js";
import { amountToWords } from "./amountWords.js";

const TITLES = {
  payment: "مستند صرف",
  journal: "مستند قيد",
  receipt: "وصل قبض",
};

const METHODS = { cash: "نقد", cheque: "صك", transfer: "حوالة" };

const money = (n) =>
  (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 3 });
const date = (d) => (d ? formatDate(d) : "");
const stamp = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${formatDate(iso.slice(0, 10))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* ================== التنسيق ================== */
const CSS = `
.doc-details{width:min(1100px,94vw);max-width:94vw;max-height:90vh;padding:0;
  display:flex;flex-direction:column;overflow:hidden;direction:rtl}
.doc-details:not([open]){display:none}
.doc-details .dd-head{display:flex;align-items:center;gap:12px;padding:16px 22px;
  background:var(--primary,#1f4e79);color:#fff}
.doc-details .dd-head h3{margin:0;color:#fff;font-size:1.15rem;flex:1}
.doc-details .dd-badge{background:var(--danger,#c0392b);color:#fff;border-radius:6px;
  padding:3px 10px;font-size:.85rem}
.doc-details .dd-x{background:transparent;border:none;color:#fff;font-size:1.6rem;
  line-height:1;cursor:pointer;padding:0 4px}
.doc-details .dd-body{padding:18px 22px;overflow:auto;flex:1}
.doc-details .dd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));
  gap:10px;margin-bottom:16px}
.doc-details .dd-item{border:1px solid var(--border,#d5dbe3);border-radius:8px;
  padding:8px 12px;background:#f8fafc}
.doc-details .dd-item.wide{grid-column:1/-1}
.doc-details .dd-item span{display:block;font-size:.8rem;color:#5b6b7c;margin-bottom:3px}
.doc-details .dd-item b{font-weight:600;white-space:pre-wrap;word-break:break-word}
.doc-details h4{margin:14px 0 8px;color:var(--primary,#1f4e79)}
.doc-details table{width:100%;border-collapse:collapse}
.doc-details th,.doc-details td{border:1px solid var(--border,#d5dbe3);padding:7px 10px;
  text-align:center}
.doc-details thead th{background:var(--primary,#1f4e79);color:#fff;font-weight:600}
.doc-details tfoot td{background:#eef3f8;font-weight:700}
.doc-details td.dd-text{text-align:right}
.doc-details .dd-empty{color:#7a8794;text-align:center;padding:10px}
.doc-details .dd-foot{display:flex;gap:10px;justify-content:flex-start;padding:12px 22px;
  border-top:1px solid var(--border,#d5dbe3);background:#fafbfc}
`;

function ensureStyle() {
  if (document.getElementById("doc-details-style")) return;
  const style = document.createElement("style");
  style.id = "doc-details-style";
  style.textContent = CSS;
  document.head.append(style);
}

/* ================== المعلومات ================== */
// قائمة [العنوان، القيمة] لكل حقول المستند
function infoPairs(kind, doc) {
  const scope =
    doc.scope && DEPARTMENTS[doc.scope] ? DEPARTMENTS[doc.scope] : "";
  let pairs;
  if (kind === "payment") {
    pairs = [
      ["رقم المستند", doc.number],
      ["التاريخ", date(doc.date)],
      ["المستفيد", doc.beneficiary],
      ["رقم الصك", doc.chequeNumber],
      ["تاريخ الصك", date(doc.chequeDate)],
      ["رقم اليومية", doc.journalNumber],
      ["العملة", doc.currency],
      ["المبلغ", money(doc.totalDebit)],
    ];
  } else if (kind === "journal") {
    pairs = [
      ["نوع القيد", doc.type],
      ["رقم المستند", doc.number],
      ["التاريخ", date(doc.date)],
      ["رقم السند", doc.bondNumber],
      ["تاريخ السند", date(doc.bondDate)],
      ["رقم اليومية", doc.journalNumber],
      ["العملة", doc.currency],
      ["المبلغ", money(doc.totalDebit)],
    ];
    if (doc.revenueFrom || doc.revenueTo)
      pairs.push([
        "فترة الإيرادات",
        `من ${date(doc.revenueFrom)} إلى ${date(doc.revenueTo)}`,
      ]);
  } else {
    pairs = [
      ["رقم الوصل", doc.number],
      ["التاريخ", date(doc.date)],
      ["المستفيد", doc.receiverName],
      ["أمين الصندوق", doc.cashierName],
      ["طريقة القبض", METHODS[doc.method] ?? ""],
      ["رقم الصك", doc.chequeNumber],
      ["رقم IBAN", doc.ibanNumber],
      ["العملة", doc.currency],
      ["المبلغ", money(doc.total)],
    ];
  }
  pairs.push(
    ["الجهة المستفيدة", scope],
    ["الحالة", doc.cancelled ? "مستند بطال" : "فعّال"],
    ["تاريخ الإدخال", stamp(doc.createdAt)],
    ["آخر تعديل", stamp(doc.updatedAt)],
  );
  return pairs.filter(([, v]) => v !== "" && v != null);
}

const totalOf = (kind, doc) =>
  kind === "receipt" ? doc.total : doc.totalDebit;

const wordsOf = (kind, doc) =>
  doc.amountWords || amountToWords(totalOf(kind, doc), doc.currency);

// جدول الأسطر: رأس + صفوف + مجموع (نصوص للعرض، وأرقام لـ Excel)
function linesTable(kind, doc) {
  const lines = doc.lines ?? [];
  if (kind === "receipt") {
    return {
      head: ["ت", "رقم الدليل", "اسم الدليل", "التفاصيل", "المبلغ"],
      textCols: [2, 3],
      body: lines.map((l, i) => [
        i + 1,
        l.accountNumber ?? "",
        l.accountName ?? "",
        l.details ?? "",
        Number(l.amount) || 0,
      ]),
      foot: ["المجموع", "", "", "", Number(doc.total) || 0],
      footSpan: 4,
    };
  }
  // القيد يعرض مركز الكلفة إن وُجد في أي سطر
  const withCC =
    kind === "journal" && lines.some((l) => l.costCenter || l.costCenterName);
  const head = ["ت", "رقم الدليل", "اسم الدليل"];
  if (withCC) head.push("مركز الكلفة");
  head.push("مدين", "دائن");
  return {
    head,
    textCols: withCC ? [2, 3] : [2],
    body: lines.map((l, i) => {
      const row = [i + 1, l.accountNumber ?? "", l.accountName ?? ""];
      if (withCC)
        row.push([l.costCenter, l.costCenterName].filter(Boolean).join(" - "));
      row.push(Number(l.debit) || 0, Number(l.credit) || 0);
      return row;
    }),
    foot: [
      "المجموع",
      ...Array(withCC ? 3 : 2).fill(""),
      Number(doc.totalDebit) || 0,
      Number(doc.totalCredit) || 0,
    ],
    footSpan: withCC ? 4 : 3,
  };
}

const signersOf = (doc) =>
  (doc.signers ?? [])
    .map((s) =>
      typeof s === "string"
        ? { position: s, name: "" }
        : { position: s?.position ?? s?.role ?? "", name: s?.name ?? "" },
    )
    .filter((s) => s.position || s.name);

/* ================== بناء النافذة ================== */
const make = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function buildTable(t) {
  const table = make("table");
  const hr = table.createTHead().insertRow();
  for (const h of t.head) hr.append(make("th", "", h));
  const tbody = table.createTBody();
  if (!t.body.length) {
    const td = make("td", "dd-empty", "لا توجد أسطر");
    td.colSpan = t.head.length;
    tbody.insertRow().append(td);
  }
  for (const r of t.body) {
    const tr = tbody.insertRow();
    r.forEach((v, i) => {
      const isMoney = typeof v === "number" && i >= t.head.length - 2 && i > 0;
      const td = make(
        "td",
        t.textCols.includes(i) ? "dd-text" : "",
        isMoney ? (v ? money(v) : "") : v,
      );
      tr.append(td);
    });
  }
  if (t.foot) {
    const fr = table.createTFoot().insertRow();
    const label = make("td", "", t.foot[0]);
    label.colSpan = t.footSpan;
    fr.append(label);
    for (const v of t.foot.slice(t.footSpan))
      fr.append(make("td", "", money(v)));
  }
  return table;
}

let dialog = null;
let current = null; // { kind, doc }

function getDialog() {
  if (dialog) return dialog;
  ensureStyle();
  dialog = make("dialog", "doc-details");
  dialog.innerHTML = `
    <div class="dd-head">
      <h3></h3>
      <span class="dd-badge">مستند بطال</span>
      <button type="button" class="dd-x" title="إغلاق">×</button>
    </div>
    <div class="dd-body"></div>
    <div class="dd-foot">
      <button type="button" class="btn btn-primary dd-print">طباعة</button>
      <button type="button" class="btn btn-light dd-excel">تصدير Excel</button>
      <button type="button" class="btn btn-light dd-close">إغلاق</button>
    </div>`;
  document.body.append(dialog);

  const close = () => dialog.close();
  dialog.querySelector(".dd-x").addEventListener("click", close);
  dialog.querySelector(".dd-close").addEventListener("click", close);
  // الضغط خارج النافذة يغلقها
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });
  dialog.querySelector(".dd-print").addEventListener("click", () => {
    if (!current) return;
    const { kind, doc } = current;
    close(); // نغلق النافذة حتى يظهر مصمم الطباعة فوق الصفحة
    printVoucher(kind, doc);
  });
  dialog.querySelector(".dd-excel").addEventListener("click", () => {
    if (current) exportDoc(current.kind, current.doc);
  });
  return dialog;
}

// يفتح نافذة الكشف لمستند واحد
export function openDocDetails(kind, doc) {
  const dlg = getDialog();
  current = { kind, doc };

  const title = `${TITLES[kind]} رقم ${doc.number}`;
  dlg.querySelector("h3").textContent = title;
  dlg.querySelector(".dd-badge").style.display = doc.cancelled ? "" : "none";

  const body = dlg.querySelector(".dd-body");
  body.replaceChildren();

  // المعلومات العامة
  const grid = make("div", "dd-grid");
  for (const [k, v] of infoPairs(kind, doc)) {
    const item = make("div", "dd-item");
    item.append(make("span", "", k), make("b", "", String(v)));
    grid.append(item);
  }
  const wide = (k, v) => {
    if (!v) return;
    const item = make("div", "dd-item wide");
    item.append(make("span", "", k), make("b", "", v));
    grid.append(item);
  };
  wide("المبلغ كتابة", wordsOf(kind, doc));
  wide("البيان", doc.statement);
  body.append(grid);

  // الأسطر
  body.append(make("h4", "", "تفاصيل الحسابات"));
  body.append(buildTable(linesTable(kind, doc)));

  // التواقيع
  const signers = signersOf(doc);
  if (signers.length) {
    body.append(make("h4", "", "التواقيع"));
    body.append(
      buildTable({
        head: ["ت", "المنصب", "الاسم"],
        textCols: [1, 2],
        body: signers.map((s, i) => [i + 1, s.position, s.name]),
      }),
    );
  }

  if (!dlg.open) dlg.showModal();
  body.scrollTop = 0;
}

/* ================== التصدير ================== */
function exportDoc(kind, doc) {
  const title = `${TITLES[kind]} رقم ${doc.number}`;
  const t = linesTable(kind, doc);
  const cols = t.head.length;

  // المعلومات: كل سطر [العنوان، القيمة] ممتد على عرض الجدول
  const keyW = 2;
  const info = [
    ...infoPairs(kind, doc),
    ["المبلغ كتابة", wordsOf(kind, doc)],
    ["البيان", doc.statement ?? ""],
  ]
    .filter(([, v]) => v !== "" && v != null)
    .map(([k, v]) => [
      { v: k, colSpan: keyW, bold: true, fill: "FFEEF3F8" },
      { v: String(v), colSpan: cols - keyW, align: "right" },
    ]);

  const tables = [
    { body: info },
    {
      head: t.head,
      body: t.body,
      foot: [
        [{ v: t.foot[0], colSpan: t.footSpan }, ...t.foot.slice(t.footSpan)],
      ],
    },
  ];

  const signers = signersOf(doc);
  if (signers.length) {
    tables.push({
      head: [
        "ت",
        { v: "المنصب", colSpan: Math.max(1, cols - 3) },
        { v: "الاسم", colSpan: 2 },
      ],
      body: signers.map((s, i) => [
        i + 1,
        { v: s.position, colSpan: Math.max(1, cols - 3) },
        { v: s.name, colSpan: 2 },
      ]),
    });
  }

  const widths = t.head.map((h) =>
    h === "ت" ? 8 : /اسم|التفاصيل|مركز/.test(h) ? 34 : 18,
  );

  exportToExcel({
    fileName: title,
    sheetName: title,
    title,
    widths,
    tables,
  });
}
