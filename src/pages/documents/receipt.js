import { state, DEPARTMENTS } from '../../core/state.js'
import { printVoucher } from '../../core/voucherPrint.js'
import { loadRows, saveRows, loadVisible } from '../../core/storage.js'
import { $, toLatin } from '../../core/utils.js'
import { todayISO } from '../../core/dates.js'
import { createDateField } from '../../core/datePicker.js'
import { navigate } from '../../core/nav.js'
import { createNumbering } from '../../core/numbering.js'
import { fillCurrencySelect } from '../../core/lists.js'
import { showToast } from '../../core/toast.js'
import { amountToWords } from '../../core/amountWords.js'

export const STORE_KEY = 'receipt-vouchers' // الوصولات تُحفظ لكل قسم على حدة
const ACCOUNTS_STORE = 'accounts' // الدليل المحاسبي (مشترك لكل الأقسام)

// أي اسم حساب فيه كلمة «صندوق» يعني نقداً، وإلا فهو صك (ويلزم رقم الصك)
const CASH_WORD = 'صندوق'
const isCashName = (name) => String(name ?? '').includes(CASH_WORD)

// رقم الوصل: يُقترح تلقائياً ويمكن تغييره
export const numbering = createNumbering({
  docsStore: STORE_KEY,
  counterStore: 'receipt-counter',
})

/* ================== أدوات ================== */
// المبالغ تُحسب بالألف (3 خانات عشرية) لتفادي أخطاء الكسور العشرية
const toMilli = (text) => {
  const n = parseFloat(toLatin(text).replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0
}
const fmtMilli = (m) => (m / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 })

// IBAN: أحرف لاتينية كبيرة وأرقام فقط، بلا مسافات أو رموز
const cleanIban = (text) => toLatin(text).toUpperCase().replace(/[^A-Z0-9]/g, '')

/* ================== بناء الصفحة ================== */
const el = document.createElement('section')
el.id = 'page-receipt'
el.className = 'page hidden'
el.innerHTML = `
  <h2 class="page-title">مستند قبض <span class="dept-badge"></span></h2>

  <div class="edit-banner hidden">
    وضع التعديل: الوصل رقم <b class="edit-number"></b>
  </div>

    <div class="voucher-form">
    <label class="field"><span>القسم</span>
      <input class="f-dept" type="text" readonly /></label>
    <label class="field"><span>رقم الوصل <em class="req">*</em></span>
      <input class="f-number" type="text" inputmode="numeric" autocomplete="off" /></label>
    <div class="field"><span>التاريخ <em class="req">*</em></span>
      <div class="host-date"></div></div>
    <label class="field"><span>العملة</span>
      <select class="f-currency"></select></label>

    <!-- الصف الثاني: المستفيد + أمين الصندوق -->
    <label class="field span-2"><span>المستفيد</span>
      <input class="f-receiver" type="text" autocomplete="off" /></label>
    <label class="field span-2"><span>أمين الصندوق</span>
      <input class="f-cashier" type="text" autocomplete="off" /></label>

    <!-- الصف الثالث: مجموع المبلغ كتابة + طريقة القبض -->
    <label class="field span-2"><span>مجموع المبلغ كتابة</span>
      <input class="f-words" type="text" autocomplete="off"
             placeholder="يُكتب تلقائياً من المجموع" /></label>
    <div class="field span-2">
      <span>طريقة القبض <em class="req">*</em></span>
      <div class="method-row">
        <label><input class="m-cash" type="checkbox" /> نقد (من الصندوق)</label>
        <label><input class="m-cheque" type="checkbox" /> صك</label>
        <label><input class="m-transfer" type="checkbox" /> حوالة</label>
      </div>
    </div>

    <!-- يظهر فقط عند اختيار صك -->
    <label class="field span-2 field-cheque hidden"><span>رقم الصك <em class="req">*</em></span>
      <input class="f-cheque" type="text" autocomplete="off" /></label>

    <!-- يظهر فقط عند اختيار حوالة -->
    <label class="field span-2 field-iban hidden"><span>رقم IBAN <em class="req">*</em></span>
      <input class="f-iban" type="text" dir="ltr" autocomplete="off" spellcheck="false"
             placeholder="IQ00XXXX000000000000000" /></label>
  </div>

  <div class="lines-wrap">
    <table class="rcpt-table">
      <thead>
        <tr>
          <th class="c-amount">المبلغ</th>
          <th class="c-acc">رقم الدليل</th>
          <th class="c-name">اسم الحساب</th>
          <th class="c-details">التفاصيل</th>
          <th class="c-del"></th>
        </tr>
      </thead>
      <tbody></tbody>
      <tfoot>
        <tr>
          <td class="c-amount"><small>المجموع</small><strong class="t-total">0</strong></td>
          <td colspan="4"></td>
        </tr>
      </tfoot>
    </table>
  </div>
  <button class="btn btn-light btn-add-line" type="button">+ إضافة سطر</button>
  <p class="method-note"></p>

  <div class="receipt-text">
    <p>استلمت المبلغ أعلاه <strong class="rt-total"></strong> <strong class="rt-currency"></strong></p>
    <p>المبلغ كتابة: <strong class="rt-words"></strong></p>
    <p>من السيد <strong class="rt-name"></strong></p>
    <p class="rt-cheque-line hidden">رقم الصك: <strong class="rt-cheque"></strong></p>
    <p class="rt-iban-line hidden">رقم IBAN: <strong class="rt-iban" dir="ltr"></strong></p>
    <p>أمين الصندوق: <strong class="rt-cashier"></strong></p>
  </div>

  <div class="voucher-actions">
    <button class="btn btn-primary btn-save" type="button">حفظ الوصل</button>
    <button class="btn btn-primary btn-save-print" type="button">حفظ وطباعة</button>
    <button class="btn btn-light btn-new" type="button">وصل جديد</button>
  </div>
  <p class="form-error error"></p>
`

