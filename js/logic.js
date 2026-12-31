// Moteur de calcul du suivi d'heures (convention HCR : hôtels, cafés, restaurants).
// Repas comptés tout seuls, pause retirée par repas, heures de nuit, paliers d'heures sup,
// semaines (comptées dans le mois de leur dimanche), mois, année, congés et plafond d'exonération.

export const DAY_TYPES = ['Travail', 'Travail sans pause', 'Formation', 'Repos', 'Récupération', 'Congé payé', 'Maladie', 'Férié chômé', 'Absence']
export const OFF_TYPES = ['Repos', 'Récupération', 'Congé payé', 'Maladie', 'Férié chômé', 'Absence']
export const PROOF_TYPES = ['Planning', 'Fiche de pointage', 'Capture Skello', 'SMS / message', 'Mail', 'Fiche de paie', 'Témoin', 'Autre']

export const DEFAULT_PARAMS = {
  taux: 12.31, base: 35, netHS: 0.89, netSal: 0.79,
  r1: 0.10, p1: 39, r2: 0.20, p2: 43, r3: 0.50,
  repas: 4.35, repasMode: 'horaires', midiArr: 11, midiDep: 18, soirArr: 18, soirDep: 22, maxRepas: 2,
  pause: 30, deduire: true, pause6h: true,
  nuitDebut: 22, nuitFin: 7,
  maxJour: 11.5, maxSem: 48, maxMoy: 46, repos: 11, maxJours: 6,
  cpMois: 2.5, plafondExo: 7500, contingent: 360,
  // compteur d'heures sup : à partir de cptDebut, les heures sup vont dans un compteur,
  // payées seulement quand il dépasse cptSeuil (cptMode 'depasse' = la part au-delà, 'tout' = tout le compteur)
  cptOn: true, cptDebut: '2026-11-01', cptSeuil: 20, cptMode: 'depasse', cptRecup: 0,
  // en plus : le compteur calculé comme sur la fiche de paie (« Repos R ») = heures faites dans le mois − heures payées (base × 52 / 12)
  ficheOn: true,
}

// ---------- dates (ISO aaaa-mm-jj, calculs en UTC pour éviter les décalages d'heure d'été)
const DAY = 86400000
export const toTime = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const toIso = (t) => new Date(t).toISOString().slice(0, 10)
export const addDays = (iso, n) => toIso(toTime(iso) + n * DAY)
export const weekday = (iso) => ((new Date(toTime(iso)).getUTCDay() + 6) % 7) + 1 // 1 = lundi
export const mondayOf = (iso) => addDays(iso, 1 - weekday(iso))
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
export const DAY_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const dayName = (iso) => DAY_NAMES[weekday(iso) - 1]
export const fmtDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
export const fmtDateLong = (iso) => `${dayName(iso)} ${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`
export const monthLabel = (key) => `${MONTHS[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}`
export const addMonths = (key, n) => { const y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + n; const d = new Date(Date.UTC(y, m, 1)); return d.toISOString().slice(0, 7) }

