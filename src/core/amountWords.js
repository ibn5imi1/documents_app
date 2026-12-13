// تحويل المبلغ إلى كتابة عربية (تفقيط)، مثل: «فقط خمسة وعشرون ألف دينار لا غير»
// الدينار = 1000 فلس، والدولار = 100 سنت، وبقية العملات يُكتب اسمها كما هو

const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة']
const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر']
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون']
const HUNDREDS = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة']

// [مفرد، مثنى، جمع (3-10)]
const SCALES = [
    null,
    ['ألف', 'ألفان', 'آلاف'],
    ['مليون', 'مليونان', 'ملايين'],
    ['مليار', 'ملياران', 'مليارات'],
    ['تريليون', 'تريليونان', 'تريليونات'],
]

const CURRENCIES = [
    { match: /دينار/, unit: ['دينار', 'ديناران', 'دنانير'], sub: ['فلس', 'فلسان', 'فلوس'], ratio: 1000 },
    { match: /دولار/, unit: ['دولار', 'دولاران', 'دولارات'], sub: ['سنت', 'سنتان', 'سنتات'], ratio: 100 },
    { match: /يورو/, unit: ['يورو', 'يورو', 'يورو'], sub: ['سنت', 'سنتان', 'سنتات'], ratio: 100 },
    { match: /ريال/, unit: ['ريال', 'ريالان', 'ريالات'], sub: ['هللة', 'هللتان', 'هللات'], ratio: 100 },
    { match: /ليرة/, unit: ['ليرة', 'ليرتان', 'ليرات'], sub: ['قرش', 'قرشان', 'قروش'], ratio: 100 },
]

// رقم من 1 إلى 999
function below1000(n) {
    const parts = []
    const h = Math.floor(n / 100)
    const rest = n % 100
    if (h) parts.push(HUNDREDS[h])
    if (rest) {
        if (rest <= 10) parts.push(ONES[rest])
        else if (rest < 20) parts.push(TEENS[rest - 10])
        else {
            const one = rest % 10
            const ten = TENS[Math.floor(rest / 10)]
            parts.push(one ? `${ONES[one]} و${ten}` : ten)
        }
    }
    return parts.join(' و')
}

// عدد صحيح موجب بالحروف (بدون اسم العملة)
export function numberToWords(n) {
    n = Math.floor(Math.abs(Number(n) || 0))
    if (n === 0) return 'صفر'
    const groups = []
    for (let scale = 0; n > 0; scale++) {
        const g = n % 1000
        n = Math.floor(n / 1000)
        if (!g) continue
        if (scale === 0 || !SCALES[scale]) {
            groups.unshift(below1000(g))
            continue
        }
        const [one, two, few] = SCALES[scale]
        const rest = g % 100
        if (g === 1) groups.unshift(one)
        else if (g === 2) groups.unshift(two)
        else groups.unshift(`${below1000(g)} ${rest >= 3 && rest <= 10 ? few : one}`)
    }
    return groups.join(' و')
}

// العدد مع المعدود: «دينار واحد»، «ديناران»، «ثلاثة دنانير»، «خمسة عشر دينار»
function counted(n, [one, two, few]) {
    if (n === 1) return `${one} واحد`
    if (n === 2) return two
    const rest = n % 100
    return `${numberToWords(n)} ${rest >= 3 && rest <= 10 ? few : one}`
}

// المبلغ كتابة مع العملة: «فقط ألف ومائتان وخمسون دينار و500 فلس لا غير»
export function amountToWords(amount, currency = 'دينار') {
    const value = Math.abs(Number(String(amount ?? '').replace(/[,٬\s]/g, '')) || 0)
    const name = String(currency || 'دينار').trim()
    const info = CURRENCIES.find((c) => c.match.test(name)) ?? { unit: [name, name, name], sub: null, ratio: 100 }

    let whole = Math.floor(value)
    let part = Math.round((value - whole) * info.ratio)
    if (part >= info.ratio) {
        whole += 1
        part = 0
    }

    const pieces = []
    if (whole || !part) pieces.push(counted(whole, info.unit))
    if (part) pieces.push(info.sub ? counted(part, info.sub) : `${part}/${info.ratio}`)
    return `فقط ${pieces.join(' و')} لا غير`
}
