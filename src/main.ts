import { createFlock } from './flock'
import { signature } from './formation'
import { flyBy, setSound } from './sound'
import { decodeMessage, encodeMessage, type Message } from './keepsake'
import { sea } from './ocean'
import { studio } from './studio'
import { readDuet, unpack } from './gestures'
import { createDuet } from './duet'

const byId = (id: string) => document.getElementById(id)!
const stage = byId('stage')
const canvas = byId('birds') as HTMLCanvasElement
const es = document.documentElement.lang === 'es'
const tr = (en: string, spanish: string) => es ? spanish : en
const fontLoaded = document.fonts.load('785 100px Manrope').catch(() => [])
const flock = createFlock(canvas)
const ocean = sea(byId('water') as HTMLCanvasElement, byId('sky') as HTMLImageElement, byId('night') as HTMLImageElement)
const profile = byId('profile') as HTMLDialogElement
const sharing = byId('sharing') as HTMLDialogElement
const language = byId('language') as HTMLAnchorElement
let message: Message | null = null
let dark = false
let noticeTimer = 0
let filmController: AbortController | undefined
let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
let sound = false
let returnHash = ''
const duet = createDuet(() => {
  route(returnHash)
  void openPage()
})
byId('join').onclick = () => {
  returnHash = location.hash
  route('duet',true)
  void openPage()
}

let viewWidth = 0, viewHeight = 0
function resize() {
  viewWidth = stage.clientWidth
  viewHeight = stage.clientHeight
  const bottom = flock.form(message ?? { text: signature })
  ocean.refresh()
  stage.style.setProperty('--role', (bottom + Math.min(innerHeight * .035, 34)) + 'px')
}
function release() {
  flock.fly()
  flyBy()
}
function speed() {
  document.body.classList.toggle('still', !motion)
  flock.setSpeed(motion ? 1 : 0)
  ocean.move(motion)
  byId('motion').setAttribute('aria-label', motion ? tr('Pause motion','Pausar movimiento') : tr('Play motion','Activar movimiento'))
  byId('motion').querySelector('path')!.setAttribute('d', motion ? 'M8 5v14m8-14v14' : 'M6 4 19 12 6 20Z')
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
    notify(tr('Sound unavailable','Audio no disponible'))
  }
  byId('sound').setAttribute('aria-pressed', String(sound))
  byId('sound').querySelector('span')!.textContent = sound ? tr('Sound on','Con sonido') : tr('Sound off','Sin sonido')
}
byId('release').onclick = release
let dragOrigin: [number,number] | undefined
let dragged = false
stage.addEventListener('pointerdown',e => {
  dragged = false
  dragOrigin = e.target === stage ? [e.clientX,e.clientY] : undefined
})
stage.addEventListener('pointermove', e => {
  if (dragOrigin && Math.hypot(e.clientX-dragOrigin[0], e.clientY-dragOrigin[1]) > 7) dragged = true
  if (e.target === stage) flock.point(e.clientX, e.clientY)
  else flock.point(-1000,0)
})
stage.addEventListener('pointerup', e => {
  dragOrigin = undefined
  if (e.pointerType !== 'mouse') flock.point(-1000,0)
})
stage.addEventListener('pointerleave', () => flock.point(-1000,0))
stage.addEventListener('click', e => {
  if (e.target === stage && motion && !dragged) release()
})

function notify(text: string) {
  clearTimeout(noticeTimer)
  const label = document.querySelector('dialog[open] .notice') ?? byId('status')
  document.querySelectorAll('.notice, #status').forEach(n => n.textContent = '')
  label.textContent = text
  noticeTimer = window.setTimeout(() => label.textContent = '', 2600)
}

function appearance() {
  const theme = byId('theme')
  stage.classList.toggle('night',dark)
  ocean.setLight(dark)
  theme.setAttribute('aria-pressed',String(dark))
  theme.querySelector('path')!.setAttribute('d',dark
    ? 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
    : 'M20.7 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11ZM17 3v5m-2.5-2.5h5')
}

async function setDark(value: boolean) {
  if (value) {
    const image = byId('night') as HTMLImageElement
    if (!image.getAttribute('src')) image.src = '/night.webp'
    try {
      await image.decode()
    } catch {
      image.removeAttribute('src')
      notify(tr('Could not load the night sky. Try again.','No se pudo cargar el cielo nocturno. Intenta de nuevo.'))
      return
    }
  }
  dark = value
  appearance()
}

