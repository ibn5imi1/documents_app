// قائمة التغيرات في حقوق الملكية — من «القوائم المالية»
// من ورقة «قائمة التغيرات في حقوق الملكية» في ملف التنظيم وفق المعايير الدولية: جدولان
//
// القيم من قيود السنة المالية المختارة في الجهة المستفيدة (دائن ناقص مدين، والسالب = نقص):
//  - الرصيد كما في 1/1 = القيد الافتتاحي.
//  - ربح (خسارة) الفترة = ما وزعه قيد غلق النشاط الجاري (2631 + 2625 − 2632)،
//    وإن لم تُغلق السنة: نتيجتها الحالية (المصروفات 3 والإيرادات 4 والنشاط الجاري 2691).
//  - الاحتياطي القانوني: 5% المحوَّلة إلى 2625 تُنقل من الأرباح المحتجزة إلى رأس المال الإضافي.
//  - توزيعات الأرباح = حركة 2631 خارج قيود الغلق، وإطفاء الخسائر = حركة 2632 خارج قيود الغلق.
//  - إصدار الأسهم = حركة 261 (عدا 2615) وعلاوة الإصدار 2621، والاحتياطيات = بقية حركة 262.
//  - الدخل الشامل الآخر = حركة 264، والسياسات المحاسبية = حركة 265، وحقوق الأقلية = حركة 2615.
//  - الرصيد كما في 31/12 = الرصيد أول المدة + كل التغيرات (يساوي حقوق الملكية في الميزانية).
import {
  createFinancialStatementPage,
  gridStatement,
} from "../../core/financialStatement.js";
import { state } from "../../core/state.js";
import { yearLedger, toDinar, fmt } from "./ledgerData.js";

const GAP = null;

/* ================== أعمدة الجدول الثاني (لكل حساب) ================== */
// OPEN الرصيد 1/1 | OCI الدخل الشامل | PROFIT الربح | DIV التوزيعات | RES الاحتياطي
// CAP رأس المال | EXT إطفاء الخسائر | POL السياسات المحاسبية | NCI حقوق الأقلية
const COLS = ["OPEN", "OCI", "PROFIT", "DIV", "RES", "CAP", "EXT", "POL", "NCI"];

// العمود الذي تذهب إليه حركة الحساب خلال السنة (خارج القيد الافتتاحي)
function moveColumn(acc) {
  if (acc.startsWith("2615")) return "NCI";
  if (acc.startsWith("261")) return "CAP";
  if (acc.startsWith("2621")) return "CAP"; // علاوة إصدار الأسهم
  if (acc.startsWith("262")) return "RES";
  if (acc.startsWith("2631")) return "DIV";
  if (acc.startsWith("2632")) return "EXT";
  if (acc.startsWith("263")) return "DIV";
  if (acc.startsWith("264")) return "OCI";
  if (acc.startsWith("265")) return "POL";
  return null;
}

// لكل حساب من حسابات حقوق الملكية (261–265): قيمه في كل عمود (بالألف)
function accountColumns(L) {
  const map = new Map();
  const row = (acc) => {
    if (!map.has(acc)) map.set(acc, Object.fromEntries(COLS.map((c) => [c, 0])));
    return map.get(acc);
  };
  for (const line of L.lines) {
    if (!/^26[1-5]/.test(line.acc)) continue;
    const net = line.c - line.d; // دائن ناقص مدين
    if (line.phase === "opening") row(line.acc).OPEN += net;
    else if (line.phase === "close") {
      // قيد غلق النشاط الجاري: 2631 و2632 ربح/خسارة الفترة، و2625 تغير في الاحتياطي
      const r = row(line.acc);
      if (line.acc.startsWith("263")) r.PROFIT += net;
      else {
        r[moveColumn(line.acc) ?? "RES"] += net;
        if (line.acc.startsWith("2625")) r.legalClose = (r.legalClose ?? 0) + net;
      }
    } else {
      const col = moveColumn(line.acc);
      if (col) row(line.acc)[col] += net;
    }
  }
  // نتيجة السنة التي لم تُغلق: ربح الفترة في الفائض المتراكم (أو خسارة في العجز المتراكم)
  if (L.unclosedResult > 0) row("2631").PROFIT += L.unclosedResult;
  if (L.unclosedResult < 0) row("2632").PROFIT += L.unclosedResult;
  return map;
}

