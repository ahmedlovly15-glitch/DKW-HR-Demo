import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'

const logoUrl = `${import.meta.env.BASE_URL}dkw-tanta-theme.jpg`

function normalizeEgyptianMobile(input) {
  if (input == null) return null
  const western = String(input)
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  let digits = western.replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('0020')) digits = digits.slice(4)
  else if (digits.startsWith('20') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2)
  if (digits.length === 10 && digits.startsWith('1')) digits = `0${digits}`
  if (!/^01[0125]\d{8}$/.test(digits)) return null
  return digits
}

function formatMobile(phone) {
  if (!phone || phone.length !== 11) return phone || ''
  return `${phone.slice(0, 3)} ${phone.slice(3, 7)} ${phone.slice(7)}`
}

function formatCairo(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function paintFoil(ctx, width, height) {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  const base = ctx.createLinearGradient(0, 0, width, height)
  base.addColorStop(0, '#c5ccd6')
  base.addColorStop(0.28, '#f4f7fb')
  base.addColorStop(0.5, '#9aa3b2')
  base.addColorStop(0.72, '#e7ebf1')
  base.addColorStop(1, '#7d8796')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  ctx.globalAlpha = 0.28
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 14
  for (let x = -height; x < width + height; x += 36) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + height * 0.8, height)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  ctx.fillStyle = '#1c2430'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'rtl'
  ctx.font = '700 28px Tahoma, "Segoe UI", sans-serif'
  ctx.fillText('اكشط هنا', width / 2, height / 2 - 16)
  ctx.font = '600 15px Tahoma, "Segoe UI", sans-serif'
  ctx.fillStyle = '#334155'
  ctx.fillText('اكشط حوالي نص الكارت', width / 2, height / 2 + 18)
  ctx.restore()
}

function ScratchFoil({ onProgress, onHalf }) {
  const canvasRef = useRef(null)
  const onProgressRef = useRef(onProgress)
  const onHalfRef = useRef(onHalf)

  useEffect(() => {
    onProgressRef.current = onProgress
    onHalfRef.current = onHalf
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return undefined

    const layout = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintFoil(ctx, rect.width, rect.height)
    }
    layout()

    let drawing = false
    let last = null
    let moves = 0

    const point = (event) => {
      const rect = canvas.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }

    const erase = (x, y) => {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = '#000'
      ctx.beginPath()
      ctx.arc(x, y, 26, 0, Math.PI * 2)
      ctx.fill()
    }

    const stroke = (from, to) => {
      const dist = Math.hypot(to.x - from.x, to.y - from.y)
      const steps = Math.max(1, Math.ceil(dist / 8))
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps
        erase(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)
      }
    }

    const measure = () => {
      const { width, height } = canvas
      if (!width || !height) return 0
      const pixels = ctx.getImageData(0, 0, width, height).data
      let clear = 0
      let samples = 0
      for (let i = 3; i < pixels.length; i += 16) {
        samples += 1
        if (pixels[i] < 32) clear += 1
      }
      return samples ? (clear / samples) * 100 : 0
    }

    const report = () => {
      const pct = measure()
      onProgressRef.current(pct)
      if (pct >= 50) onHalfRef.current(pct)
    }

    const down = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      drawing = true
      canvas.setPointerCapture?.(event.pointerId)
      last = point(event)
      erase(last.x, last.y)
    }
    const move = (event) => {
      if (!drawing) return
      const next = point(event)
      if (last) stroke(last, next)
      last = next
      moves += 1
      if (moves % 6 === 0) report()
    }
    const up = () => {
      if (!drawing) return
      drawing = false
      last = null
      report()
    }
    const blockMenu = (event) => event.preventDefault()

    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    canvas.addEventListener('contextmenu', blockMenu)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('contextmenu', blockMenu)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none"
      aria-label="طبقة الخدش"
    />
  )
}