function route(hash: string, push = false) {
  const url = new URL(location.href)
  url.search = dark ? '?night' : ''
  url.hash = hash
  if (push) history.pushState(null,'',url)
  else history.replaceState(null,'',url)
  language.href = (es ? '/' : '/es/') + url.search + url.hash
}

function display(next: Message | null, arrive: boolean) {
  flock.point(-1000,0)
  message = next
  stage.classList.toggle('custom',!!message)
  byId('share').hidden = !message
  byId('role').hidden = !!message
  byId('create').querySelector('span')!.textContent = message ? tr('Edit','Editar') : tr('Write in the sky','Escribe en el cielo')
  byId('artwork').textContent = message
    ? ('text' in message ? message.text : tr('A drawing made of birds','Un dibujo hecho de aves'))
    : ''
  resize()
  if (arrive) {
    flock.fly(true)
    flyBy()
  }
}

byId('theme').onclick = async () => {
  await setDark(!dark)
  route(location.hash)
}

const compose = studio(byId('studio') as HTMLDialogElement, next => {
  const hash = encodeMessage(next)
  route(hash, true)
  display(decodeMessage(hash),true)
  if (byId('create').matches(':focus-visible')) byId('share').focus({ preventScroll:true })
})
byId('create').onclick = () => compose(message)

for (const dialog of document.querySelectorAll('dialog')) {
  const button = dialog.querySelector<HTMLButtonElement>('.close')!
  button.onclick = () => dialog.close()
  const notice = document.createElement('div')
  notice.className = 'notice'
  notice.setAttribute('role','status')
  dialog.append(notice)
  dialog.addEventListener('close', () => {
    notice.textContent = ''
    flock.point(-1000,0)
  })
}
byId('contact').onclick = event => {
  event.preventDefault()
  profile.showModal()
}
byId('email').onclick = async () => {
  try {
    await navigator.clipboard.writeText('contact@guillermoramos.dev')
    notify(tr('Email copied','Correo copiado'))
  } catch {
    const range = document.createRange()
    range.selectNodeContents(profile.querySelector('.mail a')!)
    const selection = getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    notify(tr('Select and copy the address','Selecciona y copia el correo'))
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
    const background = byId(dark ? 'night' : 'sky') as HTMLImageElement
    await film(message ?? { text: signature }, background, innerWidth < innerHeight,
      controller.signal, percent => { video.textContent = percent + '%' })
  } catch {
    if (!controller.signal.aborted) notify(tr('Video unavailable here. Try saving an image.','Video no disponible. Prueba guardar una imagen.'))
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
    notify(tr('Link copied','Enlace copiado'))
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
    notify(tr('Image unavailable. Try copying the link.','Imagen no disponible. Puedes copiar el enlace.'))
  }
}
byId('native').onclick = async () => {
  try {
    await navigator.share({ title: tr('A sky for you','Un cielo para ti'), url:location.href })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      notify(tr('Sharing failed. Copy the link instead.','No se pudo compartir. Copia el enlace.'))
    }
  }
}

async function openPage() {
  document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
  const shared = readDuet(location.hash)
  if (location.hash === '#duet' || shared) {
    stage.inert = true
    flock.pause(true)
    ocean.move(false)
    void setSound(false)
    void duet.show(shared,sound,!motion)
    return
  }
  const returning = stage.inert
  const carry = returning ? duet.hide() : undefined
  if (returning) {
    stage.inert = false
    flock.pause(false)
    ocean.move(motion)
    if (sound) void setSound(true).catch(() => {})
  }
  const next = decodeMessage(location.hash)
  await setDark(new URLSearchParams(location.search).has('night'))
  if (location.hash && !next) notify(tr('Invalid flight link','Enlace de vuelo inválido'))
  route(next ? location.hash : '')
  display(next,!!next && !carry)
  if (returning) {
    byId('join').focus({preventScroll:true})
    if (carry && motion) {
      flock.carry(unpack(carry))
      release()
    }
  }
}

window.addEventListener('popstate', openPage)
await fontLoaded
await new Promise(requestAnimationFrame)
speed()
await openPage()
document.body.classList.add('ready')
new ResizeObserver(() => {
  if (viewWidth !== stage.clientWidth || viewHeight !== stage.clientHeight) resize()
}).observe(stage)
