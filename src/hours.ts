// Wall time belongs to the bay, independent of the viewer's zone.
const local = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Mazatlan',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})
export function bayTime(date = new Date()) {
  const parts = Object.fromEntries(local.formatToParts(date).map((p) => [p.type, Number(p.value)]))
  const index = (Date.UTC(parts.year, parts.month - 1, parts.day) - Date.UTC(parts.year, 0, 0)) / 86400000
  return { minutes: parts.hour * 60 + parts.minute, index }
}
export function stamp(t: number) {
  return [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function parseTime(value: string | null) {
  if (!value || !/^([01]\d|2[0-3])[0-5]\d$/.test(value)) return null
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(2))
}

function smooth(x: number) {
  const n = Math.min(1, Math.max(0, x))
  return n * n * (3 - 2 * n)
}

// Approximate solar noon and the length of the local day. The on-screen
// arc stays near the horizon so the name and the movable sun never collide.
export function sunTimes(index: number) {
  const deg = Math.PI / 180
  const b = (2 * Math.PI * (index - 81)) / 365
  const eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const declination = 23.44 * deg * Math.sin(b)
  const lat = 23.22 * deg
  const span =
    (4 *
      Math.acos(
        (Math.sin(-0.833 * deg) - Math.sin(lat) * Math.sin(declination)) /
          (Math.cos(lat) * Math.cos(declination))
      )) /
    deg
  const noon = 720 + 4 * (106.42 - 105) - eq
  return { rise: Math.round(noon - span), set: Math.round(noon + span), noon: Math.round(noon) }
}
export function lightAt(minutes: number, index: number) {
  const { rise, set } = sunTimes(index)
  const t = (minutes - rise) / (set - rise)
  const altitude = Math.min(minutes - rise, set - minutes)
  const dark = 1 - smooth((altitude + 55) / 54)
  const day = smooth((altitude - 10) / 142)
  const dawn = 1 - smooth((t - 0.08) / 0.32)
  const phase = altitude < 0 ? 1 - ((minutes - set + 1440) % 1440) / (1440 - set + rise) : t
  const arc = Math.sin(Math.PI * phase)
  return { day, dawn, dark, x: 0.5 + (0.071 - 0.034 * dark) * (2 * phase - 1), y: 0.823 - 0.043 * arc }
}
export type Hour = ReturnType<typeof lightAt>
