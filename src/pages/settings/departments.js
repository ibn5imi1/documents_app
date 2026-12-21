import { createListPage } from "../../core/listPage.js";
import { getAllName } from "../../core/settings.js";

export default createListPage({
  id: "page-add-department",
  kind: "departments",
  title: "جهة مستفيدة جديدة",
  fieldLabel: "اسم الجهة المستفيدة",
  placeholder: "مثال: الصيدلة",
  itemWord: "الجهة المستفيدة",
  hint: "كل جهة مستفيدة مستقلة تماماً: لها مستنداتها وقوائمها وسنتها المالية وغلقها، وما يُضاف في «الكل» لا يظهر في غيرها. يمكن تعديل اسم أي جهة (ومنها «الكل») من زر «تعديل»، ولا يمكن حذف جهة مستفيدة فيها بيانات محفوظة.",
  // «الكل» أساسية لا تُحذف، لكن اسمها قابل للتعديل
  builtIn: () => [{ id: "all", name: getAllName() }],
  editable: true,
});
