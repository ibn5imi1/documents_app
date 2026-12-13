// طباعة مستند واحد (صرف / قيد / قبض) عبر نافذة طباعة المتصفح
// تُبنى الصفحة داخل iframe مخفي ثم يُستدعى print() عليه
import { formatDate } from './dates.js'
import { openPrintDesignerWith } from './printDesigner.js'
import { amountToWords } from './amountWords.js'

const esc = (v) =>
    String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const money = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 3 })
const date = (d) => (d ? formatDate(d) : '')

const TITLES = {
    payment: 'مستند صرف',
    journal: 'مستند قيد',
    receipt: 'وصل قبض',
}

function makeTable(head, body, foot) {
    const table = document.createElement('table')
    const row = (cells, tag) => {
        const tr = document.createElement('tr')
        for (const c of cells) {
            const cell = document.createElement(tag)
            if (c && typeof c === 'object') {
                cell.textContent = c.text ?? ''
                if (c.words) {
                    // المبلغ كتابة بجانب «المجموع» (يُنسَّق في مصمم الطباعة)
                    const words = document.createElement('span')
                    words.dataset.words = '1'
                    words.textContent = c.words
                    cell.append(words)
                }
                if (c.span) cell.colSpan = c.span
            } else cell.textContent = c ?? ''
            tr.append(cell)
        }
        return tr
    }
    const thead = table.createTHead()
    thead.append(row(head, 'th'))
    const tbody = table.createTBody()
    for (const r of body) tbody.append(row(r, 'td'))
    if (foot) table.createTFoot().append(row(foot, 'td'))
    return table
}

const noteLines = (pairs) => {
    const items = pairs.filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${v}`)
    const lines = []
    for (let i = 0; i < items.length; i += 3) lines.push(items.slice(i, i + 3).join('   |   '))
    return lines
}

function source(kind, data) {
    const lines = data.lines ?? []
    let pairs
    if (kind === 'payment') {
        pairs = [
            ['رقم المستند', data.number],
            ['التاريخ', date(data.date)],
            ['المستفيد', data.beneficiary],
            ['رقم الصك', data.chequeNumber],
            ['تاريخ الصك', date(data.chequeDate)],
            ['العملة', data.currency],
            ['رقم القيد', data.journalNumber],
        ]
    } else if (kind === 'journal') {
        pairs = [
            ['النوع', data.type],
            ['رقم المستند', data.number],
            ['التاريخ', date(data.date)],
            ['رقم السند', data.bondNumber],
            ['تاريخ السند', date(data.bondDate)],
            ['العملة', data.currency],
            ['رقم القيد', data.journalNumber],
        ]
    } else {
        const method = { cash: 'نقد', cheque: 'صك', transfer: 'حوالة' }[data.method] ?? ''
        pairs = [
            ['رقم الوصل', data.number],
            ['التاريخ', date(data.date)],
            ['المستفيد', data.receiverName],
            ['أمين الصندوق', data.cashierName],
            ['طريقة القبض', method],
            ['رقم الصك', data.chequeNumber],
            ['رقم IBAN', data.ibanNumber],
            ['العملة', data.currency],
        ]
    }

    const notes = noteLines(pairs)
    // المبلغ كتابة: ما كُتب في المستند، وإلا يُحسب تلقائياً من المجموع
    const words = data.amountWords || amountToWords(kind === 'receipt' ? data.total : data.totalDebit, data.currency)
    if (data.statement) notes.push(`البيان: ${data.statement}`)
    if (data.cancelled) notes.push('المستند ملغى')

    const tables = []
    if (kind === 'receipt') {
        tables.push(
            makeTable(
                ['ت', 'رقم الدليل', 'اسم الدليل', 'التفاصيل', 'المبلغ'],
                lines.map((l, i) => [i + 1, l.accountNumber, l.accountName, l.details, money(l.amount)]),
                [{ text: 'المجموع', span: 4, words }, money(data.total)]
            )
        )
    } else {
        tables.push(
            makeTable(
                ['ت', 'رقم الدليل', 'اسم الدليل', 'مدين', 'دائن'],
                lines.map((l, i) => [i + 1, l.accountNumber, l.accountName, l.debit ? money(l.debit) : '', l.credit ? money(l.credit) : '']),
                [{ text: 'المجموع', span: 3, words }, money(data.totalDebit), money(data.totalCredit)]
            )
        )
    }

    const signers = (data.signers ?? [])
        .map((s) => (typeof s === 'string' ? { position: s, name: '' } : { position: s?.position ?? s?.role ?? '', name: s?.name ?? '' }))
        .filter((s) => s.position || s.name)


    // حقول يمكن كتابتها داخل الترويسة والتذييل بين أقواس، مثل {البيان} و{المستفيد}
    const all = {
        'رقم المستند': data.number,
        'تاريخ المستند': date(data.date),
        'البيان': data.statement,
        'المستفيد': data.beneficiary || data.receiverName,
        'رقم الصك': data.chequeNumber,
        'تاريخ الصك': date(data.chequeDate),
        'العملة': data.currency,
        'رقم القيد': data.journalNumber,
        'النوع': data.type,
        'رقم السند': data.bondNumber,
        'تاريخ السند': date(data.bondDate),
        'أمين الصندوق': data.cashierName,
        'المبلغ كتابة': words,
        'المجموع': money(kind === 'receipt' ? data.total : data.totalDebit),
    }
    const fields = {}
    for (const [k, v] of Object.entries(all)) fields[k] = v == null ? '' : String(v)

    return { title: `${TITLES[kind]} رقم ${data.number}`, notes, tables, fields, currency: data.currency, signers }
}

// يفتح «مصمم الطباعة» (ترويسة، تذييل، ورق...) لمستند واحد
export function printVoucher(kind, data) {
    openPrintDesignerWith(source(kind, data))
}