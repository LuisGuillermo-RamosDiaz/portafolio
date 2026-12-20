import { bayTime, lightAt, parseTime, stamp, sunTimes } from './hours'
import { createFlock } from './flock'
import { signature } from './formation'
import { flyBy, setSound } from './sound'
import { decodeMessage, encodeMessage, type Message } from './keepsake'
import { sea } from './ocean'
import { studio } from './studio'
import { pack, unpack, validPath, resample, clamp, type Point } from './gestures'

const byId = (id: string) => document.getElementById(id)!
const stage = byId('stage')
const canvas = byId('birds') as HTMLCanvasElement
const es = document.documentElement.lang === 'es'
const tr = (en: string, spanish: string) => (es ? spanish : en)
const fontLoaded = document.fonts.load('785 100px Manrope').catch(() => [])
const flock = createFlock(canvas)
const orb = byId('orb')
const ocean = sea(
  byId('sky') as HTMLCanvasElement,
  byId('weather') as HTMLCanvasElement,
  orb,
  flock.strike,
  (pixels) => {
    const field = flock.light(pixels)
    const middle = (roleY || viewHeight * 0.54) / Math.max(1, viewHeight)
    byId('role').classList.toggle('pale', field.shade(0.5, middle) >= 4)
    byId('actions').classList.toggle('pale', field.shade(0.56, 0.7) >= 4)
  }
)
const profile = byId('profile') as HTMLDialogElement
const sharing = byId('sharing') as HTMLDialogElement
const language = byId('language') as HTMLAnchorElement
let message: Message | null = null
let dark = false
let storm = false
let path: Point[] = []
let replayTimer = 0
let movedOrb = false
let lastGesture: Point[] = []
let pointer: number | undefined
let cursor: Point | undefined
let didDrag = false
let noticeTimer = 0
let tipTimer = 0
function hint(text: string) {
  clearTimeout(tipTimer)
  byId('role').textContent = text
  tipTimer = window.setTimeout(() => {
    byId('role').textContent = tr('Software Developer', 'Desarrollador de software')
  }, 4400)
}
let filmController: AbortController | undefined
let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
let sound = false

let roleY = 0
let viewWidth = 0,
  viewHeight = 0
function resize() {
  viewWidth = stage.clientWidth
  viewHeight = stage.clientHeight
  ocean.refresh()
  const bottom = flock.form(message ?? { text: signature })
  stage.style.setProperty('--role', bottom + Math.min(viewHeight * 0.035, 34) + 'px')
  if (document.body.classList.contains('ready')) protectRole()
}
function release() {
  ocean.signal()
  if (path.length) ocean.play(path)
  else if (storm) ocean.hit(0.22 + 0.56 * Math.random(), 0.43)
  flock.fly()
  flyBy()
}
function speed() {
  document.body.classList.toggle('still', !motion)
  flock.setSpeed(motion ? 1 : 0)
  ocean.move(motion)
  byId('motion').setAttribute(
    'aria-label',
    motion ? tr('Pause motion', 'Pausar movimiento') : tr('Play motion', 'Activar movimiento')
  )
  byId('motion')
    .querySelector('path')!
    .setAttribute('d', motion ? 'M8 5v14m8-14v14' : 'M6 4 19 12 6 20Z')
  byId('release').hidden = !motion
}
byId('motion').onclick = () => {
  motion = !motion
  speed()
}
byId('sound').onclick = async () => {
  sound = !sound
  try {
    await setSound(sound)
  } catch {
    sound = false
    notify(tr('Sound unavailable', 'Audio no disponible'))
  }
  byId('sound').setAttribute('aria-pressed', String(sound))
  byId('sound').querySelector('span')!.textContent = sound
    ? tr('Sound on', 'Con sonido')
    : tr('Sound off', 'Sin sonido')
}
byId('release').onclick = release
function point(e: PointerEvent): Point {
  return { x: clamp(e.clientX / stage.clientWidth), y: clamp(e.clientY / stage.clientHeight) }
}
function moveOrb(p: Point) {
  const x = Math.max(0.058, Math.min(0.942, p.x))
  const low = x > 0.61 || x < 0.19 ? 0.765 : 0.824
  cursor = { x, y: Math.max(0.125, Math.min(low, p.y)) }
  stage.classList.toggle('eclipse', !dark && cursor.y < 0.35)
  stage.classList.toggle('night', dark || cursor.y < 0.35)
  orb.classList.add('raised')
  ocean.drag(cursor.x, cursor.y)
  if (motion) flock.point(cursor.x * viewWidth, cursor.y * viewHeight)
}
function writeURL(push = false) {
  const hash = message ? encodeMessage(message) : ''
  route(path.length ? (hash || '#g1') + '.' + pack(path) : hash, push)
  byId('pass').hidden = (!path.length && !orb.classList.contains('raised')) || !!message
}
function direct(points: Point[]) {
  window.clearTimeout(replayTimer)
  path = points
  flock.carry(points)
  writeURL()
  release()
  if (!message) {
    window.setTimeout(() => {
      if (!message && path === points && motion)
        hint(tr('Share your flight with the arrow above', 'Comparte tu vuelo con la flecha de arriba'))
    }, 5500)
  }
}

