// Match the plate's crop in the viewport and in exported prints.
export function crop(image: HTMLImageElement, w: number, h: number) {
  const width = w / h <= 1.2 ? Math.max(w, h * image.naturalWidth / image.naturalHeight) : w
  const align = image.id === 'sky' ? .52 : .5
  return { x: (w - width) * align, width }
}

export function sea(canvas: HTMLCanvasElement, day: HTMLImageElement, night: HTMLImageElement) {
  const ctx = canvas.getContext('2d')!
  const plate = document.createElement('canvas')
  const source = plate.getContext('2d')!
  let timer = 0
  let frame = 0
  let previous = 0
  let moving = true
  let image = day

  function draw(now: number) {
    frame = 0
    if (!moving || document.hidden) return
    if (now - previous > 41) {
      previous = now
      const { width, height } = canvas
      const time = now * .001
      ctx.clearRect(0, 0, width, height)
      const start = image === day ? 0 : height * .19
      for (let y = Math.ceil(start); y < height; y++) {
        const depth = (y - start) / height
        const phase = y * .23 - time * 2
        const swell = Math.sin(phase) + Math.sin(y * .79 + time) * .45
        const drift = Math.sin(.65 * y - time * 2) + Math.sin(y * .23 + time * .8)
        const offset = depth * (drift * 9 + Math.sin(.31 * y + time) * 4)
        const row = y + depth * swell * 2.6
        ctx.drawImage(plate, 20 + offset, row, width, 1, 0, y, width, 1)
      }
    }
    frame = requestAnimationFrame(draw)
  }

  function refresh(delay = 0) {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    canvas.style.opacity = '0'
    timer = window.setTimeout(() => {
      if (!moving || !image.naturalWidth || document.hidden) return
      const w = canvas.width = Math.min(1920, Math.round(canvas.clientWidth * devicePixelRatio))
      const h = canvas.height = Math.round(canvas.clientHeight * w / canvas.clientWidth)
      const fullHeight = h / .15
      plate.width = w + 40
      plate.height = h + 5
      const view = crop(image, w, fullHeight)
      source.drawImage(image, view.x + 20, h - fullHeight, view.width, fullHeight)
      canvas.style.opacity = '1'
      draw(performance.now())
    }, delay)
  }
  document.addEventListener('visibilitychange', () => refresh())
  day.addEventListener('load', () => refresh())
  return {
    refresh,
    setLight(dark: boolean) {
      image = dark ? night : day
      refresh(1180)
    },
    move(enabled: boolean) {
      moving = enabled
      refresh()
    },
    async photograph(flock: HTMLCanvasElement) {
      const photo = document.createElement('canvas')
      const w = photo.width = flock.width
      const h = photo.height = flock.height
      const context = photo.getContext('2d')!
      const view = crop(image, w, h)
      context.drawImage(image, view.x, 0, view.width, h)
      if (image === night) context.filter = 'invert(1)'
      context.drawImage(flock, 0, 0)
      context.filter = 'none'
      context.textAlign = 'center'
      context.fillStyle = '#fff'
      context.shadowColor = '#000'
      context.shadowBlur = 5
      context.font = `560 ${Math.max(13, Math.min(w * .026,h * .023))}px Figtree`
      context.fillText('guillermoramos.dev', w / 2, h * .958)
      const file = await new Promise<Blob | null>(resolve => photo.toBlob(resolve,'image/jpeg', .96))
      if (!file) throw Error('Export failed')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = 'flight.jpg'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }
  }
}
