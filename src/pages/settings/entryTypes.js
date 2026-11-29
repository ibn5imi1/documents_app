import { createListPage } from '../../core/listPage.js'
import { BUILT_IN_ENTRY_TYPES } from '../../core/state.js'

export default createListPage({
    id: 'page-add-entry-type',
    kind: 'entryTypes',
    title: 'نوع قيد جديد',
    fieldLabel: 'اسم نوع القيد',
    placeholder: 'مثال: قيد تسوية',
    itemWord: 'نوع القيد',
    hint: 'النوع المضاف يظهر مباشرة في قائمة النوع في مستند القيد وفي الكشف بواسطة النوع.',
    builtIn: BUILT_IN_ENTRY_TYPES,
})