orb.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return
  orb.setPointerCapture(e.pointerId)
  movedOrb = false
  cursor = point(e)
  if (!dark && !message && cursor.y > 0.5)
    hint(tr('Lift the sun above the flock', 'Eleva el sol sobre las aves'))
})
orb.addEventListener('pointermove', (e) => {
  if (!orb.hasPointerCapture(e.pointerId) || !cursor) return
  if (Math.hypot(e.movementX, e.movementY) > 0 || Math.abs(point(e).y - cursor.y) > 0.006) movedOrb = true
  if (movedOrb) moveOrb(point(e))
})
function drop() {
  ocean.drop()
  writeURL()
  flock.point(-1000, 0)
}
orb.addEventListener('pointerup', drop)
orb.addEventListener('pointercancel', drop)
orb.addEventListener('click', (e) => {
  if (!movedOrb || e.detail === 0) byId('theme').click()
  movedOrb = false
})
orb.addEventListener('keydown', (e) => {
  const s = ocean.snapshot()
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    moveOrb({
      x: s.x + (e.key === 'ArrowRight' ? 0.03 : e.key === 'ArrowLeft' ? -0.03 : 0),
      y: s.y + (e.key === 'ArrowDown' ? 0.03 : e.key === 'ArrowUp' ? -0.03 : 0),
    })
    drop()
  }
})
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || e.target !== stage) return
  pointer = e.pointerId
  stage.setPointerCapture(pointer)
  didDrag = false
  const p = point(e)
  lastGesture = [p]
  if (motion) ocean.hit(p.x, p.y)
})
stage.addEventListener('pointermove', (e) => {
  if (e.target === orb && orb.hasPointerCapture(e.pointerId)) return
  if (e.target === stage) flock.point(e.clientX, e.clientY)
  else flock.point(-1000, 0)
  if (pointer !== e.pointerId || !motion) return
  const p = point(e)
  const last = lastGesture[lastGesture.length - 1]
  if (Math.hypot(p.x - last.x, p.y - last.y) < 0.006) return
  didDrag = true
  if (lastGesture.length > 220) lastGesture = lastGesture.filter((_, i) => i % 2 === 0)
  lastGesture.push(p)
  ocean.draw(lastGesture)
  if (p.y > 0.854) ocean.hit(p.x, p.y)
})
stage.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') flock.point(-1000, 0)
  if (pointer !== e.pointerId) return
  pointer = undefined
  ocean.draw([])
  if (!motion) return
  const flight = resample(lastGesture)
  if (didDrag && flight.length) direct(flight)
  else if (!didDrag && point(e).y < 0.85) {
    if (storm && !path.length) flock.fly()
    else release()
  }
})
stage.addEventListener('pointercancel', () => {
  pointer = undefined
  ocean.draw([])
  flock.point(-1000, 0)
})
stage.addEventListener('pointerleave', () => flock.point(-1000, 0))
window.addEventListener('blur', () => flock.point(-1000, 0))