// ---------- formats
const nf2 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
export const fmtNum = (n) => nf2.format(n)
export const fmtEur = (n) => eur.format(n)
// format des durées : « 8 h 30 » par défaut, ou « 8,5 h » (réglage d'affichage)
let decimal = false
export const setDecimal = (v) => { decimal = !!v }
export const fmtHM = (h) => {
  if (decimal) return `${nf2.format(Math.round(h * 100) / 100)} h`
  const m = Math.round(h * 60), s = m < 0 ? '−' : ''
  const a = Math.abs(m)
  return `${s}${Math.floor(a / 60)} h ${String(a % 60).padStart(2, '0')}`
}
export const fmtClock = (h) => {
  const m = ((Math.round(h * 60) % 1440) + 1440) % 1440
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

// « 14h30 », « 14:30 », « 14h », « 1430 », « 9 » → heures décimales
export function parseTime(s) {
  if (s == null) return null
  const t = String(s).trim().toLowerCase().replace(/\s/g, '')
  if (!t) return null
  let m = t.match(/^(\d{1,2})(?:[h:.](\d{0,2}))?$/)
  if (!m) m = t.match(/^(\d{1,2})(\d{2})$/)
  if (!m) return null
  const h = +m[1], mn = m[2] ? +m[2].padEnd(2, '0') : 0
  if (h > 29 || mn > 59) return null
  return h + mn / 60
}
export const round2 = (n) => Math.round(n * 100) / 100
const roundMin = (n) => Math.round(n * 60) / 60

// ---------- une journée
function mealsFor(arr, depAdj, type, p, pauseMin) {
  const midi = arr <= p.midiArr && depAdj >= p.midiDep
  const soir = arr < p.soirArr && depAdj >= p.soirDep
  // repas pris pendant le service (sert aussi à la pause)
  const pris = Math.min(p.maxRepas, (midi ? 1 : 0) + (soir ? 1 : 0))
  // repas payés : selon les horaires, ou un par service travaillé (comme certaines fiches de paie)
  const repas = p.repasMode === 'service' && depAdj > arr ? 1 : pris
  let pause = !p.deduire || type === 'Travail sans pause' ? 0 : pris * p.pause
  // pause légale : 20 min dès 6 h de travail dans la journée, même sans repas (Code du travail L3121-16)
  if (!pause && p.pause6h && type !== 'Travail sans pause' && depAdj - arr >= 6) pause = 20
  // pause réellement prise et notée (feuille de pointage) : elle remplace le calcul
  const real = Number(pauseMin)
  if (pauseMin !== '' && pauseMin != null && Number.isFinite(real) && real >= 0) pause = real
  return { midi, soir, repas, pause }
}
const nightOf = (arr, depAdj, p) => round2(Math.max(0, Math.min(depAdj, 24 + p.nuitFin) - Math.max(arr, p.nuitDebut)) + Math.max(0, Math.min(depAdj, p.nuitFin) - arr))

// ---------- jours fériés en France (Pâques par l'algorithme grégorien)
const ferieCache = new Map()
export function feriesOf(y) {
  if (ferieCache.has(y)) return ferieCache.get(y)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1
  const paques = `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`
  const map = new Map([[`${y}-01-01`, "Jour de l'An"], [addDays(paques, 1), 'Lundi de Pâques'], [`${y}-05-01`, '1er mai'], [`${y}-05-08`, '8 mai'],
    [addDays(paques, 39), 'Ascension'], [addDays(paques, 50), 'Lundi de Pentecôte'], [`${y}-07-14`, '14 juillet'], [`${y}-08-15`, 'Assomption'],
    [`${y}-11-01`, 'Toussaint'], [`${y}-11-11`, '11 novembre'], [`${y}-12-25`, 'Noël']])
  ferieCache.set(y, map); return map
}
export const ferieName = (iso) => feriesOf(+iso.slice(0, 4)).get(iso) || ''
export const addYears = (iso, n) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`

export function computeDay(date, entry, prev, p) {
  const e = entry || {}
  const arr = parseTime(e.arr), dep = parseTime(e.dep)
  const off = !!e.type && OFF_TYPES.includes(e.type)
  const depAdj = arr != null && dep != null ? (dep < arr ? dep + 24 : dep) : null
  const worked = depAdj != null && arr != null && !off && depAdj > arr
  const pa = parseTime(e.planArr), pd = parseTime(e.planDep)
  let plan = null
  if (pa != null && pd != null && !off) {
    const pdA = pd < pa ? pd + 24 : pd
    const m = mealsFor(pa, pdA, e.type, p)
    plan = { arr: pa, depAdj: pdA, heures: roundMin(pdA - pa - m.pause / 60), repas: m.repas }
  }
  const tips = Number(e.pourb) > 0 ? Number(e.pourb) : 0
  const ferie = ferieName(date)
  const base = { date, entry: e, worked, off, arr, dep, depAdj, midi: false, soir: false, repas: 0, pause: 0, heures: 0, nuit: 0, minuit: false, repos: null, alerts: [], plan, tips, ferie, ferieBrut: 0 }
  if (!worked) return base
  const { midi, soir, repas, pause } = mealsFor(arr, depAdj, e.type, p, e.pauseMin)
  const heures = roundMin(depAdj - arr - pause / 60)
  const nuit = nightOf(arr, depAdj, p)
  const repos = prev && prev.worked && prev.depAdj != null && prev.date === addDays(date, -1) ? round2(24 + arr - prev.depAdj) : null
  const alerts = []
  if (heures > p.maxJour) alerts.push(`Plus de ${fmtNum(p.maxJour)} h dans la journée`)
  if (repos != null && repos < p.repos) alerts.push(`Repos de ${fmtHM(repos)} seulement depuis la veille (minimum ${p.repos} h)`)
  // 1er mai travaillé : payé double (Code du travail L3133-6), donc une fois le salaire de la journée en plus
  const ferieBrut = ferie === '1er mai' ? round2(heures * p.taux) : 0
  return { ...base, midi, soir, repas, pause, heures, nuit, minuit: depAdj >= 24, repos, alerts, ferieBrut }
}

// ---------- heures sup HCR
export function computeHS(heures, p) {
  const hs = Math.max(0, heures - p.base)
  const h1 = Math.max(0, Math.min(heures, p.p1) - p.base)
  const h2 = Math.max(0, Math.min(heures, p.p2) - Math.max(p.p1, p.base))
  const h3 = Math.max(0, heures - p.p2)
  const brut = p.taux * (h1 * (1 + p.r1) + h2 * (1 + p.r2) + h3 * (1 + p.r3))
  const palier = h3 > 0 ? 3 : h2 > 0 ? 2 : h1 > 0 ? 1 : 0
  const pct = (r) => `+${Math.round(r * 100)} %`
  const next = heures <= 0 ? ''
    : heures < p.base ? `${fmtHM(p.base - heures)} avant les heures sup`
    : heures < p.p1 ? `${fmtHM(p.p1 - heures)} avant de passer à ${pct(p.r2)}`
    : heures < p.p2 ? `${fmtHM(p.p2 - heures)} avant de passer à ${pct(p.r3)}`
    : 'Palier maximum atteint'
  return { hs, h1, h2, h3, brut, net: brut * p.netHS, palier, next }
}
export const palierLabel = (palier, p) => palier === 0 ? "Pas d'heures sup" : `+${Math.round([0, p.r1, p.r2, p.r3][palier] * 100)} %`

const FIRST_MONDAY = '2026-09-14'

// ---------- tout le suivi : jours, semaines, mois, totaux
export function computeAll(days, weeks, months, p, today = todayIso()) {
  const keys = [...Object.keys(days), ...Object.keys(weeks), today].sort()
  const start = [FIRST_MONDAY, mondayOf(keys[0])].sort()[0]
  const end = addDays(mondayOf(keys[keys.length - 1]), 6)
  const dayMap = new Map()
  let prev
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const c = computeDay(d, days[d], prev, p)
    dayMap.set(d, c); prev = c
  }
  const firstWork = [...dayMap.values()].find((d) => d.worked)?.date || ''
  const embauche = /^\d{4}-\d{2}-\d{2}$/.test(String(p.embauche || '')) ? p.embauche : firstWork
  for (const d of dayMap.values()) if (d.ferie && d.worked) {
    d.ferieInfo = d.ferie === '1er mai' ? `1er mai travaillé : payé double, soit ${fmtEur(d.ferieBrut)} brut en plus`
      : embauche && d.date >= addYears(embauche, 1) ? `${d.ferie} travaillé : avec 1 an d'ancienneté, la HCR prévoit un jour de repos en plus ou une indemnité (${fmtHM(d.heures)} payées en plus)`
      : `${d.ferie} travaillé : rien de plus en HCR avant 1 an d'ancienneté (sauf accord plus favorable de l'entreprise)`
    d.ferieRecup = d.ferie !== '1er mai' && !!embauche && d.date >= addYears(embauche, 1)
  }
  const weekList = []
  const hist = []
  for (let lundi = start; lundi <= end; lundi = addDays(lundi, 7)) {
    const ds = Array.from({ length: 7 }, (_, i) => dayMap.get(addDays(lundi, i)))
    const entry = weeks[lundi] || {}
    const heuresAuto = roundMin(ds.reduce((s, d) => s + d.heures, 0))
    const override = entry.heures != null && entry.heures !== ''
    const heures = override ? Number(entry.heures) : heuresAuto
    const repasAuto = ds.reduce((s, d) => s + d.repas, 0)
    const repasHist = Number(entry.repasHist) || 0
    const repas = repasAuto + repasHist
    const hs = computeHS(heures, p)
    const repasBrut = repas * p.repas
    const nuit = entry.nuit != null && entry.nuit !== '' ? Number(entry.nuit) : round2(ds.reduce((s, d) => s + d.nuit, 0))
    const minuit = entry.minuit != null && entry.minuit !== '' ? Number(entry.minuit) : ds.filter((d) => d.minuit).length
    const jours = ds.filter((d) => d.worked).length
    const tips = ds.reduce((s, d) => s + d.tips, 0)
    const ferieBrut = round2(ds.reduce((s, d) => s + d.ferieBrut, 0))
    const feries = ds.filter((d) => d.ferie && d.worked)
    hist.push(heures)
    const last = hist.slice(-12).filter((h) => h > 0)
    const moy12 = last.length >= 4 ? last.reduce((a, b) => a + b, 0) / last.length : null
    const alerts = []
    if (heures > p.maxSem) alerts.push(`${fmtHM(heures)} dans la semaine (maximum ${p.maxSem} h)`)
    if (moy12 != null && moy12 > p.maxMoy) alerts.push(`Moyenne de ${fmtHM(moy12)} sur 12 semaines (maximum ${p.maxMoy} h)`)
    if (jours > p.maxJours) alerts.push(`${jours} jours travaillés (maximum ${p.maxJours})`)
    for (const d of ds) for (const a of d.alerts) alerts.push(`${dayName(d.date)} ${fmtDate(d.date)} : ${a}`)
    const planHeures = round2(ds.reduce((s, d) => s + (d.worked ? 0 : d.plan ? d.plan.heures : 0), 0))
    const hasPlan = ds.some((d) => d.plan)
    const projection = round2(heures + planHeures)
    weekList.push({
      lundi, dimanche: addDays(lundi, 6), days: ds, entry, heuresAuto, heures, override,
      repasAuto, repasHist, repas, repasBrut, repasNet: repasBrut * p.netSal,
      ...hs, totalBrut: hs.brut + repasBrut + ferieBrut, totalNet: hs.net + (repasBrut + ferieBrut) * p.netSal,
      nuit, minuit, jours, tips, moy12, alerts, ferieBrut, feries,
      hasData: heures > 0 || repas > 0 || !!entry.rem || ds.some((d) => d.plan || d.entry.type || d.entry.rem),
      planHeures, hasPlan, projection, projHS: computeHS(projection, p),
    })
  }
  const cpt = applyCounter(weekList, p)
  const monthMap = new Map()
  for (const w of weekList) {
    const k = w.dimanche.slice(0, 7)
    if (!monthMap.has(k)) monthMap.set(k, [])
    monthMap.get(k).push(w)
  }
  for (const k of Object.keys(months)) if (!monthMap.has(k)) monthMap.set(k, [])
  const sum = (ws, f) => ws.reduce((s, w) => s + f(w), 0)
  const monthList = [...monthMap.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, ws]) => {
    const entry = months[key] || {}
    const totalBrut = sum(ws, (w) => w.totalBrut)
    const paye = entry.paye != null && entry.paye !== '' ? Number(entry.paye) : null
    // mode « comme la fiche » : repas comptés du 1er au dernier jour du mois (les heures sup restent par semaine)
    let repasM = sum(ws, (w) => w.repas)
    if (p.repasMode === 'service') { repasM = sum(ws, (w) => w.repasHist || 0); for (const [date, d] of dayMap) if (date.startsWith(key)) repasM += d.repas }
    const repasBrutM = repasM * p.repas, hsBrutM = sum(ws, (w) => w.brut), ferieM = sum(ws, (w) => w.ferieBrut)
    const totalBrutM = hsBrutM + repasBrutM + ferieM
    return {
      key, weeks: ws, entry,
      heures: sum(ws, (w) => w.heures), hs: sum(ws, (w) => w.hs), h1: sum(ws, (w) => w.h1), h2: sum(ws, (w) => w.h2), h3: sum(ws, (w) => w.h3),
      hsBrut: hsBrutM, repas: repasM, repasBrut: repasBrutM,
      totalBrut: totalBrutM, totalNet: sum(ws, (w) => w.net) + (repasBrutM + ferieM) * p.netSal, tips: sum(ws, (w) => w.tips), nuit: sum(ws, (w) => w.nuit),
      jours: sum(ws, (w) => w.jours), paye, ecart: paye != null ? paye - totalBrutM : null,
      ferieBrut: sum(ws, (w) => w.ferieBrut), feries: ws.flatMap((w) => w.feries),
      hsFait: sum(ws, (w) => w.brutFait), cptIn: sum(ws, (w) => w.cptIn), cptPaid: sum(ws, (w) => w.cptPaid), cptOut: sum(ws, (w) => w.cptOut),
      cptSolde: ws.length && ws[ws.length - 1].cptSolde != null ? ws[ws.length - 1].cptSolde : null,
    }
  })
  const allDays = [...dayMap.values()]
  const paid = monthList.filter((m) => m.paye != null)
  const totals = {
    heures: sum(weekList, (w) => w.heures), hs: sum(weekList, (w) => w.hs), h1: sum(weekList, (w) => w.h1), h2: sum(weekList, (w) => w.h2), h3: sum(weekList, (w) => w.h3),
    hsBrut: sum(weekList, (w) => w.brut), repas: sum(weekList, (w) => w.repas), repasBrut: sum(weekList, (w) => w.repasBrut),
    totalBrut: sum(weekList, (w) => w.totalBrut), totalNet: sum(weekList, (w) => w.totalNet), tips: sum(weekList, (w) => w.tips),
    paye: paid.reduce((s, m) => s + m.paye, 0), ecart: paid.length ? paid.reduce((s, m) => s + m.ecart, 0) : null,
    nuit: sum(weekList, (w) => w.nuit), minuit: sum(weekList, (w) => w.minuit),
    alertDays: allDays.filter((d) => d.alerts.length).length,
    maxWeek: Math.max(0, ...weekList.map((w) => w.heures)), maxDay: Math.max(0, ...allDays.map((d) => d.heures)),
    jours: allDays.filter((d) => d.worked).length,
  }
  const fiche = computeFicheCounter(dayMap, monthList, months, p, today)
  return { days: dayMap, weeks: weekList, months: monthList, totals, embauche, firstWork, cpt, fiche }
}

