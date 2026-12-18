import { clamp, duration, interval, samples, opening, pack, unpack, traceURL, validPath, type Flight, type Point } from './gestures'
import { createDuetAudio } from './duet-audio'
import { steps, wake } from './wake'

const el = (id:string) => document.getElementById(id)!
const button = (id:string) => el(id) as HTMLButtonElement
const es = document.documentElement.lang === 'es'
const t = (en:string, spanish:string) => es ? spanish : en
const study = 'wPyRzVyZvdrilmfqZuUxPyM0L0LzOxRuXqdmjioetZxVzSzPxNuMpLjMdOXRSUOY'
const no = (id:number) => '№ ' + String(id).padStart(3,'0')
const title = t('Duet','Dúo')
const start = t('Opening flight','Vuelo inicial')
const verbs = [t('Sound off','Sin sonido'), t('Sound on','Con sonido')]
const swift = new Path2D('M0 7Q20 6 31 17Q40 5 60 0Q43 11 35 26L36 31L30 28L18 42L21 30L10 36L24 21Q18 13 0 7Z')
type Mode = 'ready' | 'recording' | 'playing' | 'final'
type Partner = { path:string, id:number }

export function createDuet(leave: (path?:string) => void) {
  const panel = el('duet')
  const ink = el('ink') as HTMLCanvasElement
  const field = el('field')
  const guide = el('guide') as HTMLCanvasElement
  const ctx = guide.getContext('2d')!
  const name = el('movement')
  const caption = el('lineage')
  const explanation = el('instructions')
  const action = button('perform')
  const archive = el('archive') as HTMLDialogElement
  const address = el('replayAddress') as HTMLInputElement
  const audio = createDuetAudio()
  const beats = Array.from({length:samples}, () => el('beats').appendChild(document.createElement('i')))
  const keys = new Set<string>()
  const size = 1024
  ink.width = ink.height = guide.width = guide.height = size
  let mode:Mode = 'ready'
  let generation = 0, animation = 0, timer = 0, notice = 0
  let records:Flight[] = []
  let online = false, enabled = false, still = false
  let selected:Partner = { path:opening, id:0 }
  let result:Flight | null = null
  let nonce = ''
  let pen: Point | undefined
  let a:Point[], b:Point[]
  let current:ReturnType<typeof wake>
  let startTime = 0, lastTime = 0
  let tick = 0
  let active = false
  let pausedAt = 0
  let made = false
  let guided = false
  const glide = unpack(study)
  let following = false
  let lastPath: string | undefined

  function feedback(text:string) {
    clearTimeout(notice)
    el('feedback').textContent = text
    notice = window.setTimeout(() => el('feedback').textContent = '',3500)
  }

  function sound(on:boolean) {
    enabled = on
    el('listen').setAttribute('aria-pressed',String(on))
    el('listen').querySelector('span')!.textContent = verbs[Number(on)]
    if (!enabled) audio.stop()
    else if (active) void audio.play().catch(() => {
      sound(false)
      feedback(t('Sound unavailable','Audio no disponible'))
    })
  }

  function reset() {
    cancelAnimationFrame(animation)
    clearTimeout(timer)
    audio.stop()
    keys.clear()
    active = false
    pausedAt = 0
    pen = undefined
    ctx.clearRect(0,0,size,size)
    feedback('')
    address.hidden = true
  }

  function layout(state:Mode) {
    mode = state
    panel.dataset.state = state
    active = state === 'recording' || state === 'playing'
    el('performance').hidden = active
    el('playback').hidden = !active
    el('keeps').hidden = state !== 'final'
    el('again').hidden = state !== 'final'
    el('browse').hidden = !records.length || active
    el('redo').hidden = state !== 'final' || !made
    el('hint').hidden = state === 'final' || state === 'playing'
    el('answer').hidden = true
    el('permission').hidden = true
    action.disabled = false
    field.tabIndex = active ? -1 : 0
    if (active) name.focus({preventScroll:true})
    field.setAttribute('aria-label',state === 'final' ? t('Replay duet','Repetir dúo') :
      t('Drag to fly. Use Enter and steer with arrow keys.','Arrastra para volar. Usa Intro y las flechas para dirigirte.'))
    name.textContent = title
  }

  // Draw in short slices so controls work while the print develops.
  function expose(blue:string, gold:string) {
    const image = wake(ink)
    ink.style.opacity = still ? '0' : '1'
    const left = unpack(blue), right = unpack(gold)
    function develop() {
      const until = performance.now()+12
      do image.draw(left,right,image.frame+1)
      while (image.frame < steps && performance.now() < until)
      if (image.frame < steps) animation = requestAnimationFrame(develop)
      else ink.style.opacity = '1'
    }
    develop()
  }

  function prepare(partner: Partner, branch = false) {
    reset()
    result = null
    made = false
    nonce = ''
    selected = partner
    layout('ready')
    caption.textContent = partner.id > 0 ? t('With flight ','Con el vuelo ') + no(partner.id)
      : partner.id < 0 ? t('From a shared link','Desde un enlace') : start
    const blue = branch ? t('Their gold flight is now blue.', 'La ruta dorada ahora es azul.')
      : partner.id > 0 ? t('The last visitor left you the blue flight.', 'Quien voló antes te dejó la ruta azul.')
      : t('This is the opening flight. Leave yours for the next visitor.', 'Este vuelo inicia el relevo. Deja el tuyo a quien llegue después.')
    explanation.innerHTML = blue + t(' Drag to steer <strong>gold</strong> for eight seconds.',
      ' Arrastra para guiar el <strong>dorado</strong> ocho segundos.')
    action.textContent = t('Take flight','Empezar')
    if (branch) history.replaceState(null,'','#duet')
    expose(partner.path,study)
  }

  function finish(flight:Flight, render=false) {
    cancelAnimationFrame(animation)
    ctx.clearRect(0,0,size,size)
    result = flight
    lastPath = flight.path
    layout('final')
    const pass = made && guided && !flight.id && selected.id >= 0 && online
    caption.textContent = flight.id ? t('Flight ','Vuelo ') + no(flight.id)
      : made ? t('Your performance','Tu interpretación') : t('Shared performance','Interpretación compartida')
    if (made && !guided) {
      caption.textContent = t('Opening study','Demostración')
      explanation.textContent = t('You let gold glide. Drag across the flight to play your own part.','El dorado planeó solo. Arrastra sobre el vuelo para tocar tu parte.')
      action.textContent = t('Take flight','Empezar')
      el('redo').hidden = true
    } else if (pass) {
      explanation.textContent = t('Your part can become someone else’s opening.', 'Tu parte puede abrir el vuelo de alguien más.')
      action.textContent = t('Pass it on','Pasar el vuelo')
      el('permission').hidden = false
    } else {
      action.textContent = t('Fly with this','Unirme al vuelo')
      explanation.textContent = made && flight.id
        ? t('Your path is in the relay. Keep the link to look for a reply.','Tu ruta está en el relevo. Guarda el enlace para ver si alguien responde.')
        : made ? t('Send the link so someone can fly with your path.','Envía el enlace para que alguien vuele con tu ruta.')
        : t('Take the gold flight as your partner, or replay both parts with sound.', 'Vuela con la ruta dorada o escucha las dos partes al repetir.')
    }
    const answer = records.find(r => r.partner === flight.path && r.id !== flight.id && (!flight.id || r.partnerId === flight.id))
    if (answer) {
      el('answer').hidden = false
      el('answer').textContent = t('See the reply ','Ver respuesta ') + no(answer.id) + ' ↗'
      el('answer').onclick = () => inspect(answer)
    }
    if (render) expose(flight.partner,flight.path)
    history.replaceState(null,'',traceURL(flight))
  }

  function inspect(flight: Flight) {
    reset()
    made = false
    selected = { path:flight.partner, id:flight.partnerId }
    finish(flight,true)
    name.focus({preventScroll:true})
  }

  function bird(x:number,y:number,angle:number,blue:boolean,beat:number) {
    ctx.save()
    ctx.translate(x*size,y*size)
    const light = blue ? '#65c6ff' : '#ff9f48'
    const glow = ctx.createRadialGradient(0,0,0,0,0,74)
    glow.addColorStop(0,light+'ed')
    glow.addColorStop(.29,light+'62')
    glow.addColorStop(1,light+'00')
    ctx.fillStyle = glow
    ctx.fillRect(-74,-74,148,148)
    ctx.rotate(angle + .96)
    ctx.scale(.86+.22*Math.sin(beat*.012),.89)
    ctx.translate(-30,-21)
    ctx.fillStyle = blue ? '#daf8ff' : '#fff0ca'
    ctx.lineWidth = 3
    ctx.strokeStyle = '#10142abf'
    ctx.stroke(swift)
    ctx.fill(swift)
    ctx.restore()
  }

  function animate(now:number) {
    if (!active || pausedAt) return
    const elapsed = Math.max(0,now-startTime)
    const dt = Math.min(.065, (now-lastTime)/1000)
    lastTime = now
    if (pen && keys.size) {
      pen.x = clamp(pen.x + dt * .61 * (Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'))))
      pen.y = clamp(pen.y + dt * .61 * (Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'))))
    }
    while (tick < samples && tick*interval <= elapsed) {
      if (mode === 'recording') {
        // A gliding bird keeps circling until the visitor steers it.
        if (pen) guided = true
        const p = pen ?? glide[tick]
        b.push({x:Math.round(63*p.x)/63,y:Math.round(63*p.y)/63})
      }
      beats[tick].className = 'hit'
      audio.step(tick,a[tick],b[tick])
      tick++
    }
    const until = Math.min(steps, 1 + Math.floor(elapsed*steps/duration))
    current.draw(a,b,until)
    ctx.clearRect(0,0,size,size)
    for (const [side,wing] of current.wings.entries()) {
      const {x,y} = wing.last!
      bird(x,y,wing.angle,side===0,elapsed)
    }
    if (pen && mode === 'recording') {
      ctx.beginPath()
      ctx.arc((.112+.776*pen.x)*size,(.112+.776*pen.y)*size,16,0,Math.PI*2)
      ctx.strokeStyle = '#ffcc8e'
      ctx.lineWidth = 2.7
      ctx.stroke()
    }
    name.textContent = String(Math.max(1, Math.ceil((duration-elapsed)/1000))).padStart(2,'0')
    if (elapsed < duration) animation = requestAnimationFrame(animate)
    else {
      if (mode === 'recording') {
        made = true
        nonce = crypto.randomUUID()
        result = { id:0, partner:selected.path, path:pack(b), partnerId:selected.id, time:0 }
      }
      finish(result!)
      timer = window.setTimeout(() => audio.stop(),1600)
      name.focus({preventScroll:true})
    }
  }

  function begin(replay:boolean, point?:Point) {
    if (active || (replay && !result)) return
    reset()
    layout(replay ? 'playing' : 'recording')
    a = unpack(replay ? result!.partner : selected.path)
    b = replay ? unpack(result!.path) : []
    pen = point
    if (!replay) guided = false
    beats.forEach(beat => beat.className = '')
    caption.textContent = replay ? t('Replay','Repetición') : t('Your turn','Tu turno')
    explanation.innerHTML = replay ? t('Two movements, eight seconds.', 'Dos movimientos, ocho segundos.')
      : t('Steer <strong>gold</strong>. Meet blue to play a chord.', 'Guía el <strong>dorado</strong>. Cruza la ruta azul para tocar un acorde.')
    ink.style.opacity = '1'
    current = wake(ink)
    tick = 0
    sound(enabled)
    name.textContent = '08'
    startTime = lastTime = performance.now()
    animation = requestAnimationFrame(animate)
  }

  async function publish(flight:Flight) {
    const token = generation
    action.disabled = true
    try {
      const response = await fetch('/api/relay', {
        method:'POST', headers:{'Content-Type':'application/json'}, referrerPolicy:'same-origin',
        signal:AbortSignal.timeout(9000), body:JSON.stringify({nonce,path:flight.path,partnerId:flight.partnerId})
      })
      if (generation !== token || flight !== result) return
      if (response.status === 409) {
        selected.id = -1
        finish(flight)
        return feedback(t('This flight left the relay. You can still send the link.','Este vuelo salió del relevo. Aún puedes enviar el enlace.'))
      }
      if (!response.ok) throw Error()
      const entry:Flight = await response.json()
      if (generation !== token || flight !== result) return
      records = [entry,...records.filter(x => x.id !== entry.id)].slice(0,8)
      Object.assign(flight,entry)
      if (!active) finish(flight)
      feedback(t('Flight published','Vuelo publicado'))
    } catch {
      if (generation === token && flight === result) feedback(t('Couldn’t confirm. Retry or copy your link.','No se pudo confirmar. Reintenta o copia el enlace.'))
    } finally {
      if (generation === token) action.disabled = false
    }
  }

  function steer(e:PointerEvent) {
    const box = field.getBoundingClientRect()
    return { x:clamp(((e.clientX-box.left)/box.width-.112)/.776), y:clamp(((e.clientY-box.top)/box.height-.112)/.776) }
  }
  field.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    field.setPointerCapture(e.pointerId)
    if (mode === 'ready') begin(false,steer(e))
    else if (mode === 'final') begin(true)
    else if (mode === 'recording') pen = steer(e)
  }
  panel.addEventListener('pointermove',e => {
    if (e.isPrimary && mode === 'recording' && !((e.target as HTMLElement).closest('button'))) pen = steer(e)
  })
  panel.addEventListener('keydown',e => {
    if (archive.open) return
    if (e.key === 'Escape') {
      if (active) el('abort').click()
      else el('home').click()
      return
    }
    if (e.target === field && !active && ['Enter',' '].includes(e.key)) {
      e.preventDefault()
      if (!e.repeat) begin(mode === 'final')
    } else if (e.key.startsWith('Arrow') && (mode === 'recording' || mode === 'ready')) {
      e.preventDefault()
      if (!active) begin(false)
      pen ??= {x:.48,y:.5}
      keys.add(e.key)
    }
  })
  document.addEventListener('keyup', e => keys.delete(e.key))
  document.addEventListener('visibilitychange', () => {
    if (!active) return
    if (document.hidden) {
      pausedAt = performance.now()
      cancelAnimationFrame(animation)
      audio.stop()
      keys.clear()
    } else if (pausedAt) {
      startTime += performance.now() - pausedAt
      pausedAt = 0
      sound(enabled)
      animation = requestAnimationFrame(animate)
    }
  })

  el('listen').onclick = () => {
    sound(!enabled)
    if (enabled && mode === 'final' && !action.disabled) begin(true)
  }
  el('home').onclick = () => leave(lastPath)
  el('again').onclick = () => begin(true)
  el('redo').onclick = () => {
    history.replaceState(null,'','#duet')
    prepare(selected,following)
  }
  el('abort').onclick = () => {
    reset()
    if (result) finish(result,true)
    else prepare(selected,following)
    name.focus({preventScroll:true})
  }
  action.onclick = () => {
    if (mode === 'ready' || (made && !guided)) begin(false)
    else if (result && !el('permission').hidden) void publish(result)
    else if (result) {
      const partner = records.find(x => x.path === result!.path)
      following = true
      prepare({path:result.path,id:result.id || partner?.id || -1},true)
    }
  }
  el('poster').onclick = async () => {
    const flight = result!
    const save = button('poster')
    save.disabled = true
    feedback(t('Printing…','Preparando imagen…'))
    try {
      await (await import('./print')).printFlight(flight,es)
      feedback('')
    } catch {
      feedback(t('Couldn’t print. Copy the link instead.','No se pudo imprimir. Copia el enlace.'))
    } finally { save.disabled = false }
  }
  el('replayLink').onclick = async () => {
    const link = traceURL(result!)
    try {
      await navigator.clipboard.writeText(link)
      feedback(t('Link copied. Anyone with it can play both parts.','Enlace copiado. Quien lo tenga podrá reproducir ambas partes.'))
    } catch {
      address.hidden = false
      address.value = link
      address.select()
    }
  }

  el('browse').onclick = () => {
    const shelf = el('shelf')
    shelf.replaceChildren()
    const prints = records.map(flight => {
      const choice = document.createElement('button')
      const tile = document.createElement('canvas')
      tile.width = tile.height = 356
      choice.append(tile,no(flight.id))
      choice.onclick = () => {
        archive.close()
        inspect(flight)
      }
      shelf.append(choice)
      return { ink:wake(tile), a:unpack(flight.partner), b:unpack(flight.path) }
    })
    const first = shelf.firstChild
    archive.showModal()
    function develop() {
      if (!archive.open || first !== shelf.firstChild || !prints.length) return
      const until = performance.now() + 12
      do {
        const item = prints[0]
        item.ink.draw(item.a,item.b,item.ink.frame+1)
        if (item.ink.frame === steps) prints.shift()
      } while (prints.length && performance.now()<until)
      if (prints.length) requestAnimationFrame(develop)
    }
    requestAnimationFrame(develop)
  }

  return {
    async show(shared:Flight|null, loud:boolean, reduced:boolean) {
      const token = ++generation
      reset()
      still = reduced
      panel.hidden = false
      records = []
      online = false
      following = false
      lastPath = undefined
      sound(loud)
      if (shared) inspect(shared)
      else prepare({id:0,path:opening})
      name.focus({preventScroll:true})
      try {
        const response = await fetch('/api/relay',{cache:'no-store',signal:AbortSignal.timeout(4500)})
        if (!response.ok) return
        const data = await response.json()
        if (token !== generation || !Array.isArray(data.entries)) return
        records = data.entries.filter((x:Flight) => validPath(x.path) && validPath(x.partner)).slice(0,8)
        online = true
        if (active) return
        el('browse').hidden = !records.length
        if (shared && result === shared) {
          const matching = records.find(x => x.path === shared.path && x.partner === shared.partner)
          finish(matching ?? shared)
        } else if (mode === 'ready' && !following && records.length) prepare(records[0])
      } catch { /* Self-contained links and the opening composition work offline. */ }
    },
    hide() {
      generation++
      reset()
      archive.close()
      panel.hidden = true
      return lastPath
    }
  }
}
