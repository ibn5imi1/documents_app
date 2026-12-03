import { CURRENCIES, DEFAULT_CURRENCY, ENTRY_TYPES, POSITIONS } from './state.js'

// قائمة العملة: «دينار» (الافتراضية) + العملات المضافة.
// والقيمة المحفوظة في مستند قديم تبقى ظاهرة حتى لو حُذفت العملة
export function fillCurrencySelect(select, keep = select.value) {
    select.replaceChildren()

    for (const name of CURRENCIES) select.append(new Option(name, name))
    if (keep && !CURRENCIES.includes(keep)) select.append(new Option(`${keep} (محذوفة)`, keep))

    select.value = keep || DEFAULT_CURRENCY
}

// قائمة نوع القيد: الأنواع الأساسية + المضافة
export function fillTypeSelect(select, keep = select.value) {
    select.replaceChildren()
    for (const name of ENTRY_TYPES) select.append(new Option(name, name))

    const wanted = keep || ENTRY_TYPES[0]
    if (!ENTRY_TYPES.includes(wanted)) select.append(new Option(`${wanted} (محذوف)`, wanted))
    select.value = wanted
}

// قائمة المنصب: العنوان «المنصب» (بلا اختيار) + المناصب الأساسية والمضافة.
// والمنصب المحفوظ في مستند قديم يبقى ظاهراً حتى لو حُذف من القائمة
export function fillPositionSelect(select, keep = select.value) {
    select.replaceChildren(new Option('المنصب', ''))
    for (const name of POSITIONS) select.append(new Option(name, name))
    if (keep && !POSITIONS.includes(keep)) select.append(new Option(`${keep} (محذوف)`, keep))
    select.value = keep || ''
}