function PrizeFace({ prize }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-5 py-6 text-center text-[#1a1208]">
      <div className="text-sm font-medium">جائزتك</div>
      <div className="mt-1 text-4xl font-black tracking-tight">{prize.discountLabel}</div>
      {prize.gift ? <div className="mt-2 text-xl font-semibold">هدية: {prize.gift}</div> : null}
      <div className="mt-4 rounded-full bg-[#1a1208] px-4 py-1.5 text-sm font-black text-[#f6b400]">وليك الأولوية</div>
    </div>
  )
}

export function ScratchPage() {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [serverName, setServerName] = useState('')
  const [serverPhone, setServerPhone] = useState('')
  const [phase, setPhase] = useState('form')
  const [prize, setPrize] = useState(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const progressRef = useRef(0)
  const revealingRef = useRef(false)

  useEffect(() => {
    const previous = document.title
    document.title = 'DKW Akademie | خربش واكسب'
    return () => {
      document.title = previous
    }
  }, [])

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    const trimmedName = name.trim()
    if (trimmedName.length < 2) {
      setError('اكتب اسمك')
      return
    }
    const normalized = normalizeEgyptianMobile(phone)
    if (!normalized) {
      setError('أدخل رقم موبايل مصري صحيح')
      return
    }
    setPhase('loading')
    try {
      const { data } = await api.post('/scratch/play', { phone: normalized, name: trimmedName })
      if (data.status === 'finished') {
        setPrize(null)
        setServerName('')
        setServerPhone('')
        setPhase('finished')
        return
      }
      setServerName(data.customerName || trimmedName)
      setServerPhone(data.phone || normalized)
      setProgress(0)
      progressRef.current = 0
      revealingRef.current = false
      if (data.revealed) {
        setPrize(data)
        setPhase('revealed')
      } else {
        setPrize(null)
        setPhase('scratch')
      }
    } catch (err) {
      setPhase('form')
      setError(err?.response?.data?.error || 'حصل خطأ. حاول تاني.')
    }
  }

  async function onHalf(pct) {
    if (revealingRef.current || !serverPhone) return
    revealingRef.current = true
    setError('')
    try {
      const { data } = await api.post('/scratch/reveal', {
        phone: serverPhone,
        scratchPercent: Math.round(pct * 10) / 10,
      })
      if (!data.revealed) {
        revealingRef.current = false
        setError(data.error || 'اكشط حوالي نص الكارت')
        return
      }
      setPrize(data)
      setPhase('revealed')
    } catch (err) {
      revealingRef.current = false
      const data = err?.response?.data
      if (data?.status === 'keep_scratching') {
        setError(data.error || 'اكشط حوالي نص الكارت')
        return
      }
      setError(data?.error || 'حصل خطأ. كمّل الخدش وحاول تاني.')
    }
  }

  function onProgress(pct) {
    if (Math.abs(pct - progressRef.current) < 1 && pct < 50) return
    progressRef.current = pct
    setProgress(Math.min(100, pct))
  }

  const showCard = phase === 'scratch' || phase === 'revealed'

  return (
    <div dir="rtl" lang="ar" className="relative min-h-screen overflow-hidden bg-[#f6b400] text-[#1a1208]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20"
        style={{ backgroundImage: `url(${logoUrl})` }}
      />
      <div className="relative">
        <header className="flex w-full items-center justify-center px-4 py-3">
          <img
            src={logoUrl}
            alt="DKW Akademie فرع طنطا"
            className="h-28 w-28 rounded-2xl object-cover shadow-md sm:h-32 sm:w-32"
            draggable={false}
          />
        </header>

        <main className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-8">
          <h1 className="text-center text-3xl font-black">خربش واكسب</h1>
          <p className="mt-1 text-center text-lg font-bold">فرع طنطا</p>

          {phase === 'finished' ? (
            <div className="mt-6 w-full rounded-3xl border border-[#1a1208]/15 bg-white/35 px-5 py-6 text-center">
              <div className="text-xl font-bold">انتهى العرض</div>
              <p className="mt-2 text-sm leading-6">كل الكروت اتوزعت. لو لعبت قبل كده، اكتب نفس الرقم عشان تشوف كرتك.</p>
            </div>
          ) : null}

          {phase === 'form' || phase === 'finished' || phase === 'loading' ? (
            <form onSubmit={onSubmit} className="mt-6 w-full space-y-3">
              <label className="block text-sm font-medium" htmlFor="scratch-name">
                الاسم
              </label>
              <input
                id="scratch-name"
                className="w-full rounded-2xl border border-[#1a1208]/20 bg-white/70 px-4 py-3 text-center text-lg text-[#1a1208] outline-none placeholder:text-[#1a1208]/40 focus:border-[#1a1208]"
                autoComplete="name"
                placeholder="اسمك"
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <label className="block text-sm font-medium" htmlFor="scratch-phone">
                رقم الموبايل
              </label>
              <input
                id="scratch-phone"
                className="w-full rounded-2xl border border-[#1a1208]/20 bg-white/70 px-4 py-3 text-center text-lg tracking-wider text-[#1a1208] outline-none placeholder:text-[#1a1208]/40 focus:border-[#1a1208]"
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01xxxxxxxxx"
                maxLength={20}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
              {error ? <div className="rounded-2xl bg-rose-950/10 px-3 py-2 text-sm text-rose-950">{error}</div> : null}
              <button
                type="submit"
                disabled={phase === 'loading'}
                className="w-full rounded-2xl bg-[#1a1208] px-4 py-3 text-base font-black text-[#f6b400] disabled:opacity-60"
              >
                {phase === 'loading' ? 'لحظات...' : 'ابدأ الخدش'}
              </button>
            </form>
          ) : null}

          {showCard ? (
            <div className="mt-6 w-full">
              <div className="mb-3 text-center">
                {serverName ? <div className="text-base font-bold">{serverName}</div> : null}
                <div className="text-sm" dir="ltr">
                  {formatMobile(serverPhone)}
                </div>
              </div>
              <div className="relative mx-auto h-64 w-full max-w-[360px] overflow-hidden rounded-[28px] border border-[#1a1208]/25 bg-[#ffe08a] shadow-[0_20px_60px_rgba(26,18,8,0.28)]">
                {phase === 'revealed' && prize ? (
                  <PrizeFace prize={prize} />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center text-[#1a1208]">
                    <div className="text-5xl font-black">؟</div>
                    <div className="mt-2 text-sm">جائزتك تحت الطبقة</div>
                  </div>
                )}
                {phase === 'scratch' ? <ScratchFoil onProgress={onProgress} onHalf={onHalf} /> : null}
              </div>
              {phase === 'revealed' && prize?.validFrom ? (
                <div className="mx-auto mt-4 max-w-[360px] space-y-1 text-center text-sm leading-6">
                  <div>يبدأ {formatCairo(prize.validFrom)}</div>
                  <div>ينتهي {formatCairo(prize.validUntil)}</div>
                  <p className="pt-1 font-semibold">الخصم يتطبق خلال 24 ساعة من ساعة التخربش</p>
                  <p className="font-semibold">اخد سكرين شوت بس</p>
                </div>
              ) : null}
              {phase === 'scratch' ? (
                <div className="mx-auto mt-3 h-1.5 w-full max-w-[360px] overflow-hidden rounded-full bg-[#1a1208]/15">
                  <div
                    className="h-full rounded-full bg-[#1a1208] transition-[width] duration-150"
                    style={{ width: `${Math.min(100, progress)}%` }}
                  />
                </div>
              ) : null}
              {error ? <div className="mt-3 rounded-2xl bg-rose-950/10 px-3 py-2 text-center text-sm text-rose-950">{error}</div> : null}
              {phase === 'scratch' ? (
                <p className="mt-3 text-center text-xs leading-5">اكشط بإيدك لحد ما يتشال حوالي نص الغطا.</p>
              ) : null}
              <button
                type="button"
                className="mx-auto mt-4 block text-sm underline"
                onClick={() => {
                  setPhase('form')
                  setError('')
                }}
              >
                تغيير الرقم
              </button>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  )
}
