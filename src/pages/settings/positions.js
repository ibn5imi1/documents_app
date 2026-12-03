import { createListPage } from '../../core/listPage.js'
import { BUILT_IN_POSITIONS } from '../../core/state.js'

export default createListPage({
    id: 'page-add-position',
    kind: 'positions',
    title: 'منصب جديد',
    fieldLabel: 'اسم المنصب',
    placeholder: 'مثال: المدير',
    itemWord: 'المنصب',
    hint: 'المنصب المضاف يظهر مباشرة في قوائم المناصب الأربع في مستند الصرف ومستند القيد.',
    builtIn: BUILT_IN_POSITIONS,
})