function notify(text: string) {
  clearTimeout(noticeTimer)
  const label = document.querySelector('dialog[open] .notice') ?? byId('status')
  document.querySelectorAll('.notice, #status').forEach((n) => (n.textContent = ''))
  label.textContent = text
  noticeTimer = window.setTimeout(() => (label.textContent = ''), 2600)
}

const clock = byId('clock')
const dial = byId('dial')
const hour = byId('hour') as HTMLInputElement
let day = bayTime()
let times = sunTimes(day.index)
let selected: number | null = null
let preset = false
let firstVisit = true
function face() {
  const t = selected ?? (preset ? (dark ? 0 : times.set) : day.minutes)
  const live = selected === null && !preset
  const label = stamp(t)
  clock.querySelector('time')!.textContent = label
  clock.classList.toggle('live', live)
  hour.value = String(t)
  hour.setAttribute('aria-valuetext', label)
  const rise = times.rise / 14.4,
    set = times.set / 14.4
  hour.style.setProperty(
    '--ribbon',
    `linear-gradient(90deg,#1e285a,#405796 ${rise - 6}%,#fba0a0 ${rise}%,#ffdaaa ${rise + 4}%,#78c5f4 50%,#ffca83 ${set - 6}%,#fc784d ${set}%,#484686 ${set + 6}%,#1e285a)`
  )
  byId('phase').textContent = live
    ? tr('Live in Mazatlán', 'Ahora en Mazatlán')
    : tr('Mazatlán time', 'Hora de Mazatlán')
  byId('now').textContent = tr('Now ', 'Ahora ') + stamp(day.minutes)
}
function selectTime(next: number | null, commit = true) {
  clearTimeout(tipTimer)
  byId('role').textContent = tr('Software Developer', 'Desarrollador de software')
  selected = next
  preset = false
  day = bayTime()
  times = sunTimes(day.index)
  storm = false
  appearance(true)
  if (commit) writeURL()
}
function toggleDial(open: boolean) {
  dial.hidden = !open
  clock.setAttribute('aria-expanded', String(open))
}
clock.onclick = () => toggleDial(dial.hidden)
// Only commit the address on release. A single drag may emit hundreds
// of input events, enough to trip the browser's history write limits.
hour.oninput = () => selectTime(Number(hour.value), false)
hour.onchange = () => writeURL()
byId('now').onclick = () => selectTime(null)
for (const option of dial.querySelectorAll<HTMLButtonElement>('[data-moment]')) {
  option.onclick = () => {
    const key = option.dataset.moment as keyof typeof times | 'night'
    selectTime(key === 'night' ? 0 : times[key])
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dial.hidden) {
    toggleDial(false)
    clock.focus()
  }
})
function closeOutside(e: Event) {
  if (!dial.hidden && !byId('timepiece').contains(e.target as Node)) toggleDial(false)
}
document.addEventListener('pointerdown', closeOutside)
document.addEventListener('focusin', closeOutside)

function appearance(instant = false) {
  const light = preset ? undefined : lightAt(selected ?? day.minutes, day.index)
  if (light) dark = light.dark >= 0.5
  face()
  stage.classList.remove('eclipse')
  orb.classList.remove('raised')
  const theme = byId('theme')
  stage.classList.toggle('night', dark || storm)
  stage.classList.toggle('storm', storm)
  orb.hidden = storm
  orb.setAttribute(
    'aria-label',
    dark
      ? tr(
          'Move the moon with the arrow keys or press to switch skies',
          'Mueve la luna con las flechas o pulsa para cambiar de cielo'
        )
      : tr(
          'Lift the sun with the arrow keys or press to switch skies',
          'Eleva el sol con las flechas o pulsa para cambiar de cielo'
        )
  )
  orb.querySelector('span')!.textContent = dark
    ? tr('Move the moon', 'Mueve la luna')
    : tr('Lift the sun', 'Eleva el sol')
  ocean.setLight(dark, storm, instant, light)
  theme.setAttribute('aria-label', dark ? tr('Sunset', 'Atardecer') : tr('Night sky', 'Cielo nocturno'))
  byId('storm').setAttribute('aria-pressed', String(storm))
  byId('storm').querySelector('span')!.textContent = storm
    ? tr('Clear skies', 'Despejar')
    : tr('Call a storm', 'Trae la tormenta')
  byId('storm')
    .querySelector('path')!
    .setAttribute(
      'd',
      storm ? 'M3 12h13a4 4 0 1 0-4-4M3 7h4M5 17h10a3 3 0 1 1-3 3' : 'M14 2 4 14h7l-1 8 10-12h-7z'
    )
  theme.setAttribute('aria-pressed', String(dark))
  theme
    .querySelector('path')!
    .setAttribute(
      'd',
      dark
        ? 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
        : 'M20.7 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11ZM17 3v5m-2.5-2.5h5'
    )
}

