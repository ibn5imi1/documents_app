import { createListPage } from '../../core/listPage.js'

export default createListPage({
    id: 'page-add-department',
    kind: 'departments',
    title: 'جهة مستفيدة جديدة',
    fieldLabel: 'اسم الجهة المستفيدة',
    placeholder: 'مثال: الصيدلة',
    itemWord: 'الجهة المستفيدة',
    hint: 'الجهة المستفيدة المضافة تظهر مباشرة في قائمة الجهات المستفيدة في النافبار. لا يمكن حذف جهة مستفيدة فيها بيانات محفوظة.',
    builtIn: ['الكل'],
})