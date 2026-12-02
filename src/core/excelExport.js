// تصدير الجداول إلى Excel (ورقة من اليمين لليسار، تنسيق موحد)
import { showToast } from './toast.js'

const LINE = { style: 'thin', color: { argb: 'FF9AA7B5' } }
const BORDERS = { top: LINE, left: LINE, bottom: LINE, right: LINE }
const HEAD_FILL = 'FF1F6FB5'
const FOOT_FILL = 'FFEEF3F8'

const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const asCell = (c) => (c !== null && typeof c === 'object' ? c : { v: c })
const spanOf = (cells) => cells.reduce((sum, c) => sum + (asCell(c).colSpan ?? 1), 0)
const headRows = (head) => (Array.isArray(head?.[0]) ? head : head ? [head] : [])
const cleanName = (name) =>
    String(name || 'Sheet1').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet1'

// يكتب صفوفاً (رأس / بيانات / مجاميع) ويدعم دمج الخلايا (colSpan / rowSpan)
function writeRows(ws, rowNo, rows, kind, used) {
    for (const cells of rows) {
        let col = 1
        for (const raw of cells) {
            const cell = asCell(raw)
            while (used.has(`${rowNo}:${col}`)) col++

            const colSpan = cell.colSpan ?? 1
            const rowSpan = cell.rowSpan ?? 1
            const isNum = typeof cell.v === 'number' && Number.isFinite(cell.v)

            ws.getCell(rowNo, col).value = cell.v ?? ''

            for (let r = rowNo; r < rowNo + rowSpan; r++) {
                for (let c = col; c < col + colSpan; c++) {
                    used.add(`${r}:${c}`)
                    const target = ws.getCell(r, c)
                    target.border = BORDERS
                    target.alignment = {
                        horizontal: cell.align ?? 'center',
                        vertical: 'middle',
                        wrapText: true,
                    }
                    if (kind === 'head') {
                        target.font = { bold: true, color: { argb: 'FFFFFFFF' } }
                        target.fill = solid(HEAD_FILL)
                    } else {
                        if (kind === 'foot' || cell.bold) target.font = { bold: true }
                        if (cell.fill) target.fill = solid(cell.fill)
                        else if (kind === 'foot') target.fill = solid(FOOT_FILL)
                    }
                    if (isNum) target.numFmt = Number.isInteger(cell.v) ? '#,##0' : '#,##0.###'
                }
            }

            if (colSpan > 1 || rowSpan > 1) {
                ws.mergeCells(rowNo, col, rowNo + rowSpan - 1, col + colSpan - 1)
            }
            col += colSpan
        }
        rowNo++
    }
    return rowNo
}

/**
 * options:
 *  fileName, sheetName, title, notes[], widths[] (بعدد الحروف), freezeHeader
 *  tables: [{ title?, notes?[], head, body, foot? }]
 *   head  = ['عنوان', ...] أو [[صف1], [صف2]] (للعناوين المزدوجة)
 *   cell  = قيمة، أو { v, colSpan, rowSpan, fill, bold, align }
 */
export async function exportToExcel({
    fileName,
    sheetName,
    title,
    notes = [],
    widths = [],
    tables = [],
    freezeHeader = false,
}) {
    try {
        const mod = await import('exceljs')
        const ExcelJS = mod.default ?? mod

        const wb = new ExcelJS.Workbook()
        wb.creator = 'تنظيم مستندات الكلية'
        const ws = wb.addWorksheet(cleanName(sheetName || title), {
            views: [{ rightToLeft: true }],
            pageSetup: {
                orientation: 'landscape',
                paperSize: 9,
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0,
            },
        })

        const totalCols = Math.max(
            widths.length,
            1,
            ...tables.flatMap((t) =>
                [...headRows(t.head), ...(t.body ?? []), ...(t.foot ?? [])].map(spanOf)
            )
        )
        for (let i = 1; i <= totalCols; i++) ws.getColumn(i).width = widths[i - 1] ?? 16

        let row = 1

        // سطر نصي واحد ممتد على كل الأعمدة
        const textLine = (text, font, height) => {
            if (!text) return
            if (totalCols > 1) ws.mergeCells(row, 1, row, totalCols)
            const c = ws.getCell(row, 1)
            c.value = text
            c.font = font
            c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
            if (height) ws.getRow(row).height = height
            row++
        }

        textLine(title, { bold: true, size: 15 }, 26)
        for (const note of notes) textLine(note, { size: 11 })
        if (title || notes.length) row++

        let headEnd = 0
        tables.forEach((table, index) => {
            if (index > 0) row++ // سطر فارغ بين الجداول
            textLine(table.title, { bold: true, size: 13 }, 22)
            for (const note of table.notes ?? []) textLine(note, { size: 11 })

            const used = new Set()
            row = writeRows(ws, row, headRows(table.head), 'head', used)
            headEnd = row - 1
            row = writeRows(ws, row, table.body ?? [], 'body', used)
            row = writeRows(ws, row, table.foot ?? [], 'foot', used)
        })

        if (freezeHeader && tables.length === 1 && headEnd) {
            ws.views = [{ rightToLeft: true, state: 'frozen', ySplit: headEnd }]
        }

        // تنزيل الملف
        const buffer = await wb.xlsx.writeBuffer()
        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
        const stamp = new Date().toISOString().slice(0, 10)
        const safe = String(fileName || title || 'تقرير').replace(/[\\/:*?"<>|]/g, '-')
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `${safe} ${stamp}.xlsx`
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 2000)

        showToast(`تم تصدير الملف: ${link.download}`, 'success')
    } catch (error) {
        console.error(error)
        showToast(`تعذّر التصدير: ${error.message}`, 'delete')
    }
}

// ميزان مراجعة: مجموعات أعمدة (مدين / دائن) بعد الدليل واسم الحساب
// groups = عناوين المجموعات، keys = مفاتيح الأرقام بالترتيب (مدين، دائن لكل مجموعة)
// الأرقام مخزنة بالألف (milli) كما في صفحات الميزان
export function exportTrialBalance({ fileName, sheetName, title, notes, groups, keys, rows, totals }) {
    const head = [
        [
            { v: 'الدليل المحاسبي', rowSpan: 2 },
            { v: 'اسم الحساب', rowSpan: 2 },
            ...groups.map((g) => ({ v: g, colSpan: 2 })),
        ],
        groups.flatMap(() => ['مدين', 'دائن']),
    ]
    const body = rows.map((r) => [r.number, r.name, ...keys.map((k) => r[k] / 1000)])
    const foot = [[{ v: 'المجموع', colSpan: 2 }, ...keys.map((k) => totals[k] / 1000)]]

    return exportToExcel({
        fileName,
        sheetName,
        title,
        notes,
        widths: [16, 40, ...keys.map(() => 16)],
        freezeHeader: true,
        tables: [{ head, body, foot }],
    })
}