const tbody = $('tbody', el)
let accountMap = new Map() // رقم الدليل -> اسم الدليل
let formDept = null
let editingId = null // null = وصل جديد
let editingScope = null // القسم الذي حُفظ فيه الوصل الجاري تعديله
let numberTouched = false // هل غيّر المستخدم رقم الوصل بيده؟
let method = null // 'cash' | 'cheque' | 'transfer' | null
let methodTouched = false // هل اختار المستخدم الطريقة بيده؟
let messageTimer = null

const receiptDate = createDateField()
$('.host-date', el).appendChild(receiptDate.el)

// قائمة العملات: تُؤخذ من «إضافات ← عملة جديدة»، والافتراضي «دينار»
const currencySelect = $('.f-currency', el)
fillCurrencySelect(currencySelect)
window.addEventListener('settings-changed', () => {
  fillCurrencySelect(currencySelect)
  updateReceiptText()
})

const numberInput = $('.f-number', el)

/* ================== رقم الوصل ================== */
// أرقام فقط (الأرقام العربية تتحول إلى لاتينية)
numberInput.addEventListener('input', () => {
  numberTouched = true
  numberInput.value = toLatin(numberInput.value).replace(/\D/g, '')
})

/* ================== الدليل المحاسبي ================== */
function refreshAccounts() {
  accountMap = new Map(loadRows(ACCOUNTS_STORE, 'all').map((r) => [r.number, r.name]))
}

/* ================== طريقة القبض (نقد / صك / حوالة) ================== */
function setMethod(next) {
  method = next
  $('.m-cash', el).checked = next === 'cash'
  $('.m-cheque', el).checked = next === 'cheque'
  $('.m-transfer', el).checked = next === 'transfer'
  $('.field-cheque', el).classList.toggle('hidden', next !== 'cheque')
  $('.field-iban', el).classList.toggle('hidden', next !== 'transfer')
  updateReceiptText()
}

// أول حساب يُدخل يحدد الطريقة تلقائياً (صندوق = نقد، غير ذلك = صك)،
// ما دام المستخدم لم يختر الطريقة بيده
function autoMethodFromFirstAccount() {
  if (methodTouched) return
  for (const tr of tbody.querySelectorAll('tr')) {
    const name = accountMap.get($('.in-acc', tr).value.trim())
    if (name) {
      const detected = isCashName(name) ? 'cash' : 'cheque'
      if (detected !== method) setMethod(detected)
      return
    }
  }
}