// ---------- compteur « façon fiche de paie » (Repos R), en plus du compteur ci-dessus, sans le remplacer
// Mois civil (du 1er au dernier jour) : heures faites − heures payées par le contrat. Les jours de récup comptent 0.
function computeFicheCounter(dayMap, monthList, months, p, today) {
  if (!p.ficheOn || !p.cptDebut) return null
  const contrat = round2(p.base * 52 / 12), first = p.cptDebut.slice(0, 7), cur = today.slice(0, 7)
  const byMonth = new Map()
  for (const d of dayMap.values()) {
    const k = d.date.slice(0, 7); if (k < first || k > cur) continue
    if (!byMonth.has(k)) byMonth.set(k, { heures: 0, jours: 0, recup: 0 })
    const x = byMonth.get(k); x.heures += d.heures; if (d.worked) x.jours++; if (d.entry.type === 'Récupération') x.recup++
  }
  let solde = 0
  const rows = [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).filter(([k, x]) => x.jours > 0 || k <= cur).map(([key, x]) => {
    const heures = round2(x.heures), ecart = round2(heures - contrat)
    solde = round2(solde + ecart)
    const lu = num(months[key]?.reposR), enCours = key === cur
    return { key, heures, contrat, ecart, solde, recup: x.recup, jours: x.jours, enCours, fiche: lu, diff: lu != null ? round2(lu - solde) : null }
  })
  const last = rows.filter((r) => !r.enCours).at(-1) || rows.at(-1) || null
  return { contrat, rows, solde: last ? last.solde : 0, last, cur: rows.find((r) => r.enCours) || null }
}
const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : null }

