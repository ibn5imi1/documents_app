import { createListPage } from '../../core/listPage.js'
import { BUILT_IN_CURRENCIES } from '../../core/state.js'

export default createListPage({
    id: 'page-add-currency',
    kind: 'currencies',
    title: 'عملة جديدة',
    fieldLabel: 'اسم العملة',
    placeholder: 'مثال: دولار',
    itemWord: 'العملة',
    hint: 'الدينار عملة أساسية ثابتة وهي الافتراضية. العملات المضافة تظهر مباشرة في قوائم العملة في مستند الصرف ومستند القيد ومستند القبض.',
    builtIn: BUILT_IN_CURRENCIES,
})