// ثلاث علامات: نقد أو صك أو حوالة (لا تجتمع)
$('.m-cash', el).addEventListener('change', (e) => {
  methodTouched = true
  setMethod(e.target.checked ? 'cash' : null)
  refreshLines()
})
$('.m-cheque', el).addEventListener('change', (e) => {
  methodTouched = true
  setMethod(e.target.checked ? 'cheque' : null)
  refreshLines()
})
$('.m-transfer', el).addEventListener('change', (e) => {
  methodTouched = true
  setMethod(e.target.checked ? 'transfer' : null)
  refreshLines()
})

/* ================== أسطر الجدول ================== */
function addLine() {
  const tr = document.createElement('tr')
  tr.innerHTML = `
    <td class="c-amount"><input class="in-amount amount" inputmode="decimal" autocomplete="off" /></td>
    <td class="c-acc"><input class="in-acc" type="text" autocomplete="off" /></td>
    <td class="c-name"><span class="acc-name"></span> <em class="acc-kind"></em></td>
    <td class="c-details"><input class="in-details" type="text" autocomplete="off" /></td>
    <td class="c-del"><button class="btn btn-small btn-danger btn-del" type="button">حذف</button></td>
  `
  tbody.appendChild(tr)
  return tr
}

// اسم الحساب + نوعه (نقد/صك) + تمييز السطر المخالف لطريقة القبض
function updateLine(tr) {
  const number = $('.in-acc', tr).value.trim()
  const nameEl = $('.acc-name', tr)
  const kindEl = $('.acc-kind', tr)

  tr.classList.remove('mismatch')
  kindEl.textContent = ''
  kindEl.classList.remove('bad')

  if (!number) {
    nameEl.textContent = ''
    nameEl.classList.remove('missing')
    return false
  }

  const name = accountMap.get(number)
  if (!name) {
    nameEl.textContent = 'غير موجود في الدليل'
    nameEl.classList.add('missing')
    return false
  }

  nameEl.textContent = name
  nameEl.classList.remove('missing')

  const cash = isCashName(name)
  kindEl.textContent = cash ? 'نقد' : method === 'transfer' ? 'حوالة' : 'صك'

  // مخالفة: طريقة النقد لا تقبل إلا حسابات الصندوق، والصك والحوالة لا يقبلان حسابات الصندوق
  const mismatch = method !== null && (method === 'cash') !== cash
  tr.classList.toggle('mismatch', mismatch)
  kindEl.classList.toggle('bad', mismatch)
  return mismatch
}

function refreshLines() {
  autoMethodFromFirstAccount()

  let mismatches = 0
  tbody.querySelectorAll('tr').forEach((tr) => {
    if (updateLine(tr)) mismatches++
  })

  const note = $('.method-note', el)
  if (mismatches === 0) {
    note.textContent = ''
  } else if (method === 'cash') {
    note.textContent = 'طريقة النقد: يجب أن يحتوي اسم كل حساب على كلمة «صندوق».'
  } else {
    const word = method === 'transfer' ? 'الحوالة' : 'الصك'
    note.textContent = `طريقة ${word}: لا يجوز استعمال حسابات الصندوق (الصندوق يعني نقداً).`
  }

  updateTotals()
}

function removeLine(tr) {
  if (tbody.children.length > 1) {
    tr.remove()
  } else {
    // آخر سطر: نفرّغه بدل حذفه
    tr.querySelectorAll('input').forEach((i) => (i.value = ''))
  }
}

/* ================== المجموع ونص الوصل ================== */
function updateTotals() {
  let total = 0
  tbody.querySelectorAll('tr').forEach((tr) => {
    total += toMilli($('.in-amount', tr).value)
  })

  $('.t-total', el).textContent = fmtMilli(total)
  fillWords(total)
  updateReceiptText(total)
  return total
}

// المبلغ كتابة يُملأ تلقائياً من المجموع والعملة (ويمكن تعديله يدوياً بعد ذلك)
function fillWords(total) {
  $('.f-words', el).value = total ? amountToWords(total / 1000, $('.f-currency', el).value) : ''
}