// ---------- compteur d'heures sup
// Chaque semaine (rattachée au mois de son dimanche, à partir de cptDebut) ajoute ses heures sup au compteur,
// avec leur majoration. Les jours de récupération en retirent cptRecup heures (les plus anciennes d'abord).
// Quand le compteur dépasse le seuil, la part au-delà (ou tout, selon cptMode) est payée : les dernières heures entrées.
function applyCounter(weekList, p) {
  for (const w of weekList) { w.brutFait = w.brut; w.cptIn = 0; w.cptPaid = 0; w.cptOut = 0; w.cptSolde = null; w.inCpt = false }
  if (!p.cptOn || !p.cptDebut) return null
  const seuil = Math.max(0, Number(p.cptSeuil) || 0), rate = [1 + p.r1, 1 + p.r2, 1 + p.r3]
  let bank = [] // morceaux { h, k } du plus ancien au plus récent
  const total = () => bank.reduce((s, x) => s + x.h, 0)
  const take = (h, fromNewest) => { let left = h, value = 0; while (left > 1e-9 && bank.length) { const i = fromNewest ? bank.length - 1 : 0, x = bank[i], t = Math.min(x.h, left); value += t * p.taux * x.k; x.h -= t; left -= t; if (x.h <= 1e-9) bank.splice(i, 1) } return { h: h - left, value } }
  const hist = []
  for (const w of weekList) {
    if (w.dimanche < p.cptDebut) continue
    w.inCpt = true
    const recup = w.days.filter((d) => d.entry.type === 'Récupération').length
    ;[[w.h1, rate[0]], [w.h2, rate[1]], [w.h3, rate[2]]].forEach(([h, k]) => { if (h > 1e-9) bank.push({ h, k }) })
    w.cptIn = round2(w.hs)
    w.recupJours = recup
    if (recup && p.cptRecup > 0) w.cptOut = round2(take(recup * p.cptRecup, false).h)
    let paidH = 0, paidV = 0
    const t = total()
    if (t > seuil + 1e-9) { const r = take(p.cptMode === 'tout' ? t : t - seuil, true); paidH = r.h; paidV = r.value }
    w.cptPaid = round2(paidH)
    w.brut = round2(paidV); w.net = w.brut * p.netHS
    w.totalBrut = w.brut + w.repasBrut + w.ferieBrut
    w.totalNet = w.net + (w.repasBrut + w.ferieBrut) * p.netSal
    w.cptSolde = round2(total())
    w.cptValeur = round2(bank.reduce((s, x) => s + x.h * p.taux * x.k, 0))
    hist.push({ lundi: w.lundi, dimanche: w.dimanche, in: w.cptIn, out: w.cptOut, paid: w.cptPaid, solde: w.cptSolde })
  }
  const solde = round2(total())
  return { on: true, debut: p.cptDebut, seuil, mode: p.cptMode, recup: p.cptRecup, solde, valeur: round2(bank.reduce((s, x) => s + x.h * p.taux * x.k, 0)), reste: round2(Math.max(0, seuil - solde)), pct: seuil ? Math.min(1, solde / seuil) : 1, hist,
    totalIn: round2(hist.reduce((s, x) => s + x.in, 0)), totalPaid: round2(hist.reduce((s, x) => s + x.paid, 0)), totalOut: round2(hist.reduce((s, x) => s + x.out, 0)) }
}