function route(hash: string, push = false) {
  const url = new URL(location.href)
  url.search = storm ? (dark ? '?night&storm' : '?storm') : dark ? '?night' : ''
  if (!preset) {
    url.search = ''
    if (selected !== null || hash || storm || orb.classList.contains('raised'))
      url.searchParams.set('at', stamp(selected ?? day.minutes).replace(':', ''))
    if (storm) url.search += '&storm'
  } else if (!storm && !dark && !orb.classList.contains('raised')) url.search = '?sunset'
  if (!storm && orb.classList.contains('raised')) {
    const s = ocean.snapshot()
    url.searchParams.set('light', Math.round(s.x * 1000) + '-' + Math.round(s.y * 1000))
  }
  url.hash = hash
  if (push) history.pushState(null, '', url)
  else history.replaceState(null, '', url)
  language.href = (es ? '/' : '/es/') + url.search + url.hash
}

function display(next: Message | null, arrive: boolean) {
  flock.point(-1000, 0)
  message = next
  stage.classList.toggle('custom', !!message)
  byId('share').hidden = !message
  byId('role').hidden = !!message
  byId('create').querySelector('span')!.textContent = message
    ? tr('Edit', 'Editar')
    : tr('Write in the sky', 'Escribe en el cielo')
  byId('artwork').textContent = message
    ? 'text' in message
      ? message.text
      : tr('A drawing made of birds', 'Un dibujo hecho de aves')
    : ''
  resize()
  if (arrive) {
    ocean.signal()
    flock.fly(true)
    flyBy()
  }
}

byId('theme').onclick = () => {
  preset = true
  selected = null
  dark = !dark
  storm = false
  appearance()
  writeURL()
}
byId('storm').onclick = () => {
  storm = !storm
  clearTimeout(tipTimer)
  byId('role').textContent = tr('Software Developer', 'Desarrollador de software')
  appearance()
  writeURL()
  if (storm && motion) {
    window.setTimeout(() => {
      if (storm && !message && !document.querySelector('dialog[open]') && !path.length)
        hint(tr('Drag across the sky to draw lightning', 'Arrastra sobre el cielo para dibujar rayos'))
    }, 1400)
  }
}

const compose = studio(byId('studio') as HTMLDialogElement, (next) => {
  path = []
  flock.carry([])
  byId('pass').hidden = true
  const hash = encodeMessage(next)
  route(hash, true)
  display(decodeMessage(hash), true)
  if (byId('create').matches(':focus-visible')) byId('share').focus({ preventScroll: true })
})
byId('create').onclick = () => compose(message)