// مجموع أعمدة كل الحسابات التي تبدأ برقم الصف
function sumPrefix(map, code) {
  const out = Object.fromEntries(COLS.map((c) => [c, 0]));
  for (const [acc, cols] of map) {
    if (!acc.startsWith(code)) continue;
    for (const c of COLS) out[c] += cols[c];
  }
  out.CLOSE = COLS.reduce((s, c) => s + out[c], 0);
  return out;
}

// صفوف الجدول الثاني: [النوع, رقم الدليل, الاسم]
const DETAIL_ROWS = [
  ["h0", "261", "رأس المال"],
  ["", "2611", "رأس المال المدفوع"],
  ["", "2612", "رأس المال المتبرع به"],
  ["", "2613", "رأس المال صافي موجودات"],
  ["", "2614", "رأس المال الاجتماعي"],
  ["", "2615", "الحصص خارج السيطرة *"],
  ["h0", "262", "رأس المال الإضافي"],
  ["", "2621", "علاوة إصدار الأسهم والسندات"],
  ["", "2622", "احتياطيات رأسمالية"],
  ["", "26221", "احتياطي التوسعات"],
  ["", "26222", "احتياطي عام"],
  ["", "2625", "احتياطي قانوني"],
  ["", "2627", "احتياطيات متنوعة"],
  ["h0", "263", "الأرباح المحتجزة"],
  ["", "2631", "الفائض المتراكم"],
  ["", "2632", "العجز المتراكم"],
  ["h0", "264", "الدخل الشامل الآخر"],
  ["", "2641", "فائض إعادة تقييم الأصول"],
  ["", "2642", "حصة المنشأة في الدخل الشامل الآخر للمنشآت الزميلة"],
  ["", "2643", "مكاسب وخسائر من خلال الدخل الشامل الآخر"],
  ["", "2644", "مكاسب وخسائر أسعار الصرف للعمليات الاجنبية"],
  ["", "2645", "مكاسب وخسائر تدوير الوفر الضريبي"],
  ["h0", "265", "التغير في السياسات المحاسبية والتقديرات وتصحيح الأخطاء"],
];
const PARENTS = ["261", "262", "263", "264", "265"];

const d = (m) => toDinar(m);

function detailTable(map) {
  const rows = DETAIL_ROWS.map(([kind, code, name]) => {
    const v = sumPrefix(map, code);
    return [kind, code, name, ...COLS.map((c) => d(v[c])), d(v.CLOSE)];
  });
  // المجموع العمودي = مجموع الحسابات الرئيسية (261–265) لكل عمود
  const totals = Object.fromEntries([...COLS, "CLOSE"].map((c) => [c, 0]));
  for (const code of PARENTS) {
    const v = sumPrefix(map, code);
    for (const c of [...COLS, "CLOSE"]) totals[c] += v[c];
  }
  const horizontal = COLS.reduce((s, c) => s + totals[c], 0);
  const diff = totals.CLOSE - horizontal;
  const empty = Array(COLS.length).fill("");
  rows.push(
    ["t", "", "المجموع (عمودي)", ...COLS.map((c) => d(totals[c])), d(totals.CLOSE)],
    GAP,
    ["t", "", "المجموع (أفقي)", ...empty, d(horizontal)],
    GAP,
    ["t", "", "الفرق", ...empty, diff ? { v: d(diff), cls: "fs-diff" } : 0],
  );
  return rows;
}

