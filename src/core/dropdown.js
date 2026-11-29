// يحوّل كل <select> في البرنامج إلى قائمة منسدلة مخصصة بتصميم قوائم النافبار.
// الـ select الأصلي يبقى موجوداً ومخفياً، فكل الكود الحالي (value و change و options...) يعمل كما هو.

const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')
const indexDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex')

// القائمة المفتوحة حالياً (واحدة فقط في كل مرة)
let current = null

document.addEventListener('click', (e) => {
    if (current && !e.composedPath().includes(current.root)) current.close()
})
window.addEventListener('resize', () => current?.close())
window.addEventListener(
    'scroll',
    (e) => {
        if (current && !current.list.contains(e.target)) current.close()
    },
    true
)

export function enhanceSelect(select) {
    // قوائم التقويم (الشهر والسنة) تبقى كما هي
    if (select.dataset.enhanced || select.multiple || select.closest('.date-popup')) return
    select.dataset.enhanced = '1'
    select.classList.add('dd-native')

    const root = document.createElement('div')
    root.className = 'dd'
    root.innerHTML = `
    <button type="button" class="dd-button">
      <span class="dd-text"></span>
      <span class="dd-arrow">▾</span>
    </button>
    <ul class="dd-list hidden" role="listbox"></ul>
  `
    select.after(root)

    const button = root.querySelector('.dd-button')
    const text = root.querySelector('.dd-text')
    const list = root.querySelector('.dd-list')

    const isOpen = () => !list.classList.contains('hidden')

    // النص الظاهر + حالة التعطيل + تمييز العنصر المختار
    function updateText() {
        const option = select.options[select.selectedIndex]
        text.textContent = option ? option.textContent : ''
        button.disabled = select.disabled
        root.classList.toggle('disabled', select.disabled)
        list.querySelectorAll('li').forEach((li, index) => {
            li.classList.toggle('selected', index === select.selectedIndex)
        })
    }

    // بناء عناصر القائمة من خيارات الـ select
    function renderList() {
        list.replaceChildren()
            ;[...select.options].forEach((option, index) => {
                const item = document.createElement('li')
                item.textContent = option.textContent
                item.setAttribute('role', 'option')
                if (option.disabled) item.classList.add('disabled')
                item.addEventListener('click', (e) => {
                    e.preventDefault() // حتى لا يتحرك الـ label
                    if (!option.disabled) choose(index)
                })
                list.append(item)
            })
        updateText()
    }

    // القائمة مثبتة على الشاشة (لا يقصّها جدول أو إطار تمرير)، وتفتح لأعلى إذا لم يكفِ المكان أسفلها
    function place() {
        const rect = button.getBoundingClientRect()
        const below = window.innerHeight - rect.bottom - 8
        const above = rect.top - 8
        const up = below < 200 && above > below

        Object.assign(list.style, {
            minWidth: `${rect.width}px`,
            maxHeight: `${Math.min(320, up ? above : below)}px`,
            right: `${document.documentElement.clientWidth - rect.right}px`,
            left: 'auto',
            top: up ? 'auto' : `${rect.bottom}px`,
            bottom: up ? `${window.innerHeight - rect.top}px` : 'auto',
        })
    }

    function open() {
        if (select.disabled) return
        current?.close()
        place()
        list.classList.remove('hidden')
        root.classList.add('open')
        list.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
        current = { root, list, close }
    }

    function close() {
        list.classList.add('hidden')
        root.classList.remove('open')
        if (current?.root === root) current = null
    }

    function choose(index) {
        const changed = index !== select.selectedIndex
        indexDescriptor.set.call(select, index)
        updateText()
        close()
        if (changed) {
            select.dispatchEvent(new Event('input', { bubbles: true }))
            select.dispatchEvent(new Event('change', { bubbles: true }))
        }
    }

    // الأسهم لتغيير الاختيار بدون فتح القائمة
    function step(direction) {
        const options = [...select.options]
        let index = select.selectedIndex + direction
        while (index >= 0 && index < options.length && options[index].disabled) index += direction
        if (index >= 0 && index < options.length) choose(index)
    }

    button.addEventListener('click', () => (isOpen() ? close() : open()))
    button.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close()
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            step(e.key === 'ArrowDown' ? 1 : -1)
        }
    })

    // عندما يغيّر الكود القيمة مباشرة (select.value = ...) نحدّث النص
    Object.defineProperty(select, 'value', {
        configurable: true,
        get() {
            return valueDescriptor.get.call(this)
        },
        set(next) {
            valueDescriptor.set.call(this, next)
            updateText()
        },
    })
    Object.defineProperty(select, 'selectedIndex', {
        configurable: true,
        get() {
            return indexDescriptor.get.call(this)
        },
        set(next) {
            indexDescriptor.set.call(this, next)
            updateText()
        },
    })

    // عندما يغيّر الكود الخيارات (replaceChildren...) أو يعطّل القائمة
    new MutationObserver(renderList).observe(select, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['disabled', 'label'],
    })

    renderList()
}

function enhanceAll(scope) {
    scope.querySelectorAll('select').forEach(enhanceSelect)
}

// القوائم الموجودة الآن + أي قائمة تُضاف لاحقاً (في أي صفحة حالية أو مستقبلية)
enhanceAll(document)
new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
            if (node.nodeType !== 1) continue
            if (node.tagName === 'SELECT') enhanceSelect(node)
            else enhanceAll(node)
        }
    }
}).observe(document.body, { childList: true, subtree: true })