for (const dialog of document.querySelectorAll('dialog')) {
  const button = dialog.querySelector<HTMLButtonElement>('.close')!
  button.onclick = () => dialog.close()
  const notice = document.createElement('div')
  notice.className = 'notice'
  notice.setAttribute('role', 'status')
  dialog.append(notice)
  dialog.addEventListener('close', () => {
    notice.textContent = ''
    flock.point(-1000, 0)
  })
}
byId('contact').onclick = (event) => {
  event.preventDefault()
  profile.showModal()
}
byId('email').onclick = async () => {
  try {
    await navigator.clipboard.writeText('contact@guillermoramos.dev')
    notify(tr('Email copied', 'Correo copiado'))
  } catch {
    const range = document.createRange()
    range.selectNodeContents(profile.querySelector('.mail a')!)
    const selection = getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    notify(tr('Select and copy the address', 'Selecciona y copia el correo'))
  }
}
const address = byId('address') as HTMLInputElement
const video = byId('movie') as HTMLButtonElement
function showSharing() {
  profile.close()
  video.hidden = !('VideoEncoder' in window)
  address.hidden = true
  byId('native').hidden = !navigator.share
  sharing.showModal()
}
byId('pass').onclick = showSharing
byId('share').onclick = showSharing
byId('shareSite').onclick = showSharing
sharing.addEventListener('close', () => filmController?.abort())
video.onclick = async () => {
  const controller = new AbortController()
  filmController = controller
  const original = video.textContent
  video.disabled = true
  video.textContent = '0%'
  flock.pause(true)
  try {
    const { film } = await import('./movie')
    await film(
      message ?? { text: signature },
      ocean.snapshot(),
      flock.seed,
      path,
      innerWidth < innerHeight,
      controller.signal,
      (percent) => {
        video.textContent = percent + '%'
      }
    )
  } catch {
    if (!controller.signal.aborted)
      notify(
        tr('Video unavailable here. Try saving an image.', 'Video no disponible. Prueba guardar una imagen.')
      )
  } finally {
    filmController = undefined
    video.disabled = false
    video.textContent = original
    flock.pause(false)
  }
}
byId('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    notify(tr('Link copied', 'Enlace copiado'))
  } catch {
    address.hidden = false
    address.value = location.href
    address.select()
  }
}
byId('save').onclick = async () => {
  try {
    await ocean.photograph(canvas)
  } catch {
    notify(tr('Image unavailable. Try copying the link.', 'Imagen no disponible. Puedes copiar el enlace.'))
  }
}
byId('native').onclick = async () => {
  try {
    await navigator.share({ title: tr('A sky for you', 'Un cielo para ti'), url: location.href })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      notify(tr('Sharing failed. Copy the link instead.', 'No se pudo compartir. Copia el enlace.'))
    }
  }
}

async function openPage() {
  document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
  clearTimeout(replayTimer)
  const parts = location.hash.split('.')
  const next = decodeMessage(parts[0])
  const valid = parts.length === 2 && validPath(parts[1]) && (next || parts[0] === '#g1')
  path = valid ? unpack(parts[1]) : []
  const query = new URLSearchParams(location.search)
  selected = parseTime(query.get('at'))
  preset =
    selected === null &&
    (query.has('night') || query.has('sunset') || query.has('light') || query.has('storm') || !!location.hash)
  dark = query.has('night')
  storm = query.has('storm')
  appearance(true)
  if (location.hash && !valid && !(next && parts.length === 1))
    notify(tr('Invalid flight link', 'Enlace de vuelo inválido'))
  flock.carry(path)
  if (firstVisit && !path.length && !next) flock.enter()
  firstVisit = false
  display(next, !!next && !path.length)
  const placement = query.get('light')
  if (!storm && placement && /^\d{1,3}-\d{1,3}$/.test(placement)) {
    const [x, y] = placement.split('-').map(Number)
    moveOrb({ x: x / 1000, y: y / 1000 })
    drop()
  }
  writeURL()
  if (path.length && motion) replayTimer = window.setTimeout(release, 850)
}

function syncClock() {
  if (document.hidden) return
  const now = bayTime()
  if (now.minutes === day.minutes && now.index === day.index) return
  day = now
  times = sunTimes(day.index)
  if (
    !preset &&
    selected === null &&
    !storm &&
    !orb.classList.contains('raised') &&
    !message &&
    !path.length &&
    pointer === undefined
  ) {
    appearance(true)
  } else if (preset || selected !== null) face()
  else byId('now').textContent = tr('Now ', 'Ahora ') + stamp(day.minutes)
}
window.setInterval(syncClock, 10000)
document.addEventListener('visibilitychange', syncClock)
window.addEventListener('popstate', openPage)
await fontLoaded
await new Promise(requestAnimationFrame)
speed()
await openPage()
document.body.classList.add('ready')
const role = byId('role')
function protectRole() {
  roleY = role.offsetTop + role.offsetHeight / 2
  flock.protect(role.offsetTop, role.offsetWidth, role.offsetHeight)
}
new ResizeObserver(protectRole).observe(role)
protectRole()
new ResizeObserver(() => {
  if (viewWidth !== stage.clientWidth || viewHeight !== stage.clientHeight) resize()
}).observe(stage)
