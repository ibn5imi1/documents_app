// صفحة مؤقتة حتى تُحدَّد تفاصيل الميزان الشهري (بالمجاميع)
const el = document.createElement("section");
el.id = "page-tb-monthly-totals";
el.className = "page hidden";
el.innerHTML = `
  <h2 class="page-title">ميزان المراجعة الشهري (بالمجاميع)</h2>
  <p>هذه الصفحة قيد الإعداد.</p>
`;

export const monthlyTotals = {
  id: "page-tb-monthly-totals",
  el,
  render() {},
};