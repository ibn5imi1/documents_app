import { createListPage } from '../../core/listPage.js'

export default createListPage({
    id: 'page-add-department',
    kind: 'departments',
    title: 'قسم جديد',
    fieldLabel: 'اسم القسم',
    placeholder: 'مثال: الصيدلة',
    itemWord: 'القسم',
    hint: 'القسم المضاف يظهر مباشرة في قائمة الأقسام في النافبار. لا يمكن حذف قسم فيه بيانات محفوظة.',
    builtIn: ['الكل'],
})