// «استلمت المبلغ أعلاه ... المبلغ كتابة ... من السيد ... رقم الصك ... أمين الصندوق ...»
function updateReceiptText(total = null) {
  if (total === null) {
    total = [...tbody.querySelectorAll('tr')].reduce(
      (sum, tr) => sum + toMilli($('.in-amount', tr).value),
      0
    )
  }

  $('.rt-total', el).textContent = total ? fmtMilli(total) : '........'
  $('.rt-currency', el).textContent = $('.f-currency', el).value
  $('.rt-words', el).textContent = $('.f-words', el).value.trim() || '........'
  $('.rt-name', el).textContent = $('.f-receiver', el).value.trim() || '........'

  // رقم الصك: يظهر إذا كانت الطريقة صكاً وأُدخل الرقم
  const cheque = toLatin($('.f-cheque', el).value).trim()
  $('.rt-cheque-line', el).classList.toggle('hidden', !(method === 'cheque' && cheque))
  $('.rt-cheque', el).textContent = cheque

  // رقم IBAN: يظهر إذا كانت الطريقة حوالة وأُدخل الرقم
  const iban = cleanIban($('.f-iban', el).value)
  $('.rt-iban-line', el).classList.toggle('hidden', !(method === 'transfer' && iban))
  $('.rt-iban', el).textContent = iban

  // أمين الصندوق: في آخر النص
  $('.rt-cashier', el).textContent = $('.f-cashier', el).value.trim() || '........'
}

$('.f-currency', el).addEventListener('change', () => updateTotals())
$('.f-receiver', el).addEventListener('input', () => updateReceiptText())
$('.f-words', el).addEventListener('input', () => updateReceiptText())
$('.f-cheque', el).addEventListener('input', () => updateReceiptText())
$('.f-iban', el).addEventListener('input', (e) => {
  e.target.value = cleanIban(e.target.value)
  updateReceiptText()
})
$('.f-cashier', el).addEventListener('input', () => updateReceiptText())

tbody.addEventListener('input', (e) => {
  const target = e.target
  if (target.classList.contains('amount')) {
    target.value = toLatin(target.value).replace(/[^\d.,]/g, '')
    updateTotals()
  }
  if (target.classList.contains('in-acc')) {
    target.value = toLatin(target.value).replace(/\s/g, '')
    refreshLines()
  }
})

// المبلغ: بدون فواصل أثناء الكتابة، ومع فواصل الآلاف عند الخروج من الحقل
tbody.addEventListener('focusin', (e) => {
  if (e.target.classList.contains('amount')) {
    e.target.value = e.target.value.replace(/,/g, '')
  }
})
tbody.addEventListener('focusout', (e) => {
  if (e.target.classList.contains('amount')) {
    const milli = toMilli(e.target.value)
    e.target.value = milli ? fmtMilli(milli) : ''
  }
})

tbody.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-del')
  if (!btn) return
  removeLine(btn.closest('tr'))
  refreshLines()
})

$('.btn-add-line', el).addEventListener('click', () => {
  addLine().querySelector('.in-amount').focus()
})

/* ================== رسائل الأخطاء ================== */
function message(text) {
  // رسالة منبثقة صغيرة من الأسفل بدل النص الأحمر
  $('.form-error', el).textContent = ''
  if (text) showToast(text, 'warn')
}

/* ================== وضع التعديل ================== */
function setEditMode(doc) {
  const on = Boolean(doc)
  $('.edit-banner', el).classList.toggle('hidden', !on)
  $('.edit-number', el).textContent = doc ? doc.number : ''
  $('.btn-save', el).textContent = on ? 'حفظ التعديل' : 'حفظ الوصل'
  $('.btn-new', el).textContent = on ? 'إلغاء التعديل' : 'وصل جديد'
}

/* ================== وصل جديد ================== */
const deptLabel = () =>
  state.dept === 'all' ? 'الكل (يظهر الوصل في جميع الأقسام)' : DEPARTMENTS[state.dept]

function resetForm() {
  editingId = null
  editingScope = null
  numberTouched = false
  methodTouched = false
  setEditMode(null)
  setMethod(null)

  numberInput.value = numbering.next(state.dept) // الرقم المقترح، ويمكن تغييره
  receiptDate.setValue(todayISO())
  fillCurrencySelect(currencySelect, '') // الافتراضي: دينار
  $('.f-receiver', el).value = ''
  $('.f-cashier', el).value = ''
  $('.f-words', el).value = ''
  $('.f-cheque', el).value = ''
  $('.f-iban', el).value = ''
  $('.f-dept', el).value = deptLabel()

  tbody.replaceChildren()
  addLine()
  addLine()
  refreshLines()
  message('')
}

// يُستدعى من صفحة الكشف: يملأ الحقول بوصل محفوظ
function loadForEdit(doc) {
  refreshAccounts()
  resetForm()
  editingId = doc.id
  editingScope = doc.scope
  formDept = state.dept
  setEditMode(doc)

  numberInput.value = doc.number
  receiptDate.setValue(doc.date)
  fillCurrencySelect(currencySelect, doc.currency ?? '')
  $('.f-receiver', el).value = doc.receiverName ?? ''
  $('.f-cashier', el).value = doc.cashierName ?? ''
  $('.f-words', el).value = doc.amountWords ?? ''
  $('.f-cheque', el).value = doc.chequeNumber ?? ''
  $('.f-iban', el).value = doc.ibanNumber ?? ''

  // الطريقة المحفوظة تبقى كما هي (لا يغيّرها الاكتشاف التلقائي)
  methodTouched = true
  setMethod(doc.method ?? null)

  tbody.replaceChildren()
  for (const line of doc.lines?.length ? doc.lines : [{}]) {
    const tr = addLine()
    $('.in-amount', tr).value = line.amount ? fmtMilli(Math.round(line.amount * 1000)) : ''
    $('.in-acc', tr).value = line.accountNumber ?? ''
    $('.in-details', tr).value = line.details ?? ''
  }
  refreshLines()
}

/* ================== الحفظ ================== */
function save(andPrint = false) {
  const isNew = editingId === null

  // رقم الوصل: إلزامي، أرقام فقط، وأكبر من صفر
  const rawNumber = toLatin(numberInput.value).replace(/\D/g, '')
  if (!rawNumber) {
    numberInput.focus()
    return message('أدخل رقم الوصل (أرقام فقط)')
  }
  const n = parseInt(rawNumber, 10)
  if (!Number.isSafeInteger(n) || n < 1) {
    numberInput.focus()
    return message('رقم الوصل يجب أن يكون رقماً أكبر من صفر')
  }
  const number = String(n)

  const date = receiptDate.getValue()
  if (!date) return message('اختر تاريخ الوصل')

  // الوصل الجديد يُحفظ في القسم المختار حالياً، والمعدَّل يبقى في قسمه الأصلي
  const scope = isNew ? state.dept : editingScope
  const docs = loadRows(STORE_KEY, scope)

  // رقم الوصل لا يتكرر بين الوصولات التي تظهر معاً في هذا القسم
  const duplicate = loadVisible(STORE_KEY, scope).some(
    (d) => d.id !== editingId && (d.number === number || parseInt(d.number, 10) === n)
  )
  if (duplicate) {
    numberInput.focus()
    return message(`رقم الوصل ${number} موجود مسبقاً، اكتب رقماً آخر`)
  }

  // طريقة القبض: نقد أو صك أو حوالة
  if (!method) return message('اختر طريقة القبض: نقد (من الصندوق) أو صك أو حوالة')

  // الصك: يجب إدخال رقم الصك
  const chequeNumber = toLatin($('.f-cheque', el).value).trim()
  if (method === 'cheque' && !chequeNumber) {
    $('.f-cheque', el).focus()
    return message('أدخل رقم الصك')
  }

  // الحوالة: يجب إدخال رقم IBAN (أحرف وأرقام، من 15 إلى 34 خانة)
  const ibanNumber = cleanIban($('.f-iban', el).value)
  if (method === 'transfer' && !ibanNumber) {
    $('.f-iban', el).focus()
    return message('أدخل رقم IBAN')
  }
  if (method === 'transfer' && !/^[A-Z0-9]{15,34}$/.test(ibanNumber)) {
    $('.f-iban', el).focus()
    return message('رقم IBAN غير صحيح (من 15 إلى 34 خانة من الأحرف والأرقام)')
  }

  // ===== أسطر الجدول =====
  const lines = []
  let total = 0
  const rows = [...tbody.querySelectorAll('tr')]

  for (let index = 0; index < rows.length; index++) {
    const tr = rows[index]
    const amountText = $('.in-amount', tr).value.trim()
    const accNumber = $('.in-acc', tr).value.trim()
    const details = $('.in-details', tr).value.trim()

    // سطر فارغ تماماً: نتجاوزه
    if (!amountText && !accNumber && !details) continue

    const row = index + 1
    const amount = toMilli(amountText)
    const accName = accountMap.get(accNumber) ?? ''

    if (!accNumber) return message(`السطر ${row}: أدخل رقم الدليل`)
    if (!accName) return message(`السطر ${row}: رقم الدليل غير موجود في الدليل المحاسبي`)
    if (!amount) return message(`السطر ${row}: أدخل المبلغ`)

    // الحساب يجب أن يطابق طريقة القبض
    const cash = isCashName(accName)
    if (method === 'cash' && !cash) {
      return message(`السطر ${row}: في النقد يجب أن يحتوي اسم الحساب على كلمة «صندوق»`)
    }
    if (method !== 'cash' && cash) {
      return message(`السطر ${row}: حساب الصندوق يعني نقداً. اختر «نقد» أو غيّر الحساب`)
    }

    total += amount
    lines.push({ amount: amount / 1000, accountNumber: accNumber, accountName: accName, details })
  }

  if (lines.length === 0) return message('أضف سطراً واحداً على الأقل في الجدول')

  const data = {
    number,
    date,
    currency: $('.f-currency', el).value,
    receiverName: $('.f-receiver', el).value.trim(), // المستفيد
    cashierName: $('.f-cashier', el).value.trim(), // أمين الصندوق
    amountWords: $('.f-words', el).value.trim(), // المبلغ كتابة
    method, // cash | cheque | transfer
    chequeNumber: method === 'cheque' ? chequeNumber : '',
    ibanNumber: method === 'transfer' ? ibanNumber : '',
    lines,
    total: total / 1000,
  }

  // حفظ التعديل
  if (!isNew) {
    const index = docs.findIndex((d) => d.id === editingId)
    if (index === -1) return message('هذا الوصل لم يعد موجوداً')
    docs[index] = { ...docs[index], ...data, updatedAt: new Date().toISOString() }
    saveRows(STORE_KEY, scope, docs)
    if (andPrint) printVoucher('receipt', data)
    numbering.reserve(scope, number)
    resetForm()
    navigate('page-receipt-report') // الرجوع إلى الكشف
    showToast(`تم تعديل وصل القبض رقم ${number}`, 'edit')
    return
  }

  // وصل جديد
  docs.push({ id: Date.now(), ...data, createdAt: new Date().toISOString() })
  saveRows(STORE_KEY, scope, docs)
  if (andPrint) printVoucher('receipt', data)
  numbering.reserve(scope, number)
  resetForm()
  showToast(`تم حفظ وصل القبض رقم ${number}`, 'success')
}

$('.btn-save', el).addEventListener('click', () => save(false))
$('.btn-save-print', el).addEventListener('click', () => save(true))
$('.btn-new', el).addEventListener('click', () => {
  const wasEditing = editingId !== null
  resetForm()
  if (wasEditing) navigate('page-receipt-report') // إلغاء التعديل
})

/* ================== واجهة الصفحة ================== */
// تُنفَّذ كلما فُتحت الصفحة أو تغيّر القسم
function render() {
  refreshAccounts()
  $('.dept-badge', el).textContent = DEPARTMENTS[state.dept]
  $('.f-dept', el).value = deptLabel()

  // الوصولات لكل قسم: عند تغيير القسم نبدأ وصلاً جديداً حتى لا يُحفظ في القسم الخطأ
  if (formDept !== null && formDept !== state.dept) resetForm()
  formDept = state.dept

  // نحدّث الرقم المقترح فقط إذا لم يكتب المستخدم رقماً بيده
  if (editingId === null && !numberTouched) numberInput.value = numbering.next(state.dept)

  refreshLines()
}

resetForm()

export default { id: 'page-receipt', el, render, reset: resetForm, loadForEdit }