// الصفحة الرئيسية: شعار DOCS FLOW مع أنيميشن افتتاحي، وبيانات المطوّر
import logoUrl from '../assets/logo.png'

const DEVELOPER = {
    name: 'محمد أحمد',
    phone: '+964 777 086 0343',
    phoneLink: '+9647770860343',
    email: 'mohammedahmedkadhim@gmail.com',
}

const TITLE = 'DOCS FLOW'
const TAGLINE = 'نظام إدارة المستندات والحسابات'

const ICON = {
    user:
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
    phone:
        '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    mail:
        '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
}

const letters = (text) =>
    [...text]
        .map((ch, i) =>
            ch === ' '
                ? '<span class="hs-gap"></span>'
                : `<span class="hs-letter" style="--i:${i}">${ch}</span>`,
        )
        .join('')

// يبني الصفحة الرئيسية داخل العنصر، وكل استدعاء يعيد تشغيل الأنيميشن من البداية
export function renderHome(section) {
    section.innerHTML = `
    <div class="hs-stage">
      <div class="hs-bg">
        <span class="hs-blob hs-blob-1"></span>
        <span class="hs-blob hs-blob-2"></span>
        <span class="hs-blob hs-blob-3"></span>
        <span class="hs-grid"></span>
      </div>

      <canvas class="hs-canvas"></canvas>
      <span class="hs-beam"></span>
      <span class="hs-flash"></span>

      <div class="hs-center">
        <div class="hs-logo-wrap">
          <span class="hs-ring hs-ring-1"></span>
          <span class="hs-ring hs-ring-2"></span>
          <span class="hs-orbit"><i></i><i></i><i></i></span>
          <span class="hs-pulse"></span>
          <span class="hs-wave"></span>
          <span class="hs-wave hs-wave-2"></span>
          <div class="hs-logo">
            <img src="${logoUrl}" alt="DOCS FLOW" draggable="false" />
            <span class="hs-shine" style="-webkit-mask-image:url(${logoUrl});mask-image:url(${logoUrl})"></span>
          </div>
        </div>

        <h1 class="hs-title" dir="ltr" aria-label="${TITLE}">${letters(TITLE)}</h1>
        <p class="hs-tagline">${TAGLINE}</p>
        <span class="hs-line"></span>
      </div>

      <div class="hs-credit">
        <div class="hs-chip" style="--d:3.9s">${ICON.user}<span>برمجة وتطوير: <b>${DEVELOPER.name}</b></span></div>
        <a class="hs-chip" style="--d:4.1s" href="tel:${DEVELOPER.phoneLink}">${ICON.phone}<span dir="ltr">${DEVELOPER.phone}</span></a>
        <a class="hs-chip" style="--d:4.3s" href="mailto:${DEVELOPER.email}">${ICON.mail}<span dir="ltr">${DEVELOPER.email}</span></a>
      </div>
    </div>
  `

    // الصفحة تبدأ من أسفل النافبار مباشرة مهما كان ارتفاعه
    const stage = section.querySelector('.hs-stage')
    const nav = document.querySelector('nav')
    const fit = () => stage.style.setProperty('--hs-top', `${nav ? Math.round(nav.getBoundingClientRect().bottom) : 57}px`)
    fit()
    window.removeEventListener('resize', renderHome.onResize)
    renderHome.onResize = fit
    window.addEventListener('resize', fit)

    startParticles(section, stage)
}

/* ================== جسيمات تتجمع لتشكّل الشعار ثم تنفجر ================== */
const ASSEMBLE_END = 2.45 // ثانية: لحظة اكتمال الشعار والانفجار
const easeOut = (x) => 1 - Math.pow(1 - x, 3)
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

let logoSamples = null // نقاط الشعار (تُحسب مرة واحدة)

function sampleLogo(img) {
    if (logoSamples) return logoSamples
    const W = 260
    const H = Math.round((img.naturalHeight / img.naturalWidth) * W)
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, W, H)
    const data = ctx.getImageData(0, 0, W, H).data
    const points = []
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4
            if (data[i + 3] > 200) points.push({ x: x / W, y: y / H, c: `rgb(${data[i]},${data[i + 1]},${data[i + 2]})` })
        }
    }
    // نحدّ العدد للحفاظ على السلاسة
    const max = 3200
    const step = Math.max(1, points.length / max)
    logoSamples = []
    for (let k = 0; k < points.length; k += step) logoSamples.push(points[Math.floor(k)])
    return logoSamples
}