// ---------- paie prévue d'un mois : jours pointés + jours prévus au planning pas encore faits
export function planDays(days, today = todayIso()) {
  const out = {}
  for (const [d, e] of Object.entries(days)) {
    const done = parseTime(e.arr) != null && parseTime(e.dep) != null
    out[d] = !done && d >= today && e.planArr && e.planDep && !OFF_TYPES.includes(e.type) ? { ...e, arr: e.planArr, dep: e.planDep } : e
  }
  return out
}
export function forecastMonth(c, cPlan, key, p) {
  const real = c.months.find((m) => m.key === key), m = cPlan.months.find((x) => x.key === key)
  if (!m) return null
  const baseBrut = round2(p.taux * p.base * 52 / 12)
  const brut = round2(baseBrut + m.hsBrut + m.repasBrut + m.ferieBrut)
  const net = round2(baseBrut * p.netSal + m.hsBrut * p.netHS + (m.repasBrut + m.ferieBrut) * p.netSal)
  const sansPlan = m.weeks.filter((w) => !w.override && !w.days.some((d) => d.worked || d.plan || d.off || d.entry.type)).map((w) => w.lundi)
  return { key, m, real, baseBrut, brut, net, sansPlan, restantH: round2(m.heures - (real?.heures || 0)) }
}