/* ================== الجدول الأول (حسب المكونات) ================== */
// الأعمدة: 261 (عدا 2615) | 262 | 263 | 264 | 265 | 2615 | المجموع
function summaryTable(map) {
  const g = (code, exclude) => {
    const v = sumPrefix(map, code);
    if (exclude) {
      const x = sumPrefix(map, exclude);
      for (const c of [...COLS, "CLOSE"]) v[c] -= x[c];
    }
    return v;
  };
  const cap = g("261", "2615");
  const res = g("262");
  const premium = g("2621");
  const ret = g("263");
  const oci = g("264");
  const pol = g("265");
  const nci = g("2615");

  // الاحتياطي القانوني الذي حوّله قيد غلق النشاط الجاري (يُنقل من الأرباح المحتجزة)
  const legal = [...map]
    .filter(([acc]) => acc.startsWith("2625"))
    .reduce((s, [, cols]) => s + (cols.legalClose ?? 0), 0);
  const otherRes = res.RES - legal; // بقية تغيرات الاحتياطيات

  const line = (kind, name, cells) => {
    const total = cells.reduce((s, x) => s + (typeof x === "number" ? x : 0), 0);
    return [kind, name, ...cells.map((x) => (x === "" ? "" : d(x))), d(total)];
  };
  return [
    line("t", "الرصيد كما في 1/1", [cap.OPEN, res.OPEN, ret.OPEN, oci.OPEN, pol.OPEN, nci.OPEN]),
    line("", "فائض إعادة التقييم", ["", "", "", oci.OCI, "", ""]),
    line("", "ربح الفترة/ خسارة الفترة", ["", "", ret.PROFIT + legal, "", "", ""]),
    line("", "توزيعات أرباح", ["", "", ret.DIV, "", "", ""]),
    line("", "احتياطي قانوني", ["", legal + otherRes, -legal, "", "", ""]),
    line("", "إصدار أسهم", [cap.CAP, premium.CAP, "", "", "", ""]),
    line("", "ينزل إطفاء خسائر متراكمة", ["", "", ret.EXT, "", "", ""]),
    line("", "صافي التغير بالسياسات المحاسبية والتقديرات وتصحيح الأخطاء", ["", "", "", "", pol.POL, ""]),
    line("", "* صافي الزيادة في حقوق الأقلية", ["", "", "", "", "", nci.NCI]),
    line("t", "الرصيد كما في 31/12", [cap.CLOSE, res.CLOSE, ret.CLOSE, oci.CLOSE, pol.CLOSE, nci.CLOSE]),
  ];
}

function buildTable({ dept }) {
  const year = Number(state.year) || new Date().getFullYear();
  const L = yearLedger(year, dept);
  const map = accountColumns(L);

  const notes = [`السنة المالية ${year}`];
  if (!L.hasData) notes.push(`لا توجد قيود في سنة ${year} لهذه الجهة المستفيدة.`);
  if (L.unclosedResult)
    notes.push(
      `سنة ${year} لم تُغلق بعد: نتيجتها (${fmt(L.unclosedResult)}) ظهرت في ربح (خسارة) الفترة، ولم يُحتسب الاحتياطي القانوني بعد.`,
    );

  return {
    notes,
    tables: [
      gridStatement({
        title: "التغيرات حسب مكونات حقوق الملكية",
        head: [
          [
            "التفاصيل",
            "رأس المال\n(عدا حـ/2615)",
            "رأس المال\nالإضافي",
            "الأرباح\nالمحتجزة",
            "الدخل الشامل\nالآخر",
            "التغير في السياسات المحاسبية\nوالتقديرات وتصحيح الأخطاء",
            "*حقوق\nالأقلية",
            { v: "المجموع", rowSpan: 2 },
          ],
          ["رقم الدليل المحاسبي", "261", "262", "263", "264", "265", "2615"],
        ],
        rows: summaryTable(map),
        widths: [34, 14, 14, 14, 14, 20, 12, 14],
      }),
      gridStatement({
        title: "التغيرات حسب الحسابات",
        head: [
          [
            "رقم\nالدليل",
            "اسم الحساب",
            "الرصيد\nكما في 1/1",
            "التغير في الدخل\nالشامل الآخر",
            "ربح (خسارة)\nالفترة",
            "توزيعات\nأرباح",
            "التغير في\nالاحتياطي",
            "التغير في\nرأس المال",
            "ينزل إطفاء\nخسائر متراكمة",
            "صافي التغير\nبالسياسات المحاسبية",
            "*صافي الزيادة\nفي حقوق الأقلية",
            "الرصيد\nكما في 31/12",
          ],
        ],
        rows: detailTable(map),
        nameCol: 1,
        widths: [9, 34, 12, 12, 12, 11, 11, 11, 12, 13, 13, 12],
      }),
    ],
  };
}

export default createFinancialStatementPage({
  id: "page-fs-equity-changes",
  title: "قائمة التغيرات في حقوق الملكية",
  filter: "none",
  buildTable,
});