function startParticles(section, stage) {
    const canvas = stage.querySelector('.hs-canvas')
    const wrap = stage.querySelector('.hs-logo-wrap')
    const logoImg = stage.querySelector('.hs-logo img')
    if (!canvas || !logoImg) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return canvas.remove()

    const ctx = canvas.getContext('2d')
    let particles = []
    let ambient = []
    let w = 0
    let h = 0
    let dpr = 1
    let t0 = 0
    let burst = false

    function setup() {
        dpr = Math.min(2, window.devicePixelRatio || 1)
        const rect = stage.getBoundingClientRect()
        w = rect.width
        h = rect.height
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
        canvas.style.width = `${w}px`
        canvas.style.height = `${h}px`

        const wr = wrap.getBoundingClientRect()
        const left = wr.left - rect.left
        const top = wr.top - rect.top
        const samples = sampleLogo(logoImg)
        const reach = Math.max(w, h)

        particles = samples.map((p) => {
            const angle = Math.random() * Math.PI * 2
            const dist = reach * (0.55 + Math.random() * 0.6)
            return {
                tx: left + p.x * wr.width,
                ty: top + p.y * wr.height,
                sx: w / 2 + Math.cos(angle) * dist,
                sy: h / 2 + Math.sin(angle) * dist,
                color: p.c,
                delay: Math.random() * 0.7,
                dur: 1.3 + Math.random() * 0.7,
                swirl: (Math.random() - 0.5) * 260,
                size: 1.3 + Math.random() * 1.6,
                vx: 0,
                vy: 0,
            }
        })
        ambient = Array.from({ length: 70 }, () => ({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 0.8 + Math.random() * 2,
            speed: 6 + Math.random() * 18,
            phase: Math.random() * 6.28,
        }))
    }

    function frame(now) {
        if (!canvas.isConnected) return
        if (section.classList.contains('hidden')) return // الصفحة غير ظاهرة: يُعاد البدء عند فتحها
        if (!t0) t0 = now
        const t = (now - t0) / 1000
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        ctx.globalCompositeOperation = 'source-over'

        if (!burst && t >= ASSEMBLE_END) {
            burst = true
            const cx = w / 2
            const cy = h / 2
            for (const p of particles) {
                const dx = p.tx - cx
                const dy = p.ty - cy
                const len = Math.hypot(dx, dy) || 1
                const power = 120 + Math.random() * 420
                p.vx = (dx / len) * power + (Math.random() - 0.5) * 80
                p.vy = (dy / len) * power + (Math.random() - 0.5) * 80
            }
        }

        // الجسيمات
        for (const p of particles) {
            let x
            let y
            let alpha = 1
            if (!burst) {
                const k = Math.min(1, Math.max(0, (t - p.delay) / p.dur))
                const e = easeInOut(k)
                const o = Math.sin(Math.PI * easeOut(k)) * p.swirl
                const dx = p.tx - p.sx
                const dy = p.ty - p.sy
                const len = Math.hypot(dx, dy) || 1
                x = p.sx + dx * e + (-dy / len) * o
                y = p.sy + dy * e + (dx / len) * o
                alpha = Math.min(1, k * 3 + 0.05)
            } else {
                const s = t - ASSEMBLE_END
                x = p.tx + p.vx * s
                y = p.ty + p.vy * s
                alpha = Math.max(0, 1 - s / 0.9)
                if (alpha <= 0) continue
            }
            ctx.globalAlpha = alpha
            ctx.fillStyle = p.color
            ctx.fillRect(x, y, p.size, p.size)
        }

        // وهج يتزايد أثناء التجمع
        if (!burst && t > 1.2) {
            const g = ctx.createRadialGradient(w / 2, h * 0.38, 0, w / 2, h * 0.38, Math.min(w, h) * 0.5)
            const a = Math.min(0.5, (t - 1.2) * 0.4)
            g.addColorStop(0, `rgba(40,150,255,${a})`)
            g.addColorStop(1, 'rgba(40,150,255,0)')
            ctx.globalAlpha = 1
            ctx.fillStyle = g
            ctx.fillRect(0, 0, w, h)
        }

        // شرارات هادئة بعد الانفجار تطفو للأعلى باستمرار
        if (t > ASSEMBLE_END + 0.2) {
            const fade = Math.min(1, (t - ASSEMBLE_END - 0.2) / 1.2)
            for (const a of ambient) {
                const y = (((a.y - (t - ASSEMBLE_END) * a.speed) % h) + h) % h
                const tw = 0.5 + 0.5 * Math.sin(t * 2 + a.phase)
                ctx.globalAlpha = fade * (0.25 + tw * 0.5)
                ctx.fillStyle = '#2aa3ff'
                ctx.beginPath()
                ctx.arc(a.x, y, a.r, 0, 6.283)
                ctx.fill()
            }
        }
        requestAnimationFrame(frame)
    }

    const begin = () => {
        setup()
        requestAnimationFrame(frame)
    }
    logoImg.complete ? begin() : logoImg.addEventListener('load', begin, { once: true })
}