// ---------- l'année : heures sup, plafond d'exonération, congés payés (période du 1er juin au 31 mai)
export function computeYear(c, p, today = todayIso()) {
  const year = +today.slice(0, 4)
  const ms = c.months.filter((m) => +m.key.slice(0, 4) === year)
  const hs = ms.reduce((s, m) => s + m.hs, 0), hsBrut = ms.reduce((s, m) => s + m.hsBrut, 0)
  const cpYear = today.slice(5) >= '06-01' ? year : year - 1
  const cpStart = `${cpYear}-06-01`, cpEnd = `${cpYear + 1}-05-31`
  const worked = c.months.filter((m) => m.key >= cpStart.slice(0, 7) && m.key <= cpEnd.slice(0, 7) && m.heures > 0).length
  const cpAcquis = worked * p.cpMois
  const cpPris = [...c.days.values()].filter((d) => d.date >= cpStart && d.date <= cpEnd && d.entry.type === 'Congé payé').length
  const contingent = p.contingent || 360
  return { year, hs, hsBrut, contingent, contingentPct: Math.min(1, hs / contingent), plafondPct: p.plafondExo > 0 ? Math.min(1, hsBrut / p.plafondExo) : 0, cpStart, cpEnd, cpAcquis, cpPris, cpReste: cpAcquis - cpPris }
}

// ---------- statistiques (onglet Analyse)
export function computeStats(c) {
  const worked = [...c.days.values()].filter((d) => d.worked)
  const byDay = DAY_NAMES.map((n, i) => {
    const ds = worked.filter((d) => weekday(d.date) === i + 1)
    return { name: n, count: ds.length, avg: ds.length ? ds.reduce((s, d) => s + d.heures, 0) / ds.length : 0 }
  })
  const avg = (f) => worked.length ? worked.reduce((s, d) => s + f(d), 0) / worked.length : null
  const longest = [...worked].sort((a, b) => b.heures - a.heures).slice(0, 5)
  return {
    count: worked.length, byDay,
    avgDay: avg((d) => d.heures), avgArr: avg((d) => d.arr), avgDep: avg((d) => d.depAdj),
    meals: worked.reduce((s, d) => s + d.repas, 0), mealDays: worked.filter((d) => d.repas > 0).length,
    longest,
  }
}

// ---------- résumé texte pour l'assistant et le récapitulatif à copier
export function summaryForAssistant(c, p, today = todayIso()) {
  const lines = []
  lines.push(`Aujourd'hui : ${today}. Convention HCR. Taux horaire brut ${p.taux} €. Base ${p.base} h/semaine.`)
  lines.push(`Paliers : +${Math.round(p.r1 * 100)} % de ${p.base} à ${p.p1} h, +${Math.round(p.r2 * 100)} % de ${p.p1} à ${p.p2} h, +${Math.round(p.r3 * 100)} % au-delà.`)
  lines.push(`Repas : ${p.repas} € ; repas de 11h si arrivée ≤ ${p.midiArr}h et départ ≥ ${p.midiDep}h ; repas de 18h si arrivée < ${p.soirArr}h et départ ≥ ${p.soirDep}h ; pause de ${p.pause} min retirée par repas.`)
  for (const w of c.weeks.filter((w) => w.hasData).slice(-12)) {
    lines.push(`Semaine du ${w.lundi} : ${fmtHM(w.heures)}${w.override ? ' (total saisi)' : ''}, ${w.repas} repas, heures sup ${fmtHM(w.hs)} (${fmtEur(w.brut)}), palier ${palierLabel(w.palier, p)}${w.alerts.length ? `, alertes : ${w.alerts.join(' ; ')}` : ''}.`)
    for (const d of w.days) if (d.worked) lines.push(`  ${d.date} ${dayName(d.date)} : ${d.entry.arr} → ${d.entry.dep}, ${fmtHM(d.heures)}, ${d.repas} repas${d.entry.rem ? `, note : ${d.entry.rem}` : ''}`)
  }
  for (const m of c.months.filter((m) => m.heures > 0 || m.paye != null).slice(-6)) {
    lines.push(`Mois ${m.key} : ${fmtHM(m.heures)}, heures sup ${fmtHM(m.hs)} = ${fmtEur(m.hsBrut)}, ${m.repas} repas = ${fmtEur(m.repasBrut)}, total dû ${fmtEur(m.totalBrut)}${m.paye != null ? `, payé ${fmtEur(m.paye)}, écart ${fmtEur(m.ecart)}` : ''}.`)
  }
  return lines.join('\n')
}

export function monthRecap(m, p) {
  const out = [`Récapitulatif ${monthLabel(m.key)} (convention HCR)`, '']
  for (const w of m.weeks) {
    if (!w.hasData) continue
    out.push(`Semaine du ${fmtDate(w.lundi)} au ${fmtDate(w.dimanche)} : ${fmtHM(w.heures)} travaillées`)
    for (const d of w.days) if (d.worked) out.push(`  ${dayName(d.date)} ${fmtDate(d.date)} : ${d.entry.arr} → ${d.entry.dep} = ${fmtHM(d.heures)}${d.repas ? `, ${d.repas} repas` : ''}`)
    if (w.hs > 0) out.push(`  Heures sup : ${fmtHM(w.h1)} à +${Math.round(p.r1 * 100)} %, ${fmtHM(w.h2)} à +${Math.round(p.r2 * 100)} %, ${fmtHM(w.h3)} à +${Math.round(p.r3 * 100)} % = ${fmtEur(w.brut)} brut`)
    out.push('')
  }
  out.push(`Total du mois : ${fmtHM(m.heures)}, dont ${fmtHM(m.hs)} d'heures sup (${fmtEur(m.hsBrut)} brut)`)
  out.push(`Repas : ${m.repas} × ${fmtEur(p.repas)} = ${fmtEur(m.repasBrut)}`)
  out.push(`Total dû (heures sup + repas, brut) : ${fmtEur(m.totalBrut)}`)
  if (m.paye != null) out.push(`Payé sur la fiche de paie : ${fmtEur(m.paye)} · écart : ${fmtEur(m.ecart)}`)
  return out.join('\n')
}

export function toCsv(c) {
  const rows = [['date', 'jour', 'arrivée', 'départ', 'type', 'heures', 'repas', 'pause (min)', 'nuit (h)', 'pourboires', 'remarque']]
  for (const d of c.days.values()) {
    if (!d.worked && !d.entry.type && !d.entry.rem) continue
    rows.push([d.date, dayName(d.date), d.entry.arr || '', d.entry.dep || '', d.entry.type || '', String(d.heures).replace('.', ','), d.repas, d.pause, String(d.nuit).replace('.', ','), d.tips ? String(d.tips).replace('.', ',') : '', d.entry.rem || ''])
  }
  return rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n')
}

// Tableaux pour Google Sheets : mêmes colonnes que le modèle « Suivi heures et repas » (onglets 6b, 6 et récap mensuel)
export function sheetTables(c, p, stamp) {
  const fr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
  const r = (x) => (x == null || x === '' ? '' : round2(x))
  const note = `Rempli automatiquement par le site suivis heure · mis à jour le ${stamp} · ne modifie pas cet onglet à la main, tes changements seraient écrasés.`
  const days = [...c.days.values()].filter((d) => d.worked || d.plan || d.entry.type || d.entry.rem).sort((a, b) => (a.date < b.date ? -1 : 1))
  const jours = [['MES HEURES JOUR PAR JOUR'], [note],
    ['Date', 'Jour', 'Arrivée', 'Départ', 'Pauses (minutes)', 'Heures travaillées', 'Dont heures de nuit (22 h – 7 h)', 'Fini à minuit ou après (1 = oui)', 'Repas comptés (nb)', 'Repas : total € BRUT', 'Type de journée', 'Prévu arrivée', 'Prévu départ', 'Pourboires (€)', 'Remarques', 'Semaine du (lundi)'],
    ...days.map((d) => [fr(d.date), dayName(d.date), d.entry.arr || '', d.entry.dep || '', d.worked ? d.pause : '', d.worked ? r(d.heures) : '', d.worked ? r(d.nuit) : '', d.worked ? (d.minuit ? 1 : 0) : '', d.worked ? d.repas : '', d.worked ? r(d.repas * p.repas) : '', d.entry.type || (d.worked ? 'Travail' : ''), d.entry.planArr || '', d.entry.planDep || '', d.tips ? r(d.tips) : '', d.entry.rem || '', fr(mondayOf(d.date))])]
  const ws = c.weeks.filter((w) => w.hasData)
  const semaines = [["MON SUIVI D'HEURES PAR SEMAINE (c'est ta preuve en cas de litige)"], [note],
    ['Semaine du (lundi)', 'au (dimanche)', 'Heures saisies à la semaine', 'Heures du jour par jour (auto)', 'Heures retenues', 'Dont heures entre 22 h et 7 h', 'Soirs finis après minuit (nb)', 'Repas comptés (nb)', 'Repas : total € BRUT', 'Heures sup', 'dont +10 %', 'dont +20 %', 'dont +50 %', 'Heures sup dues € BRUT (HCR)', 'Total dû € BRUT', 'Remarques / alertes', 'Compteur : heures sup ajoutées', 'Compteur : heures payées', 'Compteur : solde en fin de semaine', 'Compteur : heures retirées (récupération)'],
    ...ws.map((w) => [fr(w.lundi), fr(w.dimanche), w.override ? r(w.heures) : '', r(w.heuresAuto), r(w.heures), r(w.nuit), w.minuit, w.repas, r(w.repasBrut), r(w.hs), r(w.h1), r(w.h2), r(w.h3), r(w.brut), r(w.totalBrut), [w.entry?.rem, ...w.alerts].filter(Boolean).join(' · '), w.inCpt ? r(w.cptIn) : '', w.inCpt ? r(w.cptPaid) : '', w.inCpt ? r(w.cptSolde) : '', w.inCpt ? r(w.cptOut) : ''])]
  const ms = c.months.filter((m) => m.heures > 0 || m.paye != null)
  const mois = [['RÉCAP PAR MOIS (semaine rattachée au mois de son dimanche) → à comparer avec ta fiche de paie'], [note],
    ['Mois', 'Heures travaillées', 'Heures sup totales', 'Heures sup dues € BRUT (HCR)', 'Repas comptés (nb)', 'Repas : total € BRUT', 'TOTAL dû € BRUT (heures sup + repas)', 'Payé sur la fiche de paie € BRUT', 'Écart € BRUT', 'Estimation NET du total dû', 'À faire', 'Compteur : solde en fin de mois (h)', 'Compteur : heures payées ce mois (h)', 'Heures sup faites € BRUT (avant compteur)', 'Façon fiche de paie : heures du mois civil', 'Façon fiche de paie : écart avec le contrat (h)', 'Façon fiche de paie : Repos R calculé (h)', 'Repos R écrit sur la fiche (h)'],
    ...ms.map((m) => [monthLabel(m.key), r(m.heures), r(m.hs), r(m.hsBrut), m.repas, r(m.repasBrut), r(m.totalBrut), m.paye ?? '', m.ecart != null ? r(m.ecart) : '', r(m.totalNet), m.ecart != null && m.ecart < -0.5 ? 'Réclamer par écrit' : m.paye == null ? 'Comparer avec la fiche de paie' : '', m.cptSolde != null ? r(m.cptSolde) : '', m.cptSolde != null ? r(m.cptPaid) : '', r(m.hsFait), ...(() => { const f = c.fiche?.rows.find((x) => x.key === m.key); return f ? [r(f.heures), r(f.ecart), r(f.solde), f.fiche ?? ''] : ['', '', '', ''] })()])]
  return { jours, semaines, mois }
}
