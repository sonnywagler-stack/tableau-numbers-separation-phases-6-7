// Fichiers calendrier (.ics) : envoyer ses services prévus dans le Calendrier de l'iPhone ou du Mac
// (avec des alertes pour penser à pointer), et lire un planning exporté par Skello ou un autre agenda.
import { parseTime, addDays } from './logic.js'

const pad = (n) => String(n).padStart(2, '0')
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
// heure du planning (« 14h00 ») → date et heure locales
const at = (date, h) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, Math.floor(h), Math.round((h % 1) * 60)) }
const local = (dt) => `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`
const utc = (dt) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const fold = (line) => { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74) } out.push(s); return out.join('\r\n') }

// shifts : [{ date, arr: '14h00', dep: '22h00', label }]
export function buildIcs(shifts, { start = 5, end = true } = {}) {
  const now = utc(new Date())
  const ev = shifts.flatMap((s) => {
    const a = parseTime(s.arr), b0 = parseTime(s.dep); if (a == null || b0 == null) return []
    const b = b0 <= a ? b0 + 24 : b0
    const da = at(s.date, a), db = b >= 24 ? at(addDays(s.date, 1), b - 24) : at(s.date, b)
    const alarms = []
    if (start != null && start !== false) alarms.push(['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pense à pointer ton arrivée', `TRIGGER;VALUE=DATE-TIME:${utc(new Date(da - start * 60000))}`, 'END:VALARM'])
    if (end) alarms.push(['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pense à pointer ton départ', `TRIGGER;VALUE=DATE-TIME:${utc(db)}`, 'END:VALARM'])
    return ['BEGIN:VEVENT', `UID:aurora-${s.date}@aurora-suivi`, `DTSTAMP:${now}`, `DTSTART:${local(da)}`, `DTEND:${local(db)}`,
      `SUMMARY:${esc(s.label || 'Travail')}`, `DESCRIPTION:${esc(`Prévu ${s.arr} → ${s.dep}. Pense à pointer dans Aurora.`)}`, ...alarms.flat(), 'END:VEVENT']
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aurora//Suivi d’heures//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Aurora · planning', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}

// ---------- lecture d'un fichier .ics (planning Skello, Google Agenda, Calendrier…)
const tzCache = new Map()
// heure murale dans un fuseau → instant réel
function zoned(y, mo, d, h, mi, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  try {
    let f = tzCache.get(tz); if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); tzCache.set(tz, f) }
    const p = Object.fromEntries(f.formatToParts(new Date(guess)).map((x) => [x.type, x.value]))
    const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute)
    return new Date(guess - (shown - guess))
  } catch { return new Date(y, mo - 1, d, h, mi) }
}
function parseDt(name, value) {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!m) return null
  if (!m[4]) return { allDay: true }
  const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]]
  const tz = name.match(/TZID=([^;:]+)/)?.[1]
  return { dt: m[7] ? new Date(Date.UTC(y, mo - 1, d, h, mi)) : tz ? zoned(y, mo, d, h, mi, tz) : new Date(y, mo - 1, d, h, mi) }
}
const iso = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
const hhmm = (dt) => `${dt.getHours()}h${pad(dt.getMinutes())}`
const unesc = (s) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')

// → [{ date, arr, dep, titre }] : un service par jour (début le plus tôt, fin la plus tard)
export function parseIcs(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')
  const events = []; let cur = null
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {}
    else if (l === 'END:VEVENT') { if (cur) events.push(cur); cur = null }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue
      const name = l.slice(0, i), value = l.slice(i + 1).trim(), key = name.split(';')[0].toUpperCase()
      if (key === 'DTSTART' || key === 'DTEND') cur[key] = parseDt(name, value)
      else if (key === 'SUMMARY') cur.titre = unesc(value)
      else if (key === 'STATUS') cur.status = value.toUpperCase()
    }
  }
  const byDay = new Map(), skipped = []
  for (const e of events) {
    if (e.status === 'CANCELLED') continue
    const a = e.DTSTART?.dt, b = e.DTEND?.dt
    if (!a || !b || e.DTSTART.allDay || b <= a || b - a > 20 * 3600e3) { if (e.titre) skipped.push(e.titre); continue }
    if (/repos|cong[ée]|absence|indispo|maladie|r[ée]cup/i.test(e.titre || '')) { skipped.push(e.titre); continue }
    const date = iso(a), d = byDay.get(date)
    if (!d) byDay.set(date, { date, a, b, titre: e.titre || '', n: 1 })
    else { d.a = a < d.a ? a : d.a; d.b = b > d.b ? b : d.b; d.n++ }
  }
  return {
    shifts: [...byDay.values()].sort((x, y) => (x.date < y.date ? -1 : 1)).map((d) => ({ date: d.date, arr: hhmm(d.a), dep: hhmm(d.b), titre: d.titre, coupure: d.n > 1 })),
    skipped,
  }
}
