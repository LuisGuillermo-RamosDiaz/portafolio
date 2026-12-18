import { cleanText, type Message, type Sketch, type Point } from './keepsake'

export function studio(dialog: HTMLDialogElement, send: (message: Message) => void) {
  const get = (id: string) => dialog.querySelector<HTMLButtonElement>('#' + id)!
  const paper = dialog.querySelector('canvas')!
  const input = dialog.querySelector('input')!
  const ctx = paper.getContext('2d')!
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  let sketch: Sketch = []
  let drawing = false
  let pen: number | null = null

  function redraw() {
    ctx.clearRect(0,0,paper.width,paper.height)
    ctx.strokeStyle = getComputedStyle(paper).color
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.lineWidth = 12
    for (const stroke of sketch) {
      ctx.beginPath()
      const startX = stroke[0][0] * paper.width
      const startY = stroke[0][1] * paper.height
      if (stroke.length === 1) {
        ctx.fillStyle = ctx.strokeStyle
        ctx.arc(startX,startY,6,0,Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.moveTo(startX,startY)
      for (const [x,y] of stroke) ctx.lineTo(x * paper.width, y * paper.height)
      ctx.stroke()
    }
    get('undo').disabled = !sketch.length
    get('prompt').hidden = !!sketch.length
    get('send').disabled = !sketch.length
    get('undo').textContent = sketch.length === 24
      ? (document.documentElement.lang === 'es' ? '24/24 · Deshacer' : '24/24 · Undo')
      : (document.documentElement.lang === 'es' ? 'Deshacer' : 'Undo')
  }

  function textChanged() {
    const text = cleanText(input.value)
    const length = Array.from(segmenter.segment(text)).length
    if (length >= 20 || input.value.length > 200) input.value = text
    get('counter').textContent = length + ' / 20'
    input.style.fontSize = length > 9 ? 'clamp(18px, ' + (119 / length) + 'vw, ' + (1250 / length) + 'px)' : ''
    get('send').disabled = !text
  }
  input.addEventListener('input', e => {
    if (!(e as InputEvent).isComposing) textChanged()
  })
  input.addEventListener('compositionend', textChanged)

  function mode(usePen: boolean) {
    drawing = usePen
    get('draw').setAttribute('aria-pressed', String(drawing))
    get('type').setAttribute('aria-pressed', String(!drawing))
    get('sketch').hidden = !drawing
    get('writer').hidden = drawing
    if (drawing) {
      redraw()
    } else {
      textChanged()
      input.focus()
    }
  }
  get('type').onclick = () => mode(false)
  get('draw').onclick = () => mode(true)
  get('undo').onclick = () => {
    sketch.pop()
    redraw()
  }

  function point(e: PointerEvent): Point {
    const box = paper.getBoundingClientRect()
    const limit = (n: number) => Math.min(1,Math.max(0,n))
    return [limit((e.clientX - box.left) / box.width),limit((e.clientY - box.top) / box.height)]
  }
  paper.onpointerdown = e => {
    if (pen !== null || sketch.length >= 24 || e.button !== 0) return
    pen = e.pointerId
    paper.setPointerCapture(pen)
    sketch.push([point(e)])
    redraw()
  }
  paper.onpointermove = e => {
    if (pen !== e.pointerId) return
    const stroke = sketch.at(-1)!
    const [x,y] = point(e)
    const [px,py] = stroke.at(-1)!
    if (Math.abs(px - x) + Math.abs(py - y) < .002 || stroke.length >= 3000) return
    stroke.push([x,y])
    redraw()
  }
  paper.onlostpointercapture = () => { pen = null }
  dialog.querySelector('form')!.onsubmit = event => {
    event.preventDefault()
    if (get('send').disabled) return
    const text = cleanText(input.value)
    if (drawing ? sketch.length : text) {
      dialog.close()
      send(drawing ? { sketch } : { text })
    }
  }
  return (message: Message | null) => {
    pen = null
    input.value = message && 'text' in message ? message.text : ''
    sketch = message && 'sketch' in message ? structuredClone(message.sketch) : []
    dialog.showModal()
    mode(!!sketch.length)
    if (!drawing) input.select()
  }
}
