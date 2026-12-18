import qr from 'qrcode-generator'
import { unpack, traceURL, type Flight } from './gestures'
import { steps, wake } from './wake'

export async function printFlight(flight: Flight, spanish: boolean) {
  const sheet = document.createElement('canvas')
  sheet.width = 2160
  sheet.height = 2700
  const ctx = sheet.getContext('2d', { alpha:false })!
  const ink = document.createElement('canvas')
  ink.width = ink.height = 2160
  const art = wake(ink)
  const a = unpack(flight.partner), b = unpack(flight.path)
  for (let i = 0; i < steps; i += 6) {
    art.draw(a,b,i+6)
    await new Promise(requestAnimationFrame)
  }
  ctx.fillStyle = '#030610'
  ctx.fillRect(0,0,2160,2700)
  ctx.drawImage(ink,0,118)
  ink.width = ink.height = 1
  const wash = ctx.createLinearGradient(0,118,0,2278)
  wash.addColorStop(0, '#030610')
  wash.addColorStop(.1,'#03061000')
  wash.addColorStop(.89,'#03061000')
  wash.addColorStop(1,'#030610')
  ctx.fillStyle = wash
  ctx.fillRect(0,118,2160,2160)
  ctx.fillStyle = '#fff9f4'
  ctx.font = '670 186px Manrope'
  ctx.fillText(spanish ? 'Dúo' : 'Duet',95,235)
  ctx.font = '590 50px Figtree'
  ctx.textAlign = 'right'
  ctx.fillText('Guillermo Ramos',2052,166)
  ctx.font = '420 37px Figtree'
  ctx.fillStyle = '#b6bed0'
  ctx.fillText('guillermoramos.dev',2052,226)
  ctx.fillStyle = '#fff9f4'
  ctx.fillRect(108,2224,1944,2)

  // The time axis is horizontal. These lines plot the two voices' pitches.
  ctx.lineWidth = 6
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const [j, points] of [a,b].entries()) {
    ctx.strokeStyle = j ? '#ffb56c' : '#87caff'
    ctx.beginPath()
    points.forEach(({y}, i) => ctx.lineTo(110 + i * 36, 2300 + j * 118 + 155 * y))
    ctx.stroke()
  }
  const code = qr(0,'M')
  code.addData(traceURL(flight),'Byte')
  code.make()
  const n = code.getModuleCount()
  const scale = Math.floor(365 / (n+8))
  const size = scale*(n+8)
  const x = 2052 - size, y = 2416 - Math.floor(size/2)
  ctx.fillStyle = '#fff9f4'
  ctx.fillRect(x,y,size,size)
  ctx.textAlign = 'right'
  ctx.font = '490 39px Figtree'
  ctx.fillText(spanish ? 'Escanea para' : 'Scan to', x-42,2401)
  ctx.fillText(spanish ? 'escuchar' : 'play', x-42,2451)
  ctx.fillStyle = '#030610'
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
    if (code.isDark(i,j)) ctx.fillRect(x+(j+4)*scale,y+(i+4)*scale,scale,scale)
  }
  const blob = await new Promise<Blob | null>(resolve => sheet.toBlob(resolve,'image/jpeg',.97))
  if (!blob) throw Error('Could not encode print')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'Guillermo-Ramos-Duet.jpg'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),30000)
}
