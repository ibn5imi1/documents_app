// خانات التوقيع الأربع في مستند الصرف ومستند القيد:
// فوق كل خانة قائمة «المنصب»، وتحتها خانة كتابة الاسم (فارغة)
import { fillPositionSelect } from './lists.js'

export const SIGNER_COUNT = 4

// قالب الخانات الأربع (يوضع داخل .voucher-form)
export const signersHTML = () =>
    Array.from(
        { length: SIGNER_COUNT },
        () => `
    <div class="field signer">
      <select class="f-position"></select>
      <input class="f-signer" type="text" autocomplete="off" placeholder="الاسم" />
    </div>`
    ).join('')

// root = عنصر الصفحة الذي فيه الخانات
export function createSigners(root) {
    const selects = [...root.querySelectorAll('.f-position')]
    const inputs = [...root.querySelectorAll('.f-signer')]

    // خانة الاسم لا تُفتح إلا بعد اختيار المنصب
    const sync = () =>
        inputs.forEach((input, i) => {
            const has = !!selects[i].value
            input.disabled = !has
            input.placeholder = has ? 'الاسم' : 'اختر المنصب أولاً'
            if (!has) input.value = ''
        })
    selects.forEach((select) => select.addEventListener('change', sync))

    // تحديث القوائم (عند إضافة منصب جديد) مع بقاء المنصب المختار
    const refresh = () => {
        selects.forEach((select) => fillPositionSelect(select))
        sync()
    }

    // تفريغ الخانات الأربع
    const clear = () => {
        selects.forEach((select) => fillPositionSelect(select, ''))
        inputs.forEach((input) => (input.value = ''))
        sync()
    }

    // القيم الحالية: [{ position, name }, ...] بعدد الخانات
    const get = () =>
        selects.map((select, i) => ({
            position: select.value,
            name: inputs[i].value.trim(),
        }))

    // تعبئة الخانات من مستند محفوظ
    const set = (list = []) => {
        selects.forEach((select, i) => {
            fillPositionSelect(select, list[i]?.position ?? '')
            inputs[i].value = list[i]?.name ?? ''
        })
        sync()
    }

    refresh()
    window.addEventListener('settings-changed', refresh)

    return { refresh, clear, get, set }
}