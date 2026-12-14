// التواقيع الثابتة: أسماء مثبّتة على مناصب (مثل المحاسب ← فلان)
// تُعرَّف من «إضافات ← التواقيع الثابتة»، وتظهر تلقائياً أسفل طباعة:
// موازين المراجعة، سجل الأستاذ العام، سجل اليومية العامة
// (وفي مصمم الطباعة يمكن تعديلها أو حذفها لتلك الطباعة فقط)
import { loadRows, saveRows } from './storage.js'

const STORE = 'print-signers' // [{ id, position, name }] بالترتيب

// الصفحات التي تُطبع معها التواقيع الثابتة (سجل الأستاذ العام يمررها بنفسه)
export const FIXED_SIGNER_PAGES = [
  'page-general-journal',
  'page-tb-monthly-balances',
  'page-tb-monthly-totals',
  'page-tb-annual-before',
  'page-tb-annual-after',
]

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()

export const getFixedSigners = () => loadRows(STORE, 'all')

// للطباعة: [{ position, name }] بدون الفارغة
export const fixedSignersForPrint = () =>
  getFixedSigners()
    .map((s) => ({ position: clean(s.position), name: clean(s.name) }))
    .filter((s) => s.position || s.name)

function save(list) {
  saveRows(STORE, 'all', list)
  window.dispatchEvent(new Event('settings-changed'))
}

export function addFixedSigner(position, name) {
  position = clean(position)
  name = clean(name)
  if (!position) return { ok: false, error: 'اختر المنصب أولاً' }
  if (!name) return { ok: false, error: 'اكتب الاسم أولاً' }
  const list = getFixedSigners()
  const item = { id: String(Date.now()), position, name }
  list.push(item)
  save(list)
  return { ok: true, item }
}

export function updateFixedSigner(id, position, name) {
  position = clean(position)
  name = clean(name)
  if (!position) return { ok: false, error: 'اختر المنصب أولاً' }
  if (!name) return { ok: false, error: 'اكتب الاسم أولاً' }
  const list = getFixedSigners()
  const item = list.find((s) => String(s.id) === String(id))
  if (!item) return { ok: false, error: 'التوقيع غير موجود' }
  Object.assign(item, { position, name })
  save(list)
  return { ok: true, item }
}

export function removeFixedSigner(id) {
  const list = getFixedSigners()
  const item = list.find((s) => String(s.id) === String(id))
  if (!item) return { ok: false, error: 'التوقيع غير موجود' }
  save(list.filter((s) => s !== item))
  return { ok: true, item }
}

// تحريك توقيع للأعلى (-1) أو للأسفل (+1) — الترتيب نفسه في الطباعة (من اليمين)
export function moveFixedSigner(id, step) {
  const list = getFixedSigners()
  const i = list.findIndex((s) => String(s.id) === String(id))
  const j = i + step
  if (i < 0 || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  save(list)
}
