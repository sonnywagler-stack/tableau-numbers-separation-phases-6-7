import * as L from './logic.js'
import { createStore, cap, offerDownload, sampleError, photoUrl, saveLocalFile, getLocalFile, localFileIds } from './store.js'
// le site tourne seul (GitHub Pages, écran d'accueil…) quand il n'est pas ouvert dans claude.ai
const standalone = () => !window.claude?.use
import { createSync } from './sync.js'
import { buildIcs, parseIcs } from './ics.js'

{
// ---------------------------------------------------------------- outils
const $ = (s, r = document) => r.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const fmtN = L.fmtNum, fmtHM = L.fmtHM, fmtEur = L.fmtEur
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const nowTime = () => { const d = new Date(); return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` }
const num = (v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.').replace(/\s|€/g, '')); return Number.isFinite(n) ? n : null }
const show = (v) => String(v).replace('.', ',')

const I = {
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  send: '<path d="M4 12l16-8-6 16-2-7z"/>', meal: '<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.2 1-3.5 3.4-3.5 6.5V13H17"/>', moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', warn: '<path d="M12 3.5l9.5 17h-19z"/><path d="M12 10v4.5M12 17.6v.01"/>', doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', bank: '<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3l9 5H3z"/>', star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', sheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', sync: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
}
const icon = (k) => `<svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`

const PREF_KEY = 'aurora-prefs'
let prefs = { decimal: false, tips: false, goalWeek: '', goalMonth: '', theme: 'sombre', accent: 'vermillon', design: 3, autoSheet: true, sheetAt: '', sheetHash: '' }
try { const sv = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); if (sv.design !== 3) { delete sv.theme } prefs = { ...prefs, ...sv, design: 3 } } catch { /* rien */ }
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)) } catch { /* rien */ } }
// thème : sombre (par défaut), clair, ou automatique (suit Claude, sinon le téléphone)
const root = document.documentElement, mqLight = matchMedia('(prefers-color-scheme: light)')
function applyTheme() {
  const t = prefs.theme === 'auto' ? (root.dataset.theme || (mqLight.matches ? 'light' : 'dark')) : prefs.theme === 'clair' ? 'light' : 'dark'
  if (root.dataset.look !== t) root.dataset.look = t
  const ac = ACCENTS.some(([k]) => k === prefs.accent) ? prefs.accent : 'vermillon'
  if (root.dataset.accent !== ac) root.dataset.accent = ac
}
var ACCENTS = [['vermillon', 'Vermillon', '#ff4a1c'], ['outremer', 'Outremer', '#1d2bd8'], ['fuchsia', 'Fuchsia', '#d6136f'], ['jaune', 'Jaune', '#f5b700'], ['noir', 'Blanc', '#eceef2']]
applyTheme(); mqLight.addEventListener?.('change', applyTheme)
new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
L.setDecimal(prefs.decimal)

const ROUTES = ['apercu', 'jours', 'calendrier', 'semaines', 'mois', 'analyse', 'preuves', 'assistant', 'reglages']
const today0 = L.todayIso()
const ui = { allChecks: false, route: 'apercu', weekOf: L.mondayOf(today0), calMonth: today0.slice(0, 7), q: '', chat: [], openWeek: null, sim: 40, simR: 4, quick: false }
let C = null, CP = null, P = L.DEFAULT_PARAMS, dirty = false, draft = null

const store = createStore(() => { recompute(); renderAll(); scheduleSheet() })
// synchro iPhone ↔ Mac (version sans Claude) : dépôt GitHub privé de la personne
const sync = standalone() ? createSync(store, (st) => { renderSync(); updSyncPanel(); renderNet(); if (st && !st.busy && !st.bad && !st.wait && netBack) { netBack = false; toast('Réseau revenu : tout est envoyé') } }) : null
let netBack = false
addEventListener('online', () => { netBack = !!sync?.on() && sync.pending() > 0 })
const S = store.state

function recompute() {
  P = S.params
  C = L.computeAll(S.days, S.weeks, S.months, P)
  CP = L.computeAll(L.planDays(S.days), S.weeks, S.months, P)
}
const curMonthKey = () => L.addDays(L.mondayOf(L.todayIso()), 6).slice(0, 7)
const getWeek = (lundi) => C.weeks.find((w) => w.lundi === lundi) || (() => {
  const days = Array.from({ length: 7 }, (_, i) => { const d = L.addDays(lundi, i); return L.computeDay(d, S.days[d], undefined, P) })
  const heures = L.round2(days.reduce((s, d) => s + d.heures, 0))
  return { lundi, dimanche: L.addDays(lundi, 6), days, entry: S.weeks[lundi] || {}, heures, heuresAuto: heures, override: false, repas: days.reduce((s, d) => s + d.repas, 0), repasBrut: 0, totalBrut: 0, totalNet: 0, nuit: 0, minuit: 0, jours: days.filter((d) => d.worked).length, tips: 0, alerts: [], hasPlan: days.some((d) => d.plan), planHeures: 0, projection: heures, projHS: L.computeHS(heures, P), ...L.computeHS(heures, P) }
})()
const getDay = (date) => C.days.get(date) || L.computeDay(date, S.days[date], undefined, P)

// ---------------------------------------------------------------- message en bas de l'écran (avec Annuler)
let toastTimer = 0
function toast(msg, actLabel, act) {
  const t = $('#toast'), b = $('#toastAct')
  $('#toastText').textContent = msg
  b.hidden = !act; b.textContent = actLabel || 'Annuler'
  b.onclick = act ? () => { t.classList.remove('on'); act() } : null
  t.classList.add('on')
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), act ? 6000 : 3200)
}
const failMsg = (e) => (S.canWrite ? (e?.code === 'quota_exceeded' ? 'La base est pleine : impossible d’enregistrer.' : "Impossible d'enregistrer. Réessaie.") : 'Lecture seule : seule la propriétaire ou le propriétaire du site peut enregistrer.')

async function copyText(text, okMsg = 'Copié') {
  try { await navigator.clipboard.writeText(text); toast(okMsg) } catch {
    openDialog('Copier le texte', `<p class="mut sm">La copie automatique est bloquée ici : sélectionne le texte et copie-le.</p><textarea class="x zone" id="copyArea" rows="12" readonly>${esc(text)}</textarea>`, '<button class="btn pri" value="cancel">Fermer</button>')
    setTimeout(() => { const a = $('#copyArea'); a?.focus(); a?.select() }, 50)
  }
}

// ---------------------------------------------------------------- en-tête, barre de pointage
// ---------------------------------------------------------------- hors ligne : tout est gardé ici, envoyé au retour du réseau
const DEVICE = /iPhone/.test(navigator.userAgent) ? "l'iPhone" : /iPad/.test(navigator.userAgent) ? "l'iPad" : /Macintosh/.test(navigator.userAgent) ? (navigator.maxTouchPoints > 1 ? "l'iPad" : 'le Mac') : 'cet appareil'
const pendingTxt = () => { const n = sync?.on() ? sync.pending() : 0; return n ? ` · ${n} en attente` : '' }
function renderNet() {
  const off = !navigator.onLine && standalone(), bar = $('#punch'); if (!bar) return
  bar.classList.toggle('offline', off)
  let chip = $('#punchNet')
  if (!off) { chip?.remove(); return }
  if (!chip) { chip = Object.assign(document.createElement('div'), { id: 'punchNet', className: 'netchip' }); chip.setAttribute('role', 'status'); document.body.append(chip) }
  const r = bar.getBoundingClientRect(), shown = !bar.classList.contains('hide') && r.height > 0
  chip.style.bottom = `${Math.round((shown ? innerHeight - r.top : 90) + 8)}px`
  const n = sync?.on() ? sync.pending() : 0
  chip.textContent = sync?.on() ? `Hors ligne · ${n ? `${n} changement${n > 1 ? 's' : ''} gardé${n > 1 ? 's' : ''} sur ${DEVICE}` : 'tout est à jour'}` : 'Hors ligne · tout reste sur cet appareil'
}
addEventListener('resize', () => { if (!navigator.onLine) renderNet() })
addEventListener('offline', () => { if (!standalone()) return; renderSync(); renderNet(); toast(`Pas de réseau : tu peux continuer, tout est gardé sur ${DEVICE}${sync?.on() ? ' et partira dès que le réseau revient' : ''}.`) })
addEventListener('online', () => {
  if (!standalone()) return
  renderSync(); renderNet()
  const n = sync?.on() ? sync.pending() : 0
  if (n) toast(`Réseau revenu : envoi de ${n} changement${n > 1 ? 's' : ''}…`)
})
function renderSync() {
  const el = $('#sync')
  const syn = sync?.on() ? sync.state : null
  el.className = `sync ${((S.mode === 'cloud' && S.canWrite) || (syn && !syn.bad)) && navigator.onLine ? '' : 'local'}`
  el.lastElementChild.textContent = S.mode === 'loading' ? 'Chargement…' : !S.canWrite ? 'Lecture seule' : S.mode === 'cloud' ? 'Synchronisé avec ton compte'
    : !navigator.onLine ? (syn ? `Hors ligne${pendingTxt()}` : 'Hors ligne · tout reste ici')
    : syn ? (syn.busy ? 'Synchro…' : syn.bad ? 'Synchro en panne' : syn.wait ? 'Synchro en attente' : 'Synchro iPhone ↔ Mac') : 'Sur cet appareil seulement'
  el.title = syn?.msg || ''
  for (const a of document.querySelectorAll('#tabs a:not([data-sheet]), #bnav a:not([data-sheet])')) a.setAttribute('aria-current', a.getAttribute('href') === `#${ui.route}` ? 'page' : 'false')
  const bn = $('#bnav'), cur = bn?.querySelector('[aria-current=page]') || bn?.querySelector('[data-act=more]')
  bn?.querySelector('[data-act=more]')?.classList.toggle('cur', !bn.querySelector('[aria-current=page]'))
  for (const l of document.querySelectorAll('[data-sheet]')) { l.href = P.gsheet ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(P.gsheet)}/edit` : '#reglages'; l.target = P.gsheet ? '_blank' : ''; l.title = P.gsheet ? 'Ouvrir ton Google Sheet de suivi des heures' : 'Relier un Google Sheet' }
  if (cur) { bn.style.setProperty('--bx', `${cur.offsetLeft}px`); bn.style.setProperty('--bw', `${cur.offsetWidth}px`) }
  requestAnimationFrame(() => moveInk())
}

function punchState() {
  const now = new Date(), nowH = now.getHours() + now.getMinutes() / 60
  const today = L.todayIso(), yIso = L.addDays(today, -1)
  const y = S.days[yIso] || {}, t = S.days[today] || {}
  // service commencé hier soir et pas encore fini (après minuit)
  const late = nowH < 8 && y.arr && !y.dep && !t.arr
  const date = late ? yIso : today, e = late ? y : t
  const arr = L.parseTime(e.arr)
  const state = arr == null ? 'idle' : e.dep ? 'done' : 'on'
  const elapsed = arr != null ? Math.max(0, (late ? nowH + 24 : nowH) - arr) : 0
  const pd = L.parseTime(e.planDep), pa = L.parseTime(e.planArr)
  const planEnd = pd != null && arr != null ? (pd < (pa ?? arr) ? pd + 24 : pd) : null
  const nowAbs = late ? nowH + 24 : nowH
  const forgot = state === 'on' && ((planEnd != null && nowAbs > planEnd + 0.5) || elapsed > 14)
  return { date, e, state, elapsed, day: getDay(date), forgot, planEnd }
}
function renderPunch() {
  const ps = punchState(), bar = $('#punch')
  bar.classList.toggle('hide', S.mode === 'loading' || $('#dlg').open)
  $('#punch').classList.toggle('warn', !!ps.forgot)
  $('#punch').classList.toggle('on', ps.state === 'on')
  const arrH = L.parseTime(ps.e.arr), span = ps.planEnd != null && arrH != null ? ps.planEnd - arrH : null
  const prog = ps.state === 'on' ? (span > 0 ? Math.min(1, ps.elapsed / span) : Math.min(1, ps.elapsed / 8)) : ps.state === 'done' ? 1 : 0
  $('#punchProg').style.transform = `scaleX(${prog})`
  $('#punchSub').textContent = ps.forgot ? (ps.e.planDep ? `Départ prévu à ${ps.e.planDep} : oublié de pointer ?` : 'Plus de 14 h de service : oublié de pointer ?') : ps.state === 'on' ? `En service depuis ${ps.e.arr}` : ps.state === 'done' ? `Journée finie · ${ps.e.arr} → ${ps.e.dep}` : cap1(L.fmtDateLong(ps.date))
  $('#punchMain').textContent = ps.state === 'on' ? fmtHM(ps.elapsed) : ps.state === 'done' ? (ps.day.worked ? `${fmtHM(ps.day.heures)} · ${ps.day.repas} repas` : 'Enregistrée') : 'Pas encore pointé'
  const b = $('#punchBtn')
  b.textContent = ps.forgot && ps.e.planDep ? `Parti à ${ps.e.planDep}` : ps.state === 'idle' ? "J'arrive" : ps.state === 'on' ? 'Je pars' : 'Modifier'
  b.className = `btn ${ps.state === 'done' ? '' : 'pri'}`
  const lt = $('#liveTimer'); if (lt) lt.textContent = ps.state === 'on' ? fmtHM(ps.elapsed) : ''
}
async function punch() {
  buzz()
  const ps = punchState()
  if (ps.state === 'done') { openDay(ps.date); return }
  const k = ps.state === 'idle' ? 'arr' : 'dep', time = ps.forgot && ps.e.planDep ? ps.e.planDep : nowTime(), before = S.days[ps.date] ? { ...S.days[ps.date] } : null
  try {
    await store.saveDay(ps.date, { ...(before || {}), [k]: time })
    toast(`${k === 'arr' ? 'Arrivée' : 'Départ'} pointé à ${time}${navigator.onLine || !standalone() ? '' : ` · gardé sur ${DEVICE}`}`, 'Annuler', () => store.saveDay(ps.date, before).catch((e) => toast(failMsg(e))))
  } catch (e) { toast(failMsg(e)) }
}

// ---------------------------------------------------------------- morceaux réutilisés
const TIER = ['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)']
function gauge(h) {
  const top = Math.max(P.maxSem, h, P.p2 + 2)
  const pc = (x) => (Math.min(x, top) / top) * 100
  const segs = [[0, Math.min(h, P.base), 0], [P.base, Math.min(h, P.p1), 1], [P.p1, Math.min(h, P.p2), 2], [P.p2, h, 3]]
  const bars = segs.filter(([a, b]) => b > a).map(([a, b, t]) => `<i style="left:${pc(a)}%;width:${pc(b) - pc(a)}%;background:${TIER[t]}"></i>`).join('')
  const marks = [P.base, P.p1, P.p2].map((x) => `<b class="mark" style="left:${pc(x)}%"></b>`).join('')
  const raw = [0, P.base, P.p1, P.p2, Math.round(top)]
  let prev = -99
  const ticks = raw.map((x, i) => {
    const at = pc(x), end = i === raw.length - 1
    if (!end && i > 0 && (at - prev < 10 || 100 - at < 10)) return ''
    prev = at
    return `<span class="${i === 0 ? 's' : end ? 'e' : 'tk'}" style="left:${at}%">${fmtN(x)} h</span>`
  }).join('')
  return `<div class="gauge" role="img" aria-label="${esc(fmtHM(h))} sur ${Math.round(top)} heures">${bars}${marks}</div><div class="ticks">${ticks}</div>`
}
const RING = ['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)']
function ring(h) {
  const top = Math.max(P.maxSem, h), R = 52, CIRC = 2 * Math.PI * R
  const segs = [[0, Math.min(h, P.base), 0], [P.base, Math.min(h, P.p1), 1], [P.p1, Math.min(h, P.p2), 2], [P.p2, h, 3]].filter(([a, b]) => b > a)
  return `<div class="ring" aria-hidden="true"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--bg4)" stroke-width="9"/>${segs.map(([a, b, t]) => `<circle cx="60" cy="60" r="${R}" fill="none" style="stroke:${RING[t]}" stroke-width="9" stroke-linecap="butt" stroke-dasharray="${((b - a) / top) * CIRC} ${CIRC}" stroke-dashoffset="${(-a / top) * CIRC}"/>`).join('')}</svg><b>${Math.round((h / P.base) * 100)} %</b><small>de ${fmtN(P.base)} h</small></div>`
}
const pos = (h) => clamp(((h - 6) / 24) * 100, 0, 100)
function dayRow(d) {
  const today = d.date === L.todayIso()
  const a = d.worked ? d.arr : d.plan?.arr, b = d.worked ? d.depAdj : d.plan?.depAdj
  const blk = a != null && b != null ? `<i class="blk ${d.worked ? '' : 'plan'}" style="left:${pos(a)}%;width:${Math.max(1, pos(b) - pos(a))}%"></i>` : ''
  const meals = (d.worked || d.plan) ? [11, 18].map((h) => `<i class="meal ${(h === 11 && d.midi) || (h === 18 && d.soir) ? 'on' : ''}" style="left:${pos(h)}%"></i>`).join('') : ''
  const hrs = d.worked ? fmtHM(d.heures) : d.plan ? `(${fmtHM(d.plan.heures)})` : d.off ? esc(d.entry.type) : '—'
  return `<button class="drow ${today ? 'today' : ''}" data-act="day" data-date="${d.date}" aria-label="${esc(cap1(L.fmtDateLong(d.date)))} : ${d.worked ? esc(fmtHM(d.heures)) : 'non pointée'}">
    <span><b>${L.DAY_SHORT[L.weekday(d.date) - 1]}</b> <span class="mut xs">${L.fmtDate(d.date).slice(0, 2)}</span>${d.ferie ? `<span class="mk mk-fer dot1" title="${esc(`Jour férié : ${d.ferie}`)}">${icon('star')}</span>` : ''}${d.alerts.length ? `<span class="mk mk-bad dot1" title="${esc(d.alerts.join(' · '))}">${icon('warn')}</span>` : ''}</span>
    <span class="track"><i class="night" style="left:${pos(P.nuitDebut)}%;right:0"></i>${blk}${meals}${today ? (() => { const n = new Date(), h = n.getHours() + n.getMinutes() / 60; return `<i class="now" style="left:${pos(h < 6 ? h + 24 : h)}%"></i>` })() : ''}</span>
    <span class="hrs ${d.worked ? '' : 'mut'}">${hrs}</span></button>`
}
const axis = () => `<div class="axis" aria-hidden="true"><span></span><div><span>6h</span><span>12h</span><span>18h</span><span>0h</span><span>6h</span></div><span></span></div>`
const tierTag = (p) => `<span class="tag t${p}">${esc(L.palierLabel(p, P))}</span>`
const goalW = () => num(prefs.goalWeek), goalM = () => num(prefs.goalMonth)
// étiquettes : même couleur + même icône partout (vert = repas, violet = nuit, rouge = alerte, jaune = férié)
const mk = (cls, ic, txt, title, big) => `<span class="mk ${cls} ${big ? 'big' : ''}"${title ? ` title="${esc(title)}"` : ''}>${icon(ic)}<b>${txt}</b></span>`
const mkRepas = (n, detail, big) => mk('mk-repas', 'meal', `${n} repas${detail ? ` ${detail}` : ''}`, '', big)
const mealWhen = (d) => d.midi && d.soir ? '(11h + 18h)' : d.midi ? '(11h)' : '(18h)'
const mkNuit = (h, big) => mk('mk-nuit', 'moon', `${esc(fmtHM(h))} de nuit`, 'Heures entre 22 h et 7 h', big)
const mkBad = (txt, big) => mk('mk-bad', 'warn', esc(txt), '', big)
const mkFer = (name, big) => mk('mk-fer', 'star', esc(name || 'férié'), name ? `Jour férié : ${name}` : 'Jour férié', big)

function bars(items, max, onAct) {
  // items : [{label, value, parts:[[valeur, couleur]], key}]
  return `<div class="bars">${items.map((it) => `<button data-act="${onAct}" data-key="${esc(it.key)}" aria-label="${esc(it.aria)}" data-tip="${esc(it.aria)}">
    <b>${esc(it.top)}</b>
    <span class="col" style="height:${clamp((it.value / max) * 100, 2, 100)}%">${it.parts.filter(([v]) => v > 0).map(([v, c]) => `<i style="height:${(v / it.value) * 100}%;background:${c}"></i>`).join('')}</span>
    <small>${esc(it.label)}</small></button>`).join('')}</div>`
}

// ---------------------------------------------------------------- Aperçu
// ---------------------------------------------------------------- la semaine qui se dessine au défilement
function stageWeek(w, Hh) {
  stageWeek.w = w
  const days = w.days.map((d) => ({ d, h: d.worked ? d.heures : d.plan ? d.plan.heures : 0, plan: !d.worked && !!d.plan }))
  let acc = 0
  const cum = [0, ...days.map((x) => (acc += x.h))]
  const top = Math.max(P.p2 + 4, acc + 3), W = 1000, H = Math.round(Hh || 560)
  const X = (i) => 20 + (i / 7) * 900, Y = (h) => 20 + (1 - h / top) * (H - 40)
  const legs = days.map((x, i) => { const x0 = X(i), x1 = X(i + 1), y0 = Y(cum[i]), y1 = Y(cum[i + 1]), xm = (x0 + x1) / 2
    return `<path pathLength="1" class="leg ${cum[i + 1] > P.base + 0.001 ? 'hot' : ''} ${x.plan ? 'plan' : ''}" d="M${x0} ${y0} C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}"/>` }).join('')
  const ghost = days.map((x, i) => { const x0 = X(i), x1 = X(i + 1), y0 = Y(cum[i]), y1 = Y(cum[i + 1]), xm = (x0 + x1) / 2; return `${i ? '' : `M${x0} ${y0}`} C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}` }).join(' ')
  const lines = [[P.base, 'heures sup'], [P.p1, `+${Math.round(P.r2 * 100)} %`], [P.p2, `+${Math.round(P.r3 * 100)} %`]].filter(([h]) => h < top)
  const data = days.map((x) => ({ t: `${cap1(L.fmtDateLong(x.d.date))}`, s: x.h ? `${x.d.worked ? `${x.d.entry.arr} → ${x.d.entry.dep}` : `${x.d.entry.planArr} → ${x.d.entry.planDep} · prévu`} · ${fmtHM(x.h)}${(x.d.worked ? x.d.repas : x.d.plan?.repas) ? ` · ${x.d.worked ? x.d.repas : x.d.plan.repas} repas` : ''}` : x.d.off ? x.d.entry.type : 'Pas de service' }))
  const wk = Math.ceil(((new Date(w.dimanche) - new Date(`${w.dimanche.slice(0, 4)}-01-01`)) / 864e5 + 1) / 7)
  return `<section class="stage" id="wkStage" aria-labelledby="wkTitle" data-h="${H}" data-cum="${cum.join(',')}" data-days='${esc(JSON.stringify(data))}'>
  <div class="pin">
    <div class="copy">
      <p class="hud"><i class="live"></i>Semaine ${wk} · ${L.fmtDate(w.lundi)} → ${L.fmtDate(w.dimanche)}</p>
      <h1 id="wkTitle">Ta semaine, <em class="serif">heure</em> par heure</h1>
      <p class="count tnum" aria-hidden="true"><span class="k">0 h 00</span></p>
      <p class="sm mut sub" aria-hidden="true">sur ${esc(fmtHM(acc))}${w.hasPlan ? ' avec le planning' : ''}</p>
      <div class="cap" aria-live="polite"><b class="cap-t">Fais défiler</b><span class="cap-s mut">La courbe se dessine jour après jour.</span></div>
      <div class="steps" aria-hidden="true">${days.map(() => '<i><b></b></i>').join('')}</div>
      <p class="sr">${esc(`Total de la semaine : ${fmtHM(acc)}, dont ${fmtHM(Math.max(0, acc - P.base))} au-delà de ${P.base} h.`)}</p>
    </div>
    <div class="plot">
      <div class="svgw"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Courbe des heures cumulées de la semaine">
        ${lines.map(([h]) => `<line x1="0" x2="${W}" y1="${Y(h)}" y2="${Y(h)}" class="thr"/>`).join('')}
        ${days.map((_, i) => `<line x1="${X(i + 1)}" x2="${X(i + 1)}" y1="20" y2="${H - 20}" class="col"/>`).join('')}
        <path class="ghost" d="${ghost}"/>
        <g class="legs">${legs}</g>
      </svg>
      <i class="rider" aria-hidden="true"></i>
      ${lines.map(([h, l]) => `<span class="thl hud" style="top:${(Y(h) / H) * 100}%">${h} h · ${esc(l)}</span>`).join('')}</div>
      <div class="dl" aria-hidden="true">${days.map((x) => `<span><b>${L.DAY_SHORT[L.weekday(x.d.date) - 1]}</b> ${+x.d.date.slice(8)}</span>`).join('')}</div>
    </div>
  </div>
</section>`
}
const sm = { clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), range: (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a))), out: (t) => 1 - (1 - t) ** 3 }
let drivers = [], fitRO = null
function bindStage() {
  drivers = []; fitRO?.disconnect(); bindReel(); bindFit(); bindScrub(); bindDrift()
  let st = $('#wkStage'); if (!st) return
  // le dessin prend la forme exacte de sa boîte (plus haut sur téléphone), sans déformer le trait
  const box = st.querySelector('.svgw'), want = (1000 * box.clientHeight) / Math.max(1, box.clientWidth)
  if (box.clientWidth && Math.abs(want - Number(st.dataset.h)) > 20) { st.outerHTML = stageWeek(stageWeek.w, want); st = $('#wkStage') }
  const pin = st.querySelector('.pin'), legs = [...st.querySelectorAll('.leg')], rider = st.querySelector('.rider'), k = st.querySelector('.k')
  const steps = [...st.querySelectorAll('.steps b')], capT = st.querySelector('.cap-t'), capS = st.querySelector('.cap-s')
  const cum = st.dataset.cum.split(',').map(Number), data = JSON.parse(st.dataset.days), lens = legs.map((l) => l.getTotalLength())
  // 0.00–0.08  le titre s'installe · 0.08–0.86  les 7 jours se dessinent · 0.86–1.00  le total tient
  const WIN = [0.08, 0.86]
  let last = -1, cur = -2
  const stageFn = () => {
    if (!st.isConnected) return
    const r = st.getBoundingClientRect(), t0 = parseFloat(getComputedStyle(pin).top) || 0, span = Math.max(1, r.height - pin.offsetHeight)
    if (r.bottom < 0 || r.top > innerHeight) return
    const p = sm.clamp((t0 - r.top) / span)
    if (Math.abs(p - last) < 0.00005) return
    last = p
    const u = sm.range(p, ...WIN) * legs.length, a = sm.clamp(Math.floor(u), 0, legs.length - 1)
    let head = null
    legs.forEach((l, i) => {
      const e = sm.out(sm.clamp(u - i)); l.style.strokeDashoffset = String(1 - e)
      if (i === a) head = l.getPointAtLength(lens[i] * e)
      steps[i].style.transform = `scaleX(${sm.clamp(u - i)})`
    })
    if (head) rider.style.transform = `translate3d(${head.x / 10}cqw, ${(head.y / Number(st.dataset.h)) * 100}cqh, 0)`
    const e = sm.out(sm.clamp(u - a)), h = cum[a] + (cum[a + 1] - cum[a]) * e
    k.textContent = fmtHM(u >= legs.length ? cum.at(-1) : h)
    st.classList.toggle('over', h > P.base + 0.001)
    const idx = u <= 0.001 ? -1 : a
    if (idx !== cur) { cur = idx; if (idx < 0) { capT.textContent = 'Fais défiler'; capS.textContent = 'La courbe se dessine jour après jour.' } else { capT.textContent = data[idx].t; capS.textContent = data[idx].s } }
  }
  drivers.push(stageFn); stageFn()
}
// les mois qui défilent de côté (onglet Mois)
function reelMonths(list) {
  if (list.length < 2) return ''
  const ms = [...list].reverse()
  const card = (m, i) => {
    const st = m.ecart == null ? ['', 'À comparer'] : m.ecart >= -0.5 ? ['ok', 'Payé'] : ['bad', `Manque ${fmtEur(-m.ecart)}`]
    return `<li class="reel__card"><button class="rc" data-act="toMonth" data-key="${m.key}" aria-label="${esc(`${L.monthLabel(m.key)} : ${fmtHM(m.heures)}, ${fmtEur(m.totalBrut)} dûs`)}">
      <span class="hud">${String(i + 1).padStart(2, '0')} · ${esc(L.monthLabel(m.key))}</span>
      <b class="rc-h tnum">${esc(fmtHM(m.heures))}</b>
      <span class="rc-l"><span>Heures sup</span><b class="tnum">${esc(fmtHM(m.hs))}</b></span>
      <span class="rc-l"><span>Repas</span><b class="tnum">${m.repas}</b></span>
      <span class="rc-l"><span>Dû (brut)</span><b class="tnum">${esc(fmtEur(m.totalBrut))}</b></span>
      <span class="tag ${st[0]}">${esc(st[1])}</span></button></li>` }
  return `<section class="stage reel" id="moReel" style="height:${Math.round(ms.length * 70 + 110)}svh" aria-labelledby="reelTitle">
  <div class="pin">
    <div class="reel__intro">
      <p class="hud"><i class="live"></i>${ms.length} mois suivis</p>
      <h2 id="reelTitle">Tes mois, <em class="serif">côte</em> à côte</h2>
      <p class="reel__count hud" aria-hidden="true"><span class="now">01</span> / ${String(ms.length).padStart(2, '0')} <span class="rbar"><span></span></span></p>
      <p class="sm mut">Touche un mois pour ouvrir son détail.</p>
    </div>
    <ol class="reel__track">${ms.map(card).join('')}</ol>
  </div>
</section>`
}
function bindReel() {
  const st = $('#moReel'); if (!st) return
  const pin = st.querySelector('.pin'), track = st.querySelector('.reel__track'), cards = [...st.querySelectorAll('.reel__card')], bar = st.querySelector(".rbar > span"), now = st.querySelector('.now')
  const FOCUS = innerWidth < 768 ? 0.5 : 0.62
  let last = -1, cur = -1
  const f = () => {
    if (!st.isConnected) return
    const r = st.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return
    const t0 = parseFloat(getComputedStyle(pin).top) || 0, p = sm.clamp((t0 - r.top) / Math.max(1, r.height - pin.offsetHeight))
    if (Math.abs(p - last) < 0.00005) return
    last = p
    const vw = innerWidth, k = sm.range(p, 0.04, 0.96)
    const travel = Math.max(0, track.offsetLeft + track.scrollWidth - cards.at(-1).offsetWidth / 2 - vw * FOCUS)
    track.style.transform = `translate3d(${-k * travel}px,0,0)`
    const rects = cards.map((c) => c.getBoundingClientRect())
    let best = Infinity, near = 0
    rects.forEach((rc, i) => { const off = (rc.left + rc.width / 2 - vw * FOCUS) / vw, a = sm.clamp(Math.abs(off) * 1.6)
      cards[i].style.opacity = String(1 - a * 0.55); cards[i].style.transform = `scale(${1 - a * 0.07})`
      if (Math.abs(off) < best) { best = Math.abs(off); near = i } })
    bar.style.transform = `scaleX(${k})`
    if (near !== cur) { cur = near; now.textContent = String(near + 1).padStart(2, '0'); cards.forEach((c, i) => c.classList.toggle('on', i === near)) }
  }
  drivers.push(f); f()
}
// Analyse : les barres se remplissent au rythme du défilement (et se vident en remontant)
function bindScrub() {
  if (ui.route !== 'analyse' || reduce) return
  const v = $('#view'), vh0 = innerHeight
  // seuls les blocs sous la ligne de flottaison sont pilotés ; ceux déjà visibles poussent avec l'entrée normale
  const groups = [...v.querySelectorAll('.panel')].filter((pn) => pn.getBoundingClientRect().top > vh0 * 0.8).map((pn) => ({ pn, h: [...pn.querySelectorAll('.hbar .tr i')], b: [...pn.querySelectorAll('.bars .col')], last: -1 })).filter((g) => g.h.length || g.b.length)
  groups.forEach((g) => g.pn.classList.add('scrub'))
  const f = () => {
    const vh = innerHeight
    for (const g of groups) {
      if (!g.pn.isConnected) continue
      const r = g.pn.getBoundingClientRect(), k = sm.range(vh - r.top, 0, Math.min(r.height, vh * 0.6))
      if (Math.abs(k - g.last) < 0.001) continue
      g.last = k
      const n = Math.max(g.h.length, g.b.length)
      const at = (i) => sm.out(sm.clamp(k * (1 + n * 0.12) - i * 0.12))
      g.h.forEach((el, i) => { el.style.transform = `scaleX(${at(i)})` })
      g.b.forEach((el, i) => { el.style.transform = `scaleY(${at(i)})`; el.parentElement.style.opacity = String(0.25 + 0.75 * at(i)) })
    }
  }
  drivers.push(f); f()
}
// Preuves : chaque photo glisse doucement dans son cadre au défilement
function bindDrift() {
  if (ui.route !== 'preuves' || reduce) return
  const imgs = [...$('#view').querySelectorAll('.pframe img')]; if (!imgs.length) return
  const last = new Map()
  drivers.push(() => { const vh = innerHeight; for (const im of imgs) { const r = im.parentElement.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) continue; const off = sm.clamp((r.top + r.height / 2) / vh, -0.2, 1.2) - 0.5; if (Math.abs((last.get(im) ?? 9) - off) < 0.001) continue; last.set(im, off); im.style.transform = `translate3d(0,${(off * -36).toFixed(1)}px,0) scale(1.14)` } })
}
// Journées : la carte suit légèrement la souris
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || reduce) return
  const c = e.target.closest?.('.dcard'); const prev = document.querySelector('.dcard[data-tilt]')
  if (prev && prev !== c) { prev.removeAttribute('data-tilt'); prev.style.removeProperty('rotate') }
  if (!c) return
  const r = c.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5
  c.setAttribute('data-tilt', ''); c.style.rotate = `${(-dy).toFixed(3)} ${dx.toFixed(3)} 0 ${(Math.hypot(dx, dy) * 14).toFixed(2)}deg`
  c.style.setProperty('--gx', `${(dx + 0.5) * 100}%`); c.style.setProperty('--gy', `${(dy + 0.5) * 100}%`)
}, { passive: true })
// Calendrier : les cases proches du doigt ou de la souris se soulèvent
addEventListener('pointermove', (e) => {
  if (ui.route !== 'calendrier' || e.pointerType !== 'mouse' || reduce) return
  const cal = $('#view .cal'); if (!cal) return
  const r = cal.getBoundingClientRect(); if (e.clientY < r.top - 80 || e.clientY > r.bottom + 80) { if (cal.dataset.lens) { cal.querySelectorAll('.cell').forEach((c) => c.style.removeProperty('--p')); delete cal.dataset.lens } return }
  cal.dataset.lens = '1'
  const cs = [...cal.querySelectorAll('.cell')], rs = cs.map((c) => c.getBoundingClientRect())
  cs.forEach((c, i) => { const d = Math.hypot(rs[i].left + rs[i].width / 2 - e.clientX, rs[i].top + rs[i].height / 2 - e.clientY); c.style.setProperty('--p', Math.max(0, 1 - d / 220).toFixed(3)) })
}, { passive: true })
// un mot qui tient pile la largeur (mesuré, pas deviné)
function bindFit() {
  const el = $('#view .wordmark'); if (!el) return
  const fit = () => { if (!el.isConnected) return; el.style.fontSize = '100px'; const par = el.parentElement, cs = getComputedStyle(par), av = par.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), nat = el.offsetWidth; if (nat > 0) el.style.fontSize = `${(100 * av) / nat}px` }
  fit(); document.fonts?.ready.then(fit)
  fitRO = new ResizeObserver(fit); fitRO.observe(el.parentElement)
}
// une seule boucle pour la page : Lenis avance, puis la scène lit sa progression
let lenis = null
function startScroll() {
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9, prevent: (n) => !!n.closest?.('dialog, .chat, .cmdlist, .tblw, .scroll, textarea, [data-lenis-prevent]') })
    for (const d of [dlg, $('#cmd')]) new MutationObserver(() => { (dlg.open || $('#cmd').open) ? lenis.stop() : lenis.start() }).observe(d, { attributes: true, attributeFilter: ['open'] })
  }
  const loop = (time) => { lenis?.raf(time); for (const f of drivers) f(); requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
}
// apparitions au défilement (une seule fois par onglet)
let revealIO = null, revealRoute = ''
function watchReveals() {
  const v = $('#view'), els = [...v.querySelectorAll(':scope > section > .panel, :scope > section > .grid > .panel, :scope > .hero > .grid > .panel, :scope > section > .item, :scope > .list > *, :scope > section.list > *, :scope > .grid > .panel')]
  const again = revealRoute === ui.route; revealRoute = ui.route
  els.forEach((el, i) => { el.setAttribute('data-reveal', ''); el.style.setProperty('--i', String(i % 6)); if (again || reduce || !('IntersectionObserver' in window)) el.classList.add('is-in') })
  if (again || reduce || !('IntersectionObserver' in window)) return
  revealIO?.disconnect()
  revealIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target) } }, { rootMargin: '0px 0px -8% 0px' })
  els.forEach((el) => revealIO.observe(el))
  setTimeout(() => els.forEach((el) => el.classList.add('is-in')), 2500)
}
// horloge en direct dans l'en-tête
function tickClock() { const n = new Date(), oc = $('#outroClock'); if (oc) oc.textContent = `Chambéry · ${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; const el = $('#clock'); if (el) el.textContent = `${L.DAY_SHORT[(n.getDay() + 6) % 7]} ${String(n.getDate()).padStart(2, '0')}.${String(n.getMonth() + 1).padStart(2, '0')} · ${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` }
tickClock(); setInterval(tickClock, 15000)

// ---------------------------------------------------------------- résumé du mois qui vient de finir (Aperçu, du 1er au 25, puis tant que la fiche n'est pas notée)
const shH = (h) => `${h < -0.004 ? '−' : h > 0.004 ? '+' : ''}${fmtHM(Math.abs(h))}`
function recapData(key) {
  const m = C.months.find((x) => x.key === key); if (!m || !(m.heures > 0)) return null
  const fr = C.fiche?.rows?.find((r) => r.key === key && !r.enCours) || null
  return { key, m, fr, cpt: P.cptOn && m.cptSolde != null }
}
// repas comptés par la fiche de paie (ligne « 21 repas », sinon montant ÷ prix d'un repas) et jours travaillés du mois civil
function ficheRepas(m) {
  const f = m.entry?.fiche; if (!f) return null
  for (const l of f.lignes || []) { const x = /(\d+)\s*repas/i.exec(l.libelle || ''); if (x) return +x[1] }
  const v = num(f.repas); return v > 0 && P.repas > 0 && Math.abs(v / P.repas - Math.round(v / P.repas)) < 0.02 ? Math.round(v / P.repas) : null
}
const civilDays = (key) => { let n = 0; for (const [date, d] of C.days) if (date.startsWith(key) && d.worked) n++; return n }
function repasHint(m) {
  if (P.repasMode === 'service') return ''
  const n = ficheRepas(m); if (n == null || n === m.repas || n !== civilDays(m.key)) return ''
  return `<div class="zone" style="margin-top:12px"><p class="sm"><b>Ta fiche compte ${n} repas, un par jour travaillé</b> (tu as travaillé ${n} jours en ${esc(L.monthLabel(m.key).split(' ')[0])}). Aurora en compte ${m.repas}, selon tes horaires.</p>
    <div class="row" style="margin-top:8px"><button class="btn sm2 pri" data-act="repasMode" data-v="service">Compter comme ma fiche</button><span class="xs mut">Tu peux revenir en arrière dans Réglages → Repas.</span></div></div>`
}
function recapPanel() {
  const today = L.todayIso(), key = L.addMonths(today.slice(0, 7), -1), r = recapData(key)
  if (!r || prefs.recapHide?.[key]) return ''
  const { m, fr, cpt } = r, done = m.paye != null
  if (+today.slice(8) > 25 && done) return ''
  const rows = [
    [cpt ? (m.cptPaid > 0 ? `Heures sup · ${fmtHM(m.cptPaid)} payées` : 'Heures sup · au compteur') : `Heures sup · ${fmtEur(m.hsBrut)}`, fmtHM(m.hs)],
    ...(cpt ? [['Compteur fin de mois', `${fmtHM(m.cptSolde)} / ${fmtN(P.cptSeuil)} h`]] : []),
    ['Repas', `${m.repas} · ${fmtEur(m.repasBrut)}`],
    ...(m.ferieBrut > 0 ? [['Jours fériés', fmtEur(m.ferieBrut)]] : []),
    ...(m.nuit > 0 ? [['Heures de nuit', fmtHM(m.nuit)]] : []),
    ...(P.ficheOn && fr ? [[fr.fiche != null ? `Repos R · fiche ${shH(fr.fiche)}` : 'Repos R attendu', shH(fr.solde)]] : []),
  ]
  const verdict = !done ? `<p class="sm" style="margin-top:12px">Quand ta fiche de paie de ${esc(L.monthLabel(key).split(' ')[0])} arrive, note ce qu'elle te paie en plus du salaire (heures sup, repas, fériés) : Aurora vérifie que tout y est.</p>`
    : m.ecart >= -0.5 ? `<p class="sm" style="margin-top:12px"><span class="tag ok">Tout est payé</span> La fiche te paie ${esc(fmtEur(m.paye))} en plus du salaire${m.ecart > 0.5 ? `, soit ${esc(fmtEur(m.ecart))} de plus que le calcul d'Aurora` : ', comme prévu'}.</p>`
    : `<p class="sm" style="margin-top:12px"><span class="tag bad">Il manque ${esc(fmtEur(-m.ecart))}</span> La fiche te paie ${esc(fmtEur(m.paye))} au lieu de ${esc(fmtEur(m.totalBrut))}.</p>`
  const rr = fr?.fiche != null && Math.abs(fr.diff) >= 0.05 ? `<p class="xs" style="margin-top:6px">Repos R : la fiche dit ${esc(shH(fr.fiche))}, tes heures donnent ${esc(shH(fr.solde))} (écart ${esc(shH(fr.diff))}).</p>` : ''
  return `<section class="panel" id="recap" style="border-color:var(--cob)"><div class="row between"><p class="label">${icon('cal')} Ton mois en bref</p><button class="btn icon sm2" data-act="recapHide" data-key="${esc(key)}" aria-label="Masquer ce résumé">${icon('x')}</button></div>
    <h2 style="margin-top:6px;text-transform:capitalize">${esc(L.monthLabel(key))}</h2>
    <p class="mid" style="margin-top:6px">${esc(fmtHM(m.heures))}<span class="sm mut" style="font-family:var(--body);font-weight:500"> sur ${m.jours} jour(s)</span></p>
    <p class="sm" style="margin-top:4px">Dû en plus du salaire : <b>${esc(fmtEur(m.totalBrut))}</b> brut, ≈ ${esc(fmtEur(m.totalNet))} net</p>
    <div class="kv" style="margin-top:12px">${rows.map(([k, v]) => `<div class="zone"><p class="xs mut">${esc(k)}</p><p class="val sm">${esc(v)}</p></div>`).join('')}</div>
    ${verdict}${rr}${done ? repasHint(m) : ''}
    <div class="row" style="margin-top:12px">
      ${!done ? `<button class="btn pri" data-act="recapFiche" data-key="${esc(key)}">${icon('doc')}Noter ma fiche de paie</button>` : m.ecart < -0.5 ? `<button class="btn pri" data-act="lettre" data-key="${esc(key)}">${icon('doc')}Lettre de réclamation</button>` : ''}
      <button class="btn" data-act="recapCopy" data-key="${esc(key)}">${icon('copy')}Copier le résumé</button>
    </div>
    <p class="xs mut" style="margin-top:8px">Une semaine compte dans le mois de son dimanche, comme pour les heures sup${P.repasMode === 'service' ? ' (les repas, eux, vont du 1er au dernier jour du mois)' : ''}.</p>
  </section>`
}
function recapText(key) {
  const r = recapData(key); if (!r) return ''
  const { m, fr, cpt } = r
  return [`Résumé de ${L.monthLabel(key)}`,
    `Heures : ${fmtHM(m.heures)} sur ${m.jours} jour(s)`,
    `Heures sup : ${fmtHM(m.hs)}${cpt ? (m.cptPaid > 0 ? ` (${fmtHM(m.cptPaid)} payées)` : ' (au compteur)') : ` (${fmtEur(m.hsBrut)})`}`,
    ...(cpt ? [`Compteur d'heures sup en fin de mois : ${fmtHM(m.cptSolde)}`] : []),
    `Repas : ${m.repas} (${fmtEur(m.repasBrut)})`,
    ...(m.ferieBrut > 0 ? [`Jours fériés : ${fmtEur(m.ferieBrut)}`] : []),
    ...(m.nuit > 0 ? [`Heures de nuit : ${fmtHM(m.nuit)}`] : []),
    `Dû en plus du salaire : ${fmtEur(m.totalBrut)} brut`,
    ...(P.ficheOn && fr ? [`Repos R calculé : ${shH(fr.solde)}${fr.fiche != null ? ` (fiche : ${shH(fr.fiche)})` : ''}`] : []),
    ...(m.paye != null ? [`Fiche de paie : ${fmtEur(m.paye)} payés${m.ecart < -0.5 ? `, il manque ${fmtEur(-m.ecart)}` : m.ecart > 0.5 ? `, ${fmtEur(m.ecart)} de plus que le calcul` : ', conforme'}`] : []),
  ].join('\n')
}

function soloWelcome() {
  if (!standalone() || Object.keys(S.days).length) return ''
  return `<section class="panel" style="border-color:var(--cob)"><h2>Bienvenue sur ta version sans Claude</h2><p class="sm" style="margin-top:6px">Tes données restent dans ce navigateur. Pour retrouver ton suivi, importe la sauvegarde téléchargée depuis la version Claude (Réglages → Télécharger une sauvegarde).</p><div class="row" style="margin-top:12px"><button class="btn pri" data-act="restore">${icon('down')}Importer ma sauvegarde</button><a class="btn" href="#reglages">${icon('sync')}Connecter la synchro iPhone ↔ Mac</a></div><p class="xs mut" style="margin-top:10px">Sur iPhone, l'appli de l'écran d'accueil garde ses données à part de Safari : importe ou connecte la synchro depuis l'appli elle-même.</p></section>`
}
function vApercu() {
  const today = L.todayIso(), w = getWeek(L.mondayOf(today)), ps = punchState()
  const month = C.months.find((m) => m.key === today.slice(0, 7))
  const year = L.computeYear(C, P, today)
  const recent = C.weeks.filter((x) => x.heures > 0).slice(-10)
  const maxH = Math.max(P.maxSem, ...recent.map((x) => x.heures))
  const alerts = C.weeks.flatMap((x) => x.alerts.map((a) => ({ w: x.lundi, a }))).slice(-6).reverse()
  const gw = goalW()
  const proj = w.hasPlan && Math.abs(w.projection - w.heures) > 0.01
  const lastPaid = [...C.months].reverse().find((m) => m.paye != null)
  const todo = checks()
  return `
  ${soloWelcome()}
  ${recapPanel()}
  ${stageWeek(w)}
  <section class="hero">
    <div class="grid" style="align-content:start">
    <div class="panel">
      <div class="row between"><p class="label">Cette semaine · du ${L.fmtDate(w.lundi)} au ${L.fmtDate(w.dimanche)}</p>${tierTag(w.palier)}</div>
      <div class="wtop">${ring(w.heures)}<div><div class="big">${esc(fmtHM(w.heures))}</div>
        <p class="mut" style="margin-top:10px">${esc(w.next || 'Aucune heure pour l’instant')}${w.override ? ' · total saisi à la semaine' : ''}</p></div></div>
      ${gauge(w.heures)}
      ${proj ? `<p class="sm" style="margin-top:10px">Avec ton planning : <b>${esc(fmtHM(w.projection))}</b> · ${esc(L.palierLabel(w.projHS.palier, P))} · ${esc(fmtEur(w.projHS.brut))} d'heures sup attendues</p>` : ''}
      ${gw ? `<p class="sm" style="margin-top:6px">Objectif ${esc(fmtN(gw))} h : <b>${Math.round((w.heures / gw) * 100)} %</b>${w.heures < gw ? ` · encore ${esc(fmtHM(gw - w.heures))}` : ' · atteint'}</p>` : ''}
    </div>
    <div class="panel">
      <h2>Jour par jour</h2>
      <div class="week">${w.days.map(dayRow).join('')}</div>${axis()}
      <div class="legend" style="margin-top:10px"><span><i class="dot"></i>pointé</span><span><i class="dot" style="background:repeating-linear-gradient(135deg,var(--ink) 0 2px,transparent 2px 4px)"></i>prévu</span><span><i class="dot" style="background:var(--mRepas)"></i>repas compté</span><span><i class="dot" style="background:color-mix(in oklab,var(--mNuit) 45%,transparent)"></i>heures de nuit</span><span><span class="mk mk-fer dot1">${icon('star')}</span>jour férié</span><span><span class="mk mk-bad dot1">${icon('warn')}</span>alerte</span></div>
    </div>
    </div>
    <div class="grid" style="align-content:start">
      <div class="panel today">
        <p class="label">Aujourd'hui · ${esc(L.fmtDateLong(today))}</p>
        <div class="state">
          ${ps.state === 'on' ? `<p class="sm"><span class="pulse"></span>En service depuis ${esc(ps.e.arr)}</p><div class="timer" id="liveTimer">${esc(fmtHM(ps.elapsed))}</div>`
          : ps.state === 'done' ? `<p class="sm mut">${esc(ps.e.arr)} → ${esc(ps.e.dep)}</p><div class="timer">${esc(fmtHM(ps.day.heures))}</div>`
          : `<p class="sm mut">Pas encore pointé aujourd'hui</p><div class="timer dim">0 h 00</div>`}
        </div>
        ${ps.day.worked ? `<div class="chips" style="margin-top:12px">${ps.day.ferie ? mkFer(ps.day.ferie, 1) : ''}${ps.day.repas ? mkRepas(ps.day.repas, mealWhen(ps.day), 1) : ''}${ps.day.pause ? `<span class="tag">pause ${ps.day.pause} min retirée</span>` : ''}${ps.day.nuit ? mkNuit(ps.day.nuit, 1) : ''}${ps.day.alerts.map((a) => mkBad(a, 1)).join('')}</div>` : ''}
        <div class="row" style="margin-top:16px"><button class="btn pri" data-act="punch" type="button">${icon('clock')}${ps.state === 'idle' ? "Pointer l'arrivée" : ps.state === 'on' ? 'Pointer le départ' : 'Modifier la journée'}</button><button class="btn" data-act="day" data-date="${ps.date}" type="button">Saisir à la main</button></div>
      </div>
      ${forecastPanel(true)}
      ${cptPanel(false)}
      ${fichePanel(false)}
      <div class="panel">
        <p class="label">Ce que la semaine rapporte (brut)</p>
        <div class="money">
          <div class="zone"><p class="xs mut">Heures sup${w.inCpt ? ' payées' : ''}</p><p class="val">${esc(fmtEur(w.brut))}</p><p class="xs mut">${w.inCpt && w.hs > 0 ? `${esc(fmtHM(w.hs))} → compteur` : esc(fmtHM(w.hs))}</p></div>
          <div class="zone"><p class="xs mut">Repas</p><p class="val">${esc(fmtEur(w.repasBrut))}</p><p class="xs mut">${w.repas} repas</p></div>
          <div class="zone"><p class="xs mut">Total brut</p><p class="val">${esc(fmtEur(w.totalBrut))}</p><p class="xs mut">≈ ${esc(fmtEur(w.totalNet))} net</p></div>
          <div class="zone"><p class="xs mut">${prefs.tips ? 'Pourboires' : 'Heures de nuit'}</p><p class="val">${prefs.tips ? esc(fmtEur(w.tips)) : esc(fmtHM(w.nuit))}</p><p class="xs mut">${w.jours} jour(s) travaillé(s)</p></div>
        </div>
      </div>
    </div>
  </section>
  <section class="grid g4">
    <div class="panel"><p class="label">Dû ce mois-ci</p><p class="mid" style="margin-top:8px">${esc(fmtEur(month?.totalBrut || 0))}</p><p class="xs mut" style="margin-top:6px">${month ? `${esc(fmtHM(month.hs))} d'heures sup · ${month.repas} repas` : 'Rien encore ce mois-ci'}</p>${goalM() ? `<div class="gauge" style="height:8px;margin-top:10px"><i style="left:0;width:${clamp(((month?.totalBrut || 0) / goalM()) * 100, 0, 100)}%;background:var(--cob)"></i></div><p class="xs mut" style="margin-top:6px">Objectif ${esc(fmtEur(goalM()))}</p>` : ''}</div>
    <div class="panel"><p class="label">Heures sup ${year.year} · contingent HCR</p><p class="mid" style="margin-top:8px">${esc(fmtHM(year.hs))}</p><div class="gauge" style="height:8px;margin-top:10px"><i style="left:0;width:${year.contingentPct * 100}%;background:${year.contingentPct > 0.9 ? 'var(--t3)' : year.contingentPct > 0.75 ? 'var(--t2)' : 'var(--cob)'}"></i></div><p class="xs mut" style="margin-top:6px">sur ${year.contingent} h · ${year.hs >= year.contingent ? 'contingent dépassé : repos compensateur dû' : `reste ${esc(fmtHM(year.contingent - year.hs))}`} · ${esc(fmtEur(year.hsBrut))} brut</p></div>
    <div class="panel"><p class="label">Sans impôt (plafond ${esc(fmtEur(P.plafondExo))})</p><p class="mid" style="margin-top:8px">${fmtN(Math.round(year.plafondPct * 1000) / 10)} %</p><div class="gauge" style="height:8px;margin-top:10px"><i style="left:0;width:${year.plafondPct * 100}%;background:var(--cob)"></i></div></div>
    <div class="panel"><p class="label">Congés payés restants</p><p class="mid" style="margin-top:8px">${fmtN(year.cpReste)} j</p><p class="xs mut" style="margin-top:6px">${fmtN(year.cpAcquis)} acquis · ${year.cpPris} pris, estimation</p></div>
  </section>
  <section class="grid g2">
    <div class="panel">
      <div class="row between"><h2>Heures par semaine</h2><div class="legend"><span><i class="dot"></i>jusqu'à ${P.base} h</span><span><i class="dot" style="background:var(--t1)"></i>+${Math.round(P.r1 * 100)} %</span><span><i class="dot" style="background:var(--t2)"></i>+${Math.round(P.r2 * 100)} %</span><span><i class="dot" style="background:var(--t3)"></i>+${Math.round(P.r3 * 100)} %</span></div></div>
      ${recent.length ? bars(recent.map((x) => ({ key: x.lundi, value: x.heures, top: fmtN(Math.round(x.heures)), label: L.fmtDate(x.lundi), aria: `Semaine du ${L.fmtDate(x.lundi)} : ${fmtHM(x.heures)}`, parts: [[Math.min(x.heures, P.base), TIER[0]], [x.h1, TIER[1]], [x.h2, TIER[2]], [x.h3, TIER[3]]] })), maxH, 'week') : '<div class="empty" style="margin-top:16px">Tes semaines apparaîtront ici dès ta première journée.</div>'}
    </div>
    <div class="panel">
      <div class="row between"><h2>À vérifier</h2><span class="tag ${todo.length ? 't2' : 'ok'}">${todo.length ? `${todo.length} point(s)` : 'tout est à jour'}</span></div>
      ${checksHtml(todo)}
      <div class="row between" style="margin-top:18px"><h2>Alertes légales</h2><span class="tag ${alerts.length ? 'bad' : 'ok'}">${alerts.length ? `${alerts.length} récentes` : 'aucune'}</span></div>
      <div class="list" style="margin-top:14px">${alerts.length ? alerts.map((x) => `<div class="zone sm"><span class="mut">Semaine du ${L.fmtDate(x.w)}</span><br>${esc(x.a)}</div>`).join('') : `<p class="mut">Rien à signaler : pas de semaine au-dessus de ${P.maxSem} h, pas de journée de plus de ${fmtN(P.maxJour)} h, repos respectés.</p>`}</div>
      <div class="grid g2" style="margin-top:14px">
        <div class="zone"><p class="xs mut">Semaine la plus chargée</p><p class="val">${esc(fmtHM(C.totals.maxWeek))}</p></div>
        <div class="zone"><p class="xs mut">Dernière fiche de paie</p><p class="val">${lastPaid ? (lastPaid.ecart >= -0.5 ? 'Tout est payé' : `Il manque ${esc(fmtEur(-lastPaid.ecart))}`) : 'Pas encore comparée'}</p><p class="xs mut">${lastPaid ? esc(L.monthLabel(lastPaid.key)) : ''}</p></div>
      </div>
    </div>
  </section>
  <section class="outro" aria-label="Résumé de l'année">
    <div class="readouts hud">
      <span>${esc(String(year.year))} · <b>${esc(fmtHM(year.hs))}</b> d'heures sup</span>
      <span>contingent <b>${Math.round(year.contingentPct * 100)} %</b> de ${year.contingent} h</span>
      <span>${esc(fmtEur(year.hsBrut))} brut</span>
      <span id="outroClock" aria-hidden="true"></span>
    </div>
    <span class="wordmark" aria-hidden="true">suivis heure</span>
  </section>`
}

function seniority(iso) {
  const t = L.todayIso(); let m = (+t.slice(0, 4) - +iso.slice(0, 4)) * 12 + (+t.slice(5, 7) - +iso.slice(5, 7)); if (+t.slice(8) < +iso.slice(8)) m--
  if (m < 0) return 'pas encore commencée'
  const y = Math.floor(m / 12), r = m % 12
  return [y ? `${y} an${y > 1 ? 's' : ''}` : '', r ? `${r} mois` : '', !y && !r ? "moins d'un mois" : ''].filter(Boolean).join(' et ') + (y < 1 ? " · jours fériés HCR à partir d'1 an" : '')
}
function cptPanel(full) {
  const k = C.cpt; if (!k) return ''
  const deb = `${+k.debut.slice(8, 10) === 1 ? '1er' : +k.debut.slice(8, 10)} ${L.MONTHS[+k.debut.slice(5, 7) - 1]}`
  const over = k.solde >= k.seuil
  const months = C.months.filter((m) => m.cptSolde != null && (m.cptIn > 0 || m.cptPaid > 0 || m.cptOut > 0))
  const top = Math.max(k.seuil * 1.25, k.solde)
  return `<div class="panel cpt" id="cpt"><div class="row between"><p class="label">${icon('bank')} Compteur d'heures sup</p><span class="tag">depuis le ${esc(deb)}</span></div>
    <p class="mid" style="margin-top:8px">${esc(fmtHM(k.solde))}<span class="sm mut" style="font-family:var(--body);font-weight:500"> / ${esc(fmtN(k.seuil))} h</span></p>
    <div class="cbar" role="img" aria-label="${esc(fmtHM(k.solde))} sur ${esc(fmtN(k.seuil))} h"><i style="width:${(Math.min(k.solde, top) / top) * 100}%"></i><b style="left:${(k.seuil / top) * 100}%"><span>${esc(fmtN(k.seuil))} h · paiement</span></b></div>
    <p class="sm" style="margin-top:10px">${over ? `<b>Le seuil est atteint</b> : ${k.mode === 'tout' ? 'tout le compteur est payé' : `ce qui dépasse ${esc(fmtN(k.seuil))} h est payé`} sur la fiche du mois.` : `Encore <b>${esc(fmtHM(k.reste))}</b> d'heures sup avant le premier paiement.`} ${k.mode === 'tout' ? `Quand il dépasse ${esc(fmtN(k.seuil))} h, tout le compteur est payé et il repart de 0.` : `Au-delà de ${esc(fmtN(k.seuil))} h, seules les heures en plus sont payées.`}</p>
    <p class="xs mut" style="margin-top:6px">Valeur des heures en attente : <b style="color:var(--ink)">${esc(fmtEur(k.valeur))}</b> brut (majorations comprises)${k.totalPaid > 0 ? ` · déjà payé : ${esc(fmtHM(k.totalPaid))}` : ''}${k.totalOut > 0 ? ` · retiré en récupération : ${esc(fmtHM(k.totalOut))}` : ''}</p>
    ${full && months.length ? `<div class="kv" style="margin-top:12px">${months.map((m) => `<div class="zone"><p class="xs mut" style="text-transform:capitalize">${esc(L.monthLabel(m.key))}</p><p class="val">+${esc(fmtHM(m.cptIn))}</p><p class="xs mut">${m.cptPaid > 0 ? `${esc(fmtHM(m.cptPaid))} payées · ` : ''}${m.cptOut > 0 ? `−${esc(fmtHM(m.cptOut))} récup · ` : ''}solde ${esc(fmtHM(m.cptSolde))}</p></div>`).join('')}</div>` : ''}
    ${full ? `<p class="xs mut" style="margin-top:8px">Les heures sup d'avant le ${esc(deb)} ont été payées : elles ne comptent pas. Tu peux changer le seuil et la règle dans Réglages.</p>` : ''}
  </div>`
}
function fichePanel(full) {
  const f = C.fiche; if (!f || !f.rows.length) return ''
  const fp = CP?.fiche, planOf = (k) => fp?.rows.find((x) => x.key === k)
  const neg = f.solde < 0, sh = (h) => `${h < 0 ? '−' : h > 0 ? '+' : ''}${fmtHM(Math.abs(h))}`
  return `<div class="panel cpt" id="cptFiche"><div class="row between"><p class="label">${icon('doc')} Compteur façon fiche de paie (Repos R)</p><span class="tag t0">en plus</span></div>
    <p class="mid" style="margin-top:8px;color:${neg ? 'var(--mBad)' : 'var(--ink)'}">${esc(sh(f.solde))}</p>
    <p class="xs mut" style="margin-top:2px">${f.last ? `fin ${esc(L.monthLabel(f.last.key))}${f.last.fiche != null ? ` · la fiche dit ${esc(sh(f.last.fiche))}` : ''}` : ''}${f.cur && f.cur !== f.last ? ` · ${esc(L.monthLabel(f.cur.key))} en cours${planOf(f.cur.key) ? `, avec ton planning jusqu'à la fin du mois : ${esc(sh(planOf(f.cur.key).solde))}` : ` : ${esc(sh(f.cur.solde))}`}` : ''}</p>
    <p class="sm" style="margin-top:6px">Calculé comme ton employeur : chaque mois, <b>heures faites du 1er au dernier jour − ${esc(fmtHM(f.contrat))} payées</b>. Les jours de récup comptent 0. ${neg ? 'En négatif, ils considèrent que tu leur dois ces heures.' : ''}</p>
    ${full ? `<div class="list" style="margin-top:12px">${f.rows.map((r) => `<div class="zone sm"><div class="row between"><span><b style="text-transform:capitalize">${esc(L.monthLabel(r.key))}</b>${r.enCours ? ' <span class="tag">en cours</span>' : ''}</span><span class="tnum"><b>${esc(sh(r.solde))}</b></span></div>
      <p class="xs mut" style="margin-top:4px">${esc(fmtHM(r.heures))} faites${r.enCours ? ' pour l’instant' : ''} − ${esc(fmtHM(r.contrat))} = ${esc(sh(r.ecart))}${r.recup ? ` · ${r.recup} jour(s) de récup` : ''}</p>
      ${r.enCours && planOf(r.key) && Math.abs(planOf(r.key).heures - r.heures) > 0.01 ? `<p class="xs" style="margin-top:4px">Avec les jours prévus au planning jusqu'à la fin du mois : <b>${esc(fmtHM(planOf(r.key).heures))}</b>, soit <b>${esc(sh(planOf(r.key).ecart))}</b> ce mois-ci et un compteur à <b>${esc(sh(planOf(r.key).solde))}</b>.</p>` : ''}
      ${r.enCours ? '' : `<div class="row" style="margin-top:8px;align-items:flex-end">${field(`rr-${r.key}`, 'Repos R écrit sur la fiche', r.fiche != null ? show(r.fiche) : '', 'h', 'placeholder="-8,88" inputmode="decimal"')}<button class="btn" data-act="saveRR" data-key="${r.key}">Enregistrer</button></div>
      ${r.fiche != null ? `<p class="xs" style="margin-top:6px">${Math.abs(r.diff) < 0.05 ? '<span class="tag ok">Pareil que la fiche</span>' : `Écart avec la fiche : <b>${esc(sh(r.diff))}</b> · ${r.diff < 0 ? 'la fiche te compte moins d’heures que tes pointages : demande le détail' : 'la fiche te compte plus d’heures que tes pointages'}`}</p>` : ''}`}</div>`).join('')}</div>
    <p class="xs mut" style="margin-top:8px">Ce compteur ne remplace pas l'autre : il sert à vérifier le « Repos R » de ta fiche. Tu peux le cacher dans Réglages.</p>` : ''}
  </div>`
}
function forecastPanel(compact) {
  const f = L.forecastMonth(C, CP, curMonthKey(), P); if (!f) return ''
  const fer = f.m.feries
  return `<div class="panel" id="forecast"><div class="row between"><p class="label">Paie prévue · ${esc(L.monthLabel(f.key))}</p><span class="tag t0">estimation</span></div>
    <p class="mid" style="margin-top:8px">${esc(fmtEur(f.brut))}<span class="sm mut" style="font-family:var(--body);font-weight:500"> brut</span></p>
    <p class="sm" style="margin-top:4px">≈ <b>${esc(fmtEur(f.net))}</b> net</p>
    <div class="kv" style="margin-top:12px">${[['Salaire de base', fmtEur(f.baseBrut)], ['Heures sup', f.m.cptSolde != null ? `${fmtEur(f.m.hsBrut)} · ${f.m.cptPaid > 0 ? `${fmtHM(f.m.cptPaid)} payées` : `${fmtHM(f.m.hs)} au compteur`}` : `${fmtEur(f.m.hsBrut)} · ${fmtHM(f.m.hs)}`], ['Repas', `${fmtEur(f.m.repasBrut)} · ${f.m.repas}`], ...(f.m.ferieBrut ? [['1er mai', fmtEur(f.m.ferieBrut)]] : [])].map(([k, v]) => `<div class="zone"><p class="xs mut">${esc(k)}</p><p class="val sm">${esc(v)}</p></div>`).join('')}</div>
    <p class="xs mut" style="margin-top:10px">${esc(fmtHM(f.real?.heures || 0))} déjà faites${f.restantH > 0.01 ? ` + ${esc(fmtHM(f.restantH))} prévues au planning` : ''} · ${esc(fmtHM(f.m.heures))} sur le mois.${f.sansPlan.length ? ` Rien de saisi pour ${f.sansPlan.length > 1 ? 'les semaines du' : 'la semaine du'} ${f.sansPlan.map(L.fmtDate).join(', ')} : ajoute tes heures ou ton planning pour une estimation juste.` : ''}</p>
    ${fer.length ? `<div class="list" style="margin-top:10px">${fer.map((d) => `<p class="xs">${mkFer(d.ferie)} ${esc(d.ferieInfo)}</p>`).join('')}</div>` : ''}
    ${compact ? '' : `<p class="xs mut" style="margin-top:8px">Base ${esc(fmtN(P.base))} h × 52 / 12 au taux de ${esc(fmtEur(P.taux))}. Le net dépend de tes cotisations exactes : compare avec ta fiche.</p>`}
  </div>`
}

function checks() {
  const today = L.todayIso(), out = []
  for (const [d, e] of Object.entries(S.days)) {
    if (d >= today) continue
    if (e.arr && !e.dep) out.push({ d, k: 'open', t: `${cap1(L.fmtDateLong(d))} : arrivée à ${e.arr} sans départ` })
    else if (!e.arr && e.planArr && e.planDep && !e.type) out.push({ d, k: 'plan', t: `${cap1(L.fmtDateLong(d))} : prévu ${e.planArr} → ${e.planDep}, pas pointé` })
  }
  for (const d of C.days.values()) if (d.ferie && d.worked && (d.ferieBrut > 0 || d.ferieRecup)) {
    const m = C.months.find((x) => x.weeks.some((w) => w.days.includes(d)))
    if (!m || m.paye == null) out.push({ d: d.date, k: 'ferie', key: m?.key, t: d.ferieInfo })
  }
  const nextMon = L.addDays(L.mondayOf(today), 7)
  if (L.weekday(today) >= 5 && !Array.from({ length: 7 }, (_, i) => S.days[L.addDays(nextMon, i)]).some((e) => e && (e.planArr || e.arr || e.type)))
    out.push({ d: '9999', k: 'nextplan', t: `Planning de la semaine du ${L.fmtDate(nextMon)} pas encore ajouté` })
  const cur = today.slice(0, 7)
  for (const m of C.months) if (m.key < cur && m.heures > 0 && m.paye == null) out.push({ d: `${m.key}-99`, k: 'pay', key: m.key, t: `Fiche de paie de ${L.monthLabel(m.key)} pas encore comparée` })
  return out.sort((a, b) => (a.d < b.d ? 1 : -1))
}

function checksHtml(todo) {
  if (!todo.length) return '<p class="mut sm" style="margin-top:12px">Aucune journée incomplète, aucun planning oublié, fiches de paie comparées.</p>'
  const plans = todo.filter((x) => x.k === 'plan'), shown = ui.allChecks ? todo : todo.slice(0, 5)
  const btns = (x) => x.k === 'plan'
    ? `<button class="btn sm2" data-act="chkDone" data-date="${esc(x.d)}">Pointé comme prévu</button><button class="btn sm2" data-act="chkRepos" data-date="${esc(x.d)}">Repos</button><button class="btn sm2 icon" data-act="day" data-date="${esc(x.d)}" aria-label="Modifier">${icon('edit')}</button>`
    : x.k === 'open' ? `<button class="btn sm2" data-act="day" data-date="${esc(x.d)}">Ajouter le départ</button>`
    : x.k === 'nextplan' ? (standalone() ? `<button class="btn sm2 pri" data-act="planNext" data-date="${esc(L.addDays(L.mondayOf(L.todayIso()), 7))}">Saisir le planning</button><button class="btn sm2" data-act="icsImport">${icon('cal')}Fichier .ics</button>` : `<button class="btn sm2 pri" data-act="photo">${icon('cam')}Photo du planning</button>`)
    : x.k === 'ferie' ? `<button class="btn sm2" data-act="day" data-date="${esc(x.d)}">Voir la journée</button>`
    : `<button class="btn sm2" data-act="photo">Photo de la fiche</button><button class="btn sm2" data-act="goMois">Saisir le montant</button>`
  return `<div class="list" style="margin-top:12px">${shown.map((x) => `<div class="check-item"><i class="dot" style="background:${x.k === 'nextplan' ? 'var(--cob)' : x.k === 'ferie' ? 'var(--mFer)' : 'var(--t2)'}"></i><span class="sm" style="flex:1;min-width:12em">${esc(x.t)}</span><span class="row" style="gap:6px">${btns(x)}</span></div>`).join('')}</div>
    <div class="row" style="margin-top:10px">${plans.length > 1 ? `<button class="btn pri sm2" data-act="chkAllDone">Tout pointer comme prévu (${plans.length})</button>` : ''}${todo.length > 5 ? `<button class="btn sm2" data-act="chkMore">${ui.allChecks ? 'Voir moins' : `Voir les ${todo.length}`}</button>` : ''}</div>`
}
async function resolvePlans(dates, how) {
  const before = dates.map((d) => [d, S.days[d] ? { ...S.days[d] } : null])
  try {
    for (const [d, e] of before) await store.saveDay(d, how === 'repos' ? { ...e, type: 'Repos' } : { ...e, arr: e.planArr, dep: e.planDep })
    toast(dates.length > 1 ? `${dates.length} journées pointées comme prévu` : how === 'repos' ? 'Marqué en repos' : 'Pointé comme prévu', 'Annuler', async () => { for (const [d, e] of before) await store.saveDay(d, e).catch(() => {}) })
  } catch (x) { toast(failMsg(x)) }
}

// ---------------------------------------------------------------- Journées
function dayCard(d) {
  const today = d.date === L.todayIso()
  const tags = []
  if (d.worked) {
    if (d.repas) tags.push(mkRepas(d.repas))
    if (d.nuit) tags.push(mkNuit(d.nuit))
    if (d.tips && prefs.tips) tags.push(`<span class="tag">${esc(fmtEur(d.tips))}</span>`)
    if (d.alerts.length) tags.push(mk('mk-bad', 'warn', 'alerte', d.alerts.join(' · ')))
  } else if (d.plan) tags.push('<span class="tag">à pointer</span>')
  if (d.ferie) tags.unshift(mkFer(d.ferie))
  if (d.entry.rem) tags.push('<span class="tag">note</span>')
  return `<button class="dcard ${d.alerts.length ? 'isBad' : ''} ${d.ferie ? 'isFer' : ''} ${today ? 'today' : ''} ${!d.worked && d.plan ? 'plan' : ''}" data-act="day" data-date="${d.date}" type="button">
    <span class="row between"><b style="text-transform:capitalize">${esc(L.dayName(d.date))}</b><span class="xs mut tnum">${L.fmtDate(d.date)}</span></span>
    ${d.worked ? `<span class="mid">${esc(fmtHM(d.heures))}</span><span class="sm mut tnum">${esc(d.entry.arr)} → ${esc(d.entry.dep)}</span>`
      : d.plan ? `<span class="mid mut">${esc(fmtHM(d.plan.heures))}</span><span class="sm mut tnum">prévu ${esc(d.entry.planArr)} → ${esc(d.entry.planDep)}</span>`
      : `<span class="sm mut" style="margin-top:6px">${d.entry.type ? esc(d.entry.type) : '+ Ajouter'}</span>`}
    ${(() => { const h = d.worked ? d.heures : d.plan ? d.plan.heures : 0; return h ? `<span class="dbar ${h > 10 ? 'hot' : ''} ${d.worked ? '' : 'pl'}" aria-hidden="true"><i style="--k:${Math.min(1, h / 12).toFixed(3)}"></i></span>` : '' })()}
    ${tags.length ? `<span class="tags">${tags.join('')}</span>` : ''}</button>`
}
function vJours() {
  const w = getWeek(ui.weekOf), thisMon = L.mondayOf(L.todayIso())
  const q = ui.q.trim().toLowerCase()
  const found = q ? Object.entries(S.days).filter(([d, e]) => `${d} ${L.dayName(d)} ${e.rem || ''} ${e.type || ''} ${e.arr || ''} ${e.dep || ''}`.toLowerCase().includes(q)).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 40) : []
  return `
  <div class="head"><div><h1>Journées</h1><p class="mut">Semaine du ${L.fmtDate(w.lundi)} au ${L.fmtDate(w.dimanche)}${w.lundi === thisMon ? ' · cette semaine' : ''}</p></div>
    <div class="row"><button class="btn icon" data-act="wk" data-n="-1" aria-label="Semaine précédente">${icon('left')}</button>${w.lundi !== thisMon ? '<button class="btn" data-act="wk" data-n="0">Cette semaine</button>' : ''}<button class="btn icon" data-act="wk" data-n="1" aria-label="Semaine suivante">${icon('right')}</button></div></div>
  <section class="row" style="margin-bottom:14px">
    <label class="in" style="flex:1 1 240px"><span style="padding:0 0 0 12px">${icon('search')}</span><input id="q" type="search" placeholder="Chercher une note, une date, un horaire" value="${esc(ui.q)}" aria-label="Chercher dans les journées"></label>
    <button class="btn needs-claude" data-act="import">${icon('cam')}Ajouter une photo</button>
    <button class="btn" data-act="copyPrev">${icon('copy')}Reprendre le planning précédent</button>
  </section>
  ${q ? `<section class="panel"><h3>${found.length} résultat(s)</h3><div class="list" style="margin-top:12px">${found.map(([d, e]) => `<button class="btn" style="justify-content:flex-start;height:auto;padding:10px 14px;text-align:left" data-act="day" data-date="${esc(d)}"><b style="text-transform:capitalize">${esc(L.fmtDateLong(d))}</b>&nbsp;<span class="mut sm">${esc([e.arr && e.dep ? `${e.arr} → ${e.dep}` : '', e.type, e.rem].filter(Boolean).join(' · '))}</span></button>`).join('') || '<p class="mut">Aucune journée ne correspond.</p>'}</div></section>` : ''}
  <section class="row" style="margin-bottom:12px">${tierTag(w.palier)}<span class="tag">${esc(fmtHM(w.heures))}${w.override ? ' (total saisi)' : ''}</span>${w.repas ? mkRepas(w.repas) : ''}${w.nuit ? mkNuit(w.nuit) : ''}${w.days.some((d) => d.ferie) ? mkFer(w.days.filter((d) => d.ferie).map((d) => d.ferie).join(', ')) : ''}${w.alerts.length ? mk('mk-bad', 'warn', 'alerte', w.alerts.join(' · ')) : ''}${w.totalBrut ? `<span class="tag">${esc(fmtEur(w.totalBrut))} brut</span>` : ''}</section>
  ${w.override ? `<p class="sm" style="margin-bottom:12px;color:var(--t2)">Cette semaine utilise le total saisi (${esc(fmtHM(w.heures))}) au lieu du détail jour par jour (${esc(fmtHM(w.heuresAuto))}). Change-le dans Semaines.</p>` : ''}
  <section class="row" style="margin-bottom:12px"><div class="chips" role="group" aria-label="Affichage"><button class="chip" data-act="view" data-v="cards" aria-pressed="${!ui.quick}">Cartes</button><button class="chip" data-act="view" data-v="quick" aria-pressed="${ui.quick === 'quick'}">Saisie rapide</button><button class="chip" data-act="view" data-v="plan" aria-pressed="${ui.quick === 'plan'}">Planning prévu</button></div></section>
  ${ui.quick === 'plan' ? planTable(w) : ui.quick ? quickTable(w) : `<section class="days ${reduce ? '' : 'deal'}" data-dir="${ui.wkDir || 0}">${w.days.map((d, i) => dayCard(d).replace('<button class="dcard', `<button style="--n:${i}" class="dcard`)).join('')}</section>`}`
}
function quickTable(w) {
  return `<section class="panel"><div class="tblw"><table class="tbl stack"><thead><tr><th>Jour</th><th>Arrivée</th><th>Départ</th><th>Type</th><th class="n">Heures</th><th class="n">Repas</th></tr></thead><tbody>
    ${w.days.map((d) => `<tr><td class="full"><b style="text-transform:capitalize">${esc(L.dayName(d.date))}</b> <span class="mut sm">${L.fmtDate(d.date)}</span>${d.plan && !d.worked ? ` <span class="xs mut">prévu ${esc(d.entry.planArr)} → ${esc(d.entry.planDep)}</span>` : ''}</td>
      <td><span class="in"><input id="qa-${d.date}" value="${esc(d.entry.arr || '')}" placeholder="${esc(d.entry.planArr || 'arrivée')}" aria-label="Arrivée ${esc(L.dayName(d.date))}" autocomplete="off"></span></td>
      <td><span class="in"><input id="qd-${d.date}" value="${esc(d.entry.dep || '')}" placeholder="${esc(d.entry.planDep || 'départ')}" aria-label="Départ ${esc(L.dayName(d.date))}" autocomplete="off"></span></td>
      <td><span class="in"><select id="qt-${d.date}" aria-label="Type ${esc(L.dayName(d.date))}">${L.DAY_TYPES.map((t) => `<option ${(d.entry.type || 'Travail') === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></span></td>
      <td class="n" data-l="Heures" id="qh-${d.date}">${d.worked ? esc(fmtHM(d.heures)) : '—'}</td><td class="n" data-l="Repas" id="qr-${d.date}">${d.worked ? d.repas : '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="row between" style="margin-top:14px"><p class="sm mut" id="qTot">Total : <b style="color:var(--ink)">${esc(fmtHM(w.heuresAuto))}</b></p><div class="row"><button class="btn" data-act="quickFill">Remplir avec le planning</button><button class="btn pri" data-act="quickSave">Enregistrer la semaine</button></div></div></section>`
}
// ---------------------------------------------------------------- saisie du planning prévu de la semaine (sans photo)
function planTable(w) {
  return `<section class="panel"><p class="sm mut">Tape les horaires prévus de ton planning Skello : 14h, 14h30 ou 1430. Laisse vide les jours de repos. Rien n'est pointé à ta place.</p>
    <div class="tblw" style="margin-top:12px"><table class="tbl stack"><thead><tr><th>Jour</th><th>Arrivée prévue</th><th>Départ prévu</th><th class="n">Prévu</th></tr></thead><tbody>
    ${w.days.map((d) => `<tr><td class="full"><b style="text-transform:capitalize">${esc(L.dayName(d.date))}</b> <span class="mut sm">${L.fmtDate(d.date)}</span>${d.worked ? ` <span class="xs mut">pointé ${esc(d.entry.arr)} → ${esc(d.entry.dep)}</span>` : d.off ? ` <span class="xs mut">${esc(d.entry.type)}</span>` : ''}</td>
      <td><span class="in"><input id="pa-${d.date}" value="${esc(d.entry.planArr || '')}" placeholder="arrivée" aria-label="Arrivée prévue ${esc(L.dayName(d.date))}" autocomplete="off" inputmode="text"></span></td>
      <td><span class="in"><input id="pd-${d.date}" value="${esc(d.entry.planDep || '')}" placeholder="départ" aria-label="Départ prévu ${esc(L.dayName(d.date))}" autocomplete="off" inputmode="text"></span></td>
      <td class="n" data-l="Prévu" id="ph-${d.date}">${d.plan ? esc(fmtHM(d.plan.heures)) : '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="row between" style="margin-top:14px"><p class="sm mut" id="pTot">Total prévu : <b style="color:var(--ink)">${esc(fmtHM(L.round2(w.days.reduce((a, d) => a + (d.plan ? d.plan.heures : 0), 0))))}</b></p>
      <div class="row"><button class="btn" data-act="copyPrev">${icon('copy')}Comme la semaine d'avant</button><button class="btn pri" data-act="planSave">Enregistrer le planning</button></div></div></section>`
}
const tidyT = (v) => { const t = L.parseTime(v); return t == null ? v : L.fmtClock(t) }
function planUpdate() {
  let tot = 0
  for (let i = 0; i < 7; i++) {
    const date = L.addDays(ui.weekOf, i), a = $(`#pa-${date}`), b = $(`#pd-${date}`); if (!a || !b) return
    const pa = a.value.trim(), pd = b.value.trim(), bad = (pa && L.parseTime(pa) == null) || (pd && L.parseTime(pd) == null)
    const d = L.computeDay(date, { ...(S.days[date] || {}), planArr: pa, planDep: pd }, undefined, P)
    if (d.plan) tot += d.plan.heures
    $(`#ph-${date}`).textContent = bad ? 'heure ?' : d.plan ? fmtHM(d.plan.heures) : (pa || pd) ? 'incomplet' : '—'
  }
  $('#pTot').innerHTML = `Total prévu : <b style="color:var(--ink)">${esc(fmtHM(L.round2(tot)))}</b>`
}
async function planSave() {
  const changes = []
  for (let i = 0; i < 7; i++) {
    const date = L.addDays(ui.weekOf, i), pa = $(`#pa-${date}`)?.value.trim() || '', pd = $(`#pd-${date}`)?.value.trim() || ''
    if ((pa && L.parseTime(pa) == null) || (pd && L.parseTime(pd) == null)) { toast(`Heure illisible le ${L.dayName(date)} : écris 14h30 ou 1430`); return }
    if (!!pa !== !!pd) { toast(`Il manque l'${pa ? 'heure de départ' : 'heure d’arrivée'} le ${L.dayName(date)}`); return }
    const before = S.days[date] || {}, next = { ...before, planArr: pa ? tidyT(pa) : '', planDep: pd ? tidyT(pd) : '' }
    if ((before.planArr || '') !== next.planArr || (before.planDep || '') !== next.planDep) changes.push([date, Object.keys(before).length ? { ...before } : null, next])
  }
  if (!changes.length) { toast('Rien n’a changé'); return }
  document.activeElement?.blur()
  try {
    for (const [d, , e] of changes) await store.saveDay(d, e)
    toast(`Planning enregistré : ${changes.length} jour(s)`, 'Annuler', async () => { for (const [d, b] of changes) await store.saveDay(d, b).catch(() => {}) })
  } catch (x) { toast(failMsg(x)) }
}
function quickRow(date) {
  const tidy = (v) => { const t = L.parseTime(v); return t == null ? v : L.fmtClock(t) }
  const e = { ...(S.days[date] || {}), arr: tidy($(`#qa-${date}`).value.trim()), dep: tidy($(`#qd-${date}`).value.trim()), type: $(`#qt-${date}`).value === 'Travail' ? '' : $(`#qt-${date}`).value }
  return e
}
function quickUpdate() {
  let tot = 0
  for (let i = 0; i < 7; i++) {
    const date = L.addDays(ui.weekOf, i); if (!$(`#qa-${date}`)) return
    const e = quickRow(date), bad = (e.arr && L.parseTime(e.arr) == null) || (e.dep && L.parseTime(e.dep) == null)
    const d = L.computeDay(date, e, undefined, P)
    tot += d.heures
    $(`#qh-${date}`).textContent = bad ? 'heure ?' : d.worked ? fmtHM(d.heures) : '—'
    $(`#qr-${date}`).textContent = d.worked ? String(d.repas) : '—'
  }
  $('#qTot').innerHTML = `Total : <b style="color:var(--ink)">${esc(fmtHM(tot))}</b>`
}
async function quickSave() {
  const changes = []
  for (let i = 0; i < 7; i++) {
    const date = L.addDays(ui.weekOf, i), e = quickRow(date)
    if ((e.arr && L.parseTime(e.arr) == null) || (e.dep && L.parseTime(e.dep) == null)) { toast(`Heure illisible le ${L.dayName(date)} : écris 14h30 ou 1430`); return }
    const before = S.days[date] || {}
    if ((before.arr || '') !== e.arr || (before.dep || '') !== e.dep || (before.type || '') !== e.type) changes.push([date, Object.keys(before).length ? { ...before } : null, e])
  }
  if (!changes.length) { toast('Rien n’a changé'); return }
  document.activeElement?.blur()
  try {
    for (const [d, , e] of changes) await store.saveDay(d, e)
    toast(`${changes.length} journée(s) enregistrée(s)`, 'Annuler', async () => { for (const [d, b] of changes) await store.saveDay(d, b).catch(() => {}) })
  } catch (x) { toast(failMsg(x)) }
}

// ---------------------------------------------------------------- Calendrier
function vCalendrier() {
  const key = ui.calMonth, first = `${key}-01`, start = L.mondayOf(first)
  const cells = []
  for (let d = start; cells.length < 42; d = L.addDays(d, 1)) { cells.push(d); if (cells.length >= 28 && L.weekday(d) === 7 && L.addDays(d, 1).slice(0, 7) !== key) break }
  const m = C.months.find((x) => x.key === key)
  const maxDay = Math.max(10, ...cells.map((d) => getDay(d).heures))
  return `
  <div class="head"><div><h1 style="text-transform:capitalize">${esc(L.monthLabel(key))}</h1><p class="mut">${m ? `${esc(fmtHM(m.heures))} travaillées · ${m.repas} repas · ${esc(fmtEur(m.totalBrut))} dû` : 'Aucune heure ce mois-ci'}</p></div>
    <div class="row"><button class="btn icon" data-act="mo" data-n="-1" aria-label="Mois précédent">${icon('left')}</button><button class="btn" data-act="mo" data-n="0">Ce mois-ci</button><button class="btn icon" data-act="mo" data-n="1" aria-label="Mois suivant">${icon('right')}</button></div></div>
  <section class="panel">
    <div class="cal ${reduce ? '' : 'wave'}" data-dir="${ui.calDir || 0}">${L.DAY_SHORT.map((n) => `<div class="h">${n}</div>`).join('')}
    ${cells.map((d, i) => { const x = getDay(d), inM = d.slice(0, 7) === key; const a = x.worked ? 0.1 + 0.25 * Math.min(1, x.heures / maxDay) : 0
      const g = x.worked ? Math.min(1, x.heures / (P.maxJour || 10)) : 0
      const k = [x.repas ? 'repas' : '', x.nuit ? 'nuit' : '', x.alerts.length ? 'alerte' : '', x.ferie ? 'ferie' : ''].filter(Boolean).join(' ')
      return `<button class="cell ${inM ? '' : 'out'} ${d === L.todayIso() ? 'now' : ''} ${x.ferie ? 'isFer' : ''} ${x.alerts.length ? 'isBad' : ''}" data-act="day" data-date="${d}" data-k="${k}" style="--d:${(ui.calDir || 0) < 0 ? 6 - (i % 7) + Math.floor(i / 7) : (i % 7) + Math.floor(i / 7)};--g:${g.toFixed(3)};${a ? `background:color-mix(in oklab,var(--cob) ${Math.round(a * 100)}%,var(--bg2))` : ''}" aria-label="${esc(L.fmtDateLong(d))}${x.worked ? ` : ${esc(fmtHM(x.heures))}` : ''}${x.repas ? `, ${x.repas} repas` : ''}${x.nuit ? `, ${esc(fmtHM(x.nuit))} de nuit` : ''}${x.alerts.length ? `, alerte : ${esc(x.alerts.join(', '))}` : ''}${x.ferie ? `, férié : ${esc(x.ferie)}` : ''}">
        <span class="n">${+d.slice(8)}${x.ferie ? `<span class="mk mk-fer" title="Jour férié : ${esc(x.ferie)}">${icon('star')}<b>${esc(x.ferie)}</b></span>` : ''}</span>
        <span class="h2">${x.worked ? esc(fmtHM(x.heures).replace(' h ', 'h')) : x.plan ? `<span class="mut">${esc(fmtHM(x.plan.heures).replace(' h ', 'h'))}</span>` : x.off ? `<span class="mut xs ${x.entry.type === 'Récupération' ? 'recup' : ''}">${esc(({ 'Récupération': 'récup', 'Congé payé': 'congé', 'Férié chômé': 'férié' })[x.entry.type] || (x.entry.type || 'repos').toLowerCase())}</span>` : ''}</span>
        <span class="ds">${x.repas ? `<span class="mk mk-repas" title="${x.repas} repas">${icon('meal')}<b>${x.repas}</b></span>` : ''}${x.nuit ? `<span class="mk mk-nuit" title="${esc(fmtHM(x.nuit))} de nuit">${icon('moon')}<b>${esc(fmtHM(x.nuit).replace(' h ', 'h'))}</b></span>` : ''}${x.alerts.length ? `<span class="mk mk-bad" title="${esc(x.alerts.join(' · '))}">${icon('warn')}<b>alerte</b></span>` : ''}</span>
        ${x.worked ? '<span class="gauge" aria-hidden="true"></span>' : ''}</button>` }).join('')}</div>
    ${(() => { const md = cells.filter((d) => d.slice(0, 7) === key).map(getDay)
      const n = { repas: md.reduce((t, x) => t + x.repas, 0), nuit: md.filter((x) => x.nuit).length, alerte: md.filter((x) => x.alerts.length).length, ferie: md.filter((x) => x.ferie).length }
      const chip = (k, cls, ic, label, count) => `<button class="lg ${cls}" data-act="calhi" data-k="${k}" aria-pressed="false"><span class="mk ${cls}">${icon(ic)}</span><span><b>${label}</b><small>${count}</small></span></button>`
      return `<div class="calkey">
      <div class="lg lg-dur"><span class="durSw"><i style="--g:.3"></i><i style="--g:.65"></i><i style="--g:1"></i></span><span><b>Durée</b><small>barre pleine = ${fmtN(P.maxJour || 10)} h (max. du jour)</small></span></div>
      ${chip('repas', 'mk-repas', 'meal', 'Repas', `${n.repas} ce mois`)}
      ${chip('nuit', 'mk-nuit', 'moon', 'Nuit', `${n.nuit} jour${n.nuit > 1 ? 's' : ''} avec heures de nuit`)}
      ${chip('alerte', 'mk-bad', 'warn', 'Alerte', n.alerte ? `${n.alerte} jour${n.alerte > 1 ? 's' : ''} à vérifier` : 'aucune')}
      ${chip('ferie', 'mk-fer', 'star', 'Jour férié', n.ferie ? `${n.ferie} ce mois` : 'aucun')}
      </div><p class="xs mut" style="margin-top:8px">Touche une étiquette pour faire ressortir les jours concernés.</p>` })()}
  </section>`
}

// ---------------------------------------------------------------- Semaines
function vSemaines() {
  const list = C.weeks.filter((w) => w.hasData).reverse()
  return `
  <div class="head"><div><h1>Semaines</h1><p class="mut">Heures sup HCR comptées du lundi au dimanche : +${Math.round(P.r1 * 100)} % jusqu'à ${P.p1} h, +${Math.round(P.r2 * 100)} % jusqu'à ${P.p2} h, +${Math.round(P.r3 * 100)} % au-delà.</p></div></div>
  ${cptPanel(true)}
  ${fichePanel(true)}
  <section class="list">${list.length ? list.map((w) => {
    const e = w.entry
    return `<details class="item" ${ui.openWeek === w.lundi ? 'open' : ''} data-week="${w.lundi}">
      <summary><span><b class="tnum">${L.fmtDate(w.lundi)} → ${L.fmtDate(w.dimanche)}</b> <span class="mut sm">${w.jours} jour(s)${w.override ? ' · total saisi' : ''}</span><br><span class="row" style="margin-top:6px">${tierTag(w.palier)}${w.inCpt && (w.cptIn > 0 || w.cptPaid > 0) ? mk('mk-cpt', 'bank', `${w.cptIn > 0 ? `+${esc(fmtHM(w.cptIn))} au compteur` : ''}${w.cptPaid > 0 ? `${w.cptIn > 0 ? ' · ' : ''}${esc(fmtHM(w.cptPaid))} payées` : ''}`, `Compteur après cette semaine : ${fmtHM(w.cptSolde)}`) : ''}${w.repas ? mkRepas(w.repas) : ''}${w.nuit ? mkNuit(w.nuit) : ''}${w.days.some((d) => d.ferie) ? mkFer(w.days.filter((d) => d.ferie).map((d) => d.ferie).join(', ')) : ''}${w.alerts.length ? mk('mk-bad', 'warn', 'alerte', w.alerts.join(' · ')) : ''}</span></span>
        <span style="text-align:right"><span class="mid">${esc(fmtHM(w.heures))}</span><br><span class="sm mut">${esc(fmtEur(w.totalBrut))} brut</span></span>
        <span class="wbar" aria-hidden="true">${(() => { const top = P.p2 + 5, seg = [[0, Math.min(w.heures, P.base), 't0'], [P.base, Math.min(w.heures, P.p1), 't1'], [P.p1, Math.min(w.heures, P.p2), 't2'], [P.p2, w.heures, 't3']].filter(([a, b]) => b > a); return seg.map(([a, b, t], i) => `<i class="${t}" style="left:${(a / top) * 100}%;width:${(Math.min(b, top) - a) / top * 100}%;--j:${i}"></i>`).join('') + [P.base, P.p1, P.p2].map((h) => `<b style="left:${(h / top) * 100}%"></b>`).join('') })()}</span></summary>
      <div class="body">
        <div class="split">${[[Math.min(w.heures, P.base), 0], [w.h1, 1], [w.h2, 2], [w.h3, 3]].filter(([v]) => v > 0).map(([v, t]) => `<i style="width:${(v / Math.max(w.heures, 0.01)) * 100}%;background:${TIER[t]}"></i>`).join('')}</div>
        ${(() => { const planned = L.round2(w.days.reduce((a, d) => a + (d.plan ? d.plan.heures : 0), 0)); return planned > 0 ? `<div class="row" style="margin-top:12px"><span class="tag">Prévu au planning : ${esc(fmtHM(planned))}</span><span class="tag ${w.heuresAuto - planned > 0.01 ? 't2' : ''}">Réel pointé : ${esc(fmtHM(w.heuresAuto))}</span><span class="tag">Écart : ${w.heuresAuto - planned >= 0 ? '+' : ''}${esc(fmtHM(w.heuresAuto - planned))}</span></div>` : '' })()}
        <div class="kv" style="margin-top:12px">
          ${[['Heures normales', fmtHM(Math.min(w.heures, P.base))], [`+${Math.round(P.r1 * 100)} %`, fmtHM(w.h1)], [`+${Math.round(P.r2 * 100)} %`, fmtHM(w.h2)], [`+${Math.round(P.r3 * 100)} %`, fmtHM(w.h3)], ...(w.inCpt ? [['Heures sup faites (brut)', fmtEur(w.brutFait)], ['Payées cette semaine', `${fmtHM(w.cptPaid)} · ${fmtEur(w.brut)}`], ['Compteur après la semaine', fmtHM(w.cptSolde)]] : [['Heures sup (brut)', fmtEur(w.brut)]]), ['Repas', `${w.repas} · ${fmtEur(w.repasBrut)}`], ['Heures de nuit', fmtHM(w.nuit)], ['Fins après minuit', String(w.minuit)]].map(([k, v]) => `<div class="zone"><p class="xs mut">${esc(k)}</p><p class="val">${esc(v)}</p></div>`).join('')}
        </div>
        ${w.alerts.length ? `<div class="list" style="margin-top:12px">${w.alerts.map((a) => `<p>${mkBad(a, 1)}</p>`).join('')}</div>` : ''}
        <h3 style="margin-top:18px">Corriger la semaine</h3>
        <p class="xs mut" style="margin-top:4px">Laisse vide pour utiliser le détail jour par jour (${esc(fmtHM(w.heuresAuto))}, ${w.repasAuto} repas).</p>
        <div class="grid g4" style="margin-top:10px">
          ${field(`w-h-${w.lundi}`, 'Total des heures', e.heures != null ? show(e.heures) : '', 'h')}
          ${field(`w-r-${w.lundi}`, 'Repas en plus', e.repasHist != null ? show(e.repasHist) : '', '')}
          ${field(`w-n-${w.lundi}`, 'Heures de nuit', e.nuit != null ? show(e.nuit) : '', 'h')}
          ${field(`w-m-${w.lundi}`, 'Fins après minuit', e.minuit != null ? show(e.minuit) : '', '')}
        </div>
        <label class="f" style="margin-top:10px">Remarque<textarea class="x in" id="w-t-${w.lundi}" rows="2">${esc(e.rem || '')}</textarea></label>
        <div class="row" style="margin-top:12px"><button class="btn pri" data-act="saveWeek" data-key="${w.lundi}">Enregistrer la semaine</button></div>
      </div></details>` }).join('') : '<div class="empty">Aucune semaine pour l’instant. Saisis une journée dans Journées.</div>'}</section>`
}
const field = (id, label, value, suffix, attrs = '') => `<label class="f" for="${id}">${esc(label)}<span class="in"><input id="${id}" inputmode="decimal" value="${esc(value)}" ${attrs}>${suffix ? `<span>${esc(suffix)}</span>` : ''}</span></label>`

// ---------------------------------------------------------------- Mois
function vMois() {
  const list = C.months.filter((m) => m.totalBrut > 0 || m.heures > 0 || m.paye != null).reverse()
  return `
  <div class="head"><div><h1>Mois</h1><p class="mut">Une semaine compte dans le mois de son dimanche. Compare ce qui t'est dû avec ta fiche de paie.</p></div>
    <button class="btn pri needs-claude" data-act="payslip">${icon('cam')}Lire ma fiche de paie</button></div>
  ${reelMonths(list)}
  ${forecastPanel(false)}
  ${cptPanel(true)}
  ${fichePanel(true)}
  <section class="list">${list.length ? list.map((m) => {
    const st = m.ecart == null ? '<span class="tag">À comparer avec la fiche de paie</span>' : m.ecart >= -0.5 ? `<span class="tag ok">Tout est payé${m.ecart > 0.5 ? ` (+${esc(fmtEur(m.ecart))})` : ''}</span>` : `<span class="tag bad">Il manque ${esc(fmtEur(-m.ecart))}</span>`
    return `<div class="panel" id="mp-${m.key}">
      <div class="row between"><div><h2 style="text-transform:capitalize">${esc(L.monthLabel(m.key))}</h2><p class="sm mut" style="margin-top:4px">${esc(fmtHM(m.heures))} travaillées · ${m.jours} jour(s) pointé(s)</p></div>${st}</div>
      <div class="kv" style="margin-top:14px">${[['Heures sup', m.cptSolde != null ? `${fmtHM(m.hs)} → compteur` : fmtHM(m.hs)], [m.cptSolde != null ? `Heures sup payées (brut)${m.cptPaid > 0 ? ` · ${fmtHM(m.cptPaid)}` : ''}` : 'Heures sup (brut)', fmtEur(m.hsBrut)], ['Repas', `${m.repas} · ${fmtEur(m.repasBrut)}`], ['Total dû (brut)', fmtEur(m.totalBrut)], ...(prefs.tips ? [['Pourboires', fmtEur(m.tips)]] : [])].map(([k, v], i) => `<div class="zone" ${i === 3 ? 'style="background:var(--cob);color:#fff"' : ''}><p class="xs" style="opacity:.75">${esc(k)}</p><p class="val">${esc(v)}</p></div>`).join('')}</div>
      <div class="row" style="margin-top:14px;align-items:flex-end">
        ${field(`m-${m.key}`, 'Payé sur la fiche (heures sup + repas, brut)', m.paye != null ? show(m.paye) : '', '€', 'placeholder="0,00"')}
        <button class="btn pri" data-act="saveMonth" data-key="${m.key}">Enregistrer</button>
        <button class="btn" data-act="recap" data-key="${m.key}">${icon('copy')}Copier le récapitulatif</button>
        <button class="btn" data-act="releve" data-key="${m.key}">${icon('down')}Relevé d'heures</button>
        ${m.ecart != null && m.ecart < -0.5 ? `<button class="btn danger" data-act="lettre" data-key="${m.key}">${icon('send')}Lettre de réclamation</button>` : ''}
      </div>
      ${m.entry.fiche ? `<div class="zone sm" style="margin-top:12px"><b>Fiche archivée</b> <span class="mut">· lue le ${esc(L.fmtDate(m.entry.fiche.lu || ''))}</span><br>${[m.entry.fiche.hs !== '' && m.entry.fiche.hs != null ? `heures sup payées ${fmtEur(m.entry.fiche.hs)}${m.entry.fiche.hsN ? ` (${show(m.entry.fiche.hsN)} h)` : ''}` : '', m.entry.fiche.repas !== '' && m.entry.fiche.repas != null ? `repas payés ${fmtEur(m.entry.fiche.repas)}` : '', m.entry.duAuMoment != null && Math.abs(m.entry.duAuMoment - m.totalBrut) > 0.5 ? `dû au moment de la lecture ${fmtEur(m.entry.duAuMoment)}, maintenant ${fmtEur(m.totalBrut)}` : ''].filter(Boolean).map(esc).join(' · ')}${m.entry.preuve && S.proofs[m.entry.preuve] ? ` · <a href="#preuves">voir la photo</a>` : ''}</div>` : ''}
      ${m.feries.length ? `<div class="list" style="margin-top:10px">${m.feries.map((d) => `<p class="xs">${mkFer(d.ferie)} ${esc(cap1(L.fmtDateLong(d.date)))} · ${esc(d.ferieInfo)}</p>`).join('')}</div>` : ''}
      ${m.cptSolde != null ? `<p style="margin-top:10px">${mk('mk-cpt', 'bank', `Compteur fin du mois : ${esc(fmtHM(m.cptSolde))} / ${esc(fmtN(C.cpt.seuil))} h${m.hsFait - m.hsBrut > 0.005 ? ` · ${esc(fmtEur(m.hsFait - m.hsBrut))} d'heures sup en attente, pas sur cette fiche` : ''}`, '', 1)}</p>` : ''}
      <p class="xs mut" style="margin-top:8px">≈ ${esc(fmtEur(m.totalNet))} net estimé</p>
    </div>` }).join('') : '<div class="empty">Aucun mois pour l’instant.</div>'}</section>`
}

// ---------------------------------------------------------------- Analyse et simulateur
function vAnalyse() {
  const st = L.computeStats(C)
  const maxAvg = Math.max(1, ...st.byDay.map((d) => d.avg))
  const ms = C.months.filter((m) => m.heures > 0).slice(-8)
  const maxM = Math.max(1, ...ms.map((m) => m.heures))
  const sim = L.computeHS(ui.sim, P), simR = Math.max(0, Math.round(num(ui.simR) || 0))
  return `
  <div class="head"><div><h1>Analyse</h1><p class="mut">${st.count ? `Sur tes ${st.count} journées pointées` : 'Les statistiques arrivent avec tes premières journées pointées.'}</p></div></div>
  <section class="grid g4">
    ${[['Journée moyenne', st.avgDay != null ? fmtHM(st.avgDay) : '—'], ['Arrivée moyenne', st.avgArr != null ? L.fmtClock(st.avgArr) : '—'], ['Départ moyen', st.avgDep != null ? L.fmtClock(st.avgDep) : '—'], ['Repas comptés', `${st.meals} sur ${st.count} jours`]].map(([k, v]) => `<div class="panel"><p class="label">${esc(k)}</p><p class="mid" style="margin-top:8px">${esc(v)}</p></div>`).join('')}
  </section>
  <section class="grid g2">
    <div class="panel"><h2>Par jour de la semaine</h2><p class="sm mut" style="margin-top:4px">Durée moyenne quand tu travailles ce jour-là</p>
      <div style="margin-top:12px">${st.byDay.map((d) => `<div class="hbar"><span style="text-transform:capitalize">${esc(d.name)}</span><span class="tr"><i style="width:${(d.avg / maxAvg) * 100}%"></i></span><span class="tnum sm" style="text-align:right">${d.count ? esc(fmtHM(d.avg)) : '—'}</span></div>`).join('')}</div></div>
    <div class="panel"><h2>Heures par mois</h2>
      ${ms.length ? bars(ms.map((m) => ({ key: m.key, value: m.heures, top: fmtN(Math.round(m.heures)), label: L.MONTHS[+m.key.slice(5) - 1].slice(0, 4) + '.', aria: `${L.monthLabel(m.key)} : ${fmtHM(m.heures)}`, parts: [[m.heures - m.hs, TIER[0]], [m.h1, TIER[1]], [m.h2, TIER[2]], [m.h3, TIER[3]]] })), maxM, 'month') : '<div class="empty" style="margin-top:16px">Pas encore de mois complet.</div>'}</div>
  </section>
  <section class="grid g2">
    <div class="panel"><h2>Simulateur</h2><p class="sm mut" style="margin-top:4px">Combien rapporte une semaine de ce nombre d'heures ?</p>
      <label class="f" for="sim-h" style="margin-top:14px">Heures dans la semaine : <b class="val" id="simOut" style="color:var(--ink)">${esc(fmtHM(ui.sim))}</b><input id="sim-h" type="range" min="30" max="55" step="0.25" value="${ui.sim}" style="accent-color:var(--cob);width:100%;min-height:44px"></label>
      ${field('sim-r', 'Repas dans la semaine', String(ui.simR), 'repas')}
      <div class="kv" style="margin-top:12px" id="simRes">${simCells(sim, simR)}</div></div>
    <div class="panel"><h2>Tes plus longues journées</h2>
      <div class="list" style="margin-top:12px">${st.longest.length ? st.longest.map((d) => `<button class="btn wide" data-act="day" data-date="${d.date}"><span><span style="text-transform:capitalize;display:block">${esc(L.fmtDateLong(d.date))}</span><span class="mut sm">${esc(d.entry.arr)} → ${esc(d.entry.dep)}</span></span><b class="tnum nowrap">${esc(fmtHM(d.heures))}</b></button>`).join('') : '<p class="mut">Aucune journée pointée.</p>'}</div></div>
  </section>`
}
const simCells = (sim, r) => [[`+${Math.round(P.r1 * 100)} %`, fmtHM(sim.h1)], [`+${Math.round(P.r2 * 100)} %`, fmtHM(sim.h2)], [`+${Math.round(P.r3 * 100)} %`, fmtHM(sim.h3)], ['Heures sup (brut)', fmtEur(sim.brut)], ['Repas', fmtEur(r * P.repas)], ['Total brut', fmtEur(sim.brut + r * P.repas)], ['Environ net', fmtEur(sim.net + r * P.repas * P.netSal)]].map(([k, v]) => `<div class="zone"><p class="xs mut">${esc(k)}</p><p class="val">${esc(v)}</p></div>`).join('')

// ---------------------------------------------------------------- Preuves
function vPreuves() {
  const list = Object.entries(S.proofs).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.date < b.date ? 1 : -1))
  return `
  <div class="head"><div><h1>Preuves</h1><p class="mut">Garde ici ce qui prouve tes heures : planning, fiche de pointage, message, capture.</p></div></div>
  <section class="grid g2">
    <div class="panel"><h2>Ajouter une preuve</h2>
      <div class="grid g2" style="margin-top:12px">
        <label class="f" for="pr-date">Date<span class="in"><input id="pr-date" type="date" value="${L.todayIso()}"></span></label>
        <label class="f" for="pr-type">Type<span class="in"><select id="pr-type">${L.PROOF_TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></span></label>
      </div>
      <label class="f" for="pr-desc" style="margin-top:10px">Ce que ça montre<textarea class="x in" id="pr-desc" rows="3" placeholder="Fiche signée : 9h00-17h00, pause 12h-13h"></textarea></label>
      <label class="f" for="pr-file" style="margin-top:10px">Nom du fichier ou de la photo<span class="in"><input id="pr-file" placeholder="IMG_2301"></span></label>
      <label class="f" for="pr-photo" style="margin-top:10px">Photo ou PDF (facultatif)<input id="pr-photo" type="file" accept="image/*,application/pdf,.pdf" class="x"></label>
      <div class="row" style="margin-top:12px"><button class="btn pri" data-act="addProof">${icon('plus')}Ajouter</button></div>
    </div>
    <div class="list">${list.length ? list.map((p) => `<div class="panel">
      <div class="row between"><b>${esc(p.type)}</b><span class="sm mut tnum">${esc(p.date ? L.fmtDateLong(p.date) : '')}</span></div>
      ${p.desc ? `<p style="margin-top:8px">${esc(p.desc)}</p>` : ''}${p.fichier ? `<p class="xs mut" style="margin-top:4px">Fichier : ${esc(p.fichier)}</p>` : ''}
      ${p.photo ? (/pdf/i.test(p.photoType || '') ? `<p style="margin-top:10px"><button type="button" class="btn" data-act="viewPdf" data-src="${esc(photoUrl(p.photo))}" data-photo="${esc(p.photo)}" data-name="${esc(p.fichier || p.type)}">${icon('doc')}Voir le PDF</button></p>` : `<span class="pframe"><img class="photo" ${proofSrc(p.photo)} alt="Photo de la preuve" loading="lazy"></span>`) : ''}
      <div class="row" style="margin-top:10px"><button class="btn danger" data-act="delProof" data-key="${esc(p.id)}">${icon('trash')}Supprimer</button></div></div>`).join('') : '<div class="empty">Aucune preuve pour l’instant.</div>'}</div>
  </section>`
}

// ---------------------------------------------------------------- Assistant
const SUGG = ['Combien d’heures sup ce mois-ci ?', 'Est-ce que ma fiche de paie est correcte ?', 'Quels repas m’ont été comptés cette semaine ?', 'Rédige un message poli pour réclamer mes heures sup']
const soloNote = (what) => `<section class="panel"><h2>${esc(what)} : seulement dans la version Claude</h2><p class="sm mut" style="margin-top:6px">Ici, le site marche tout seul, sans Claude : tes heures, repas, heures sup, compteurs, preuves et fiches de paie se calculent et s'enregistrent sur cet appareil. ${esc(what)} a besoin de Claude : ouvre la version sur claude.ai pour ça.</p></section>`
function vAssistant() {
  if (standalone()) return `<div class="head"><div><h1>Assistant</h1></div></div>${soloNote("L'assistant")}`
  return `
  <div class="head"><div><h1>Assistant</h1><p class="mut">Pose une question sur tes heures, tes repas ou ta paie : Claude lit ton suivi pour répondre.</p></div>${ui.chat.length ? '<button class="btn" data-act="chatClear">Nouvelle conversation</button>' : ''}</div>
  <section class="panel">
    <div class="chat" id="chat">${ui.chat.length ? ui.chat.map((m) => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${esc(m.text)}</div>`).join('') : `<div class="chips">${SUGG.map((s) => `<button class="chip" data-act="ask" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}</div>
    <div class="row" style="margin-top:12px"><label class="in" style="flex:1"><textarea id="ask" class="x" rows="1" placeholder="Ta question…" aria-label="Ta question"></textarea></label><button class="btn pri" data-act="send" aria-label="Envoyer">${icon('send')}Envoyer</button></div>
    <p class="xs mut" style="margin-top:8px">Les réponses sont indicatives : vérifie les montants avec ta fiche de paie et ta convention.</p>
  </section>`
}
let chatCtl = null
async function sendChat(q) {
  q = (q || '').trim()
  if (!q || chatCtl) return
  const sample = await cap('sample')
  if (!sample) { toast("L'assistant marche seulement depuis claude.ai, connecté."); return }
  ui.chat.push({ role: 'user', text: q }, { role: 'assistant', text: 'Je regarde ton suivi…' })
  renderView()
  const ctx = `Tu es l'assistant d'un suivi d'heures pour un ou une salariée en France (convention HCR). Réponds en français, simplement, avec des phrases courtes et des montants précis. Base-toi uniquement sur ces données :\n\n${L.summaryForAssistant(C, P)}`
  const msgs = []
  ui.chat.slice(0, -1).forEach((m, i) => msgs.push({ role: m.role, content: i === 0 ? `${ctx}\n\nQuestion : ${m.text}` : m.text }))
  chatCtl = new AbortController()
  const last = ui.chat[ui.chat.length - 1]
  try {
    const r = await sample(msgs, { signal: chatCtl.signal, cache: false, onText: ({ text }) => { last.text = text; const el = $('#chat'); if (el?.lastElementChild) { el.lastElementChild.textContent = text; el.scrollTop = el.scrollHeight } } })
    last.text = r.text || last.text
  } catch (e) { last.text = sampleError(e?.code) }
  chatCtl = null
  renderView()
}

// ---------------------------------------------------------------- Réglages
const GROUPS = [
  { t: 'Salaire', f: [['taux', 'Taux horaire brut', '€'], ['base', 'Base hebdomadaire', 'h'], ['netHS', 'Part nette des heures sup', '%', 1], ['netSal', 'Part nette du salaire', '%', 1]] },
  { t: 'Heures sup (convention HCR)', n: '+10 % de la 36e à la 39e heure, +20 % de la 40e à la 43e, +50 % au-delà.', f: [['r1', 'Palier 1', '%', 1], ['p1', 'Palier 1 jusqu’à', 'h'], ['r2', 'Palier 2', '%', 1], ['p2', 'Palier 2 jusqu’à', 'h'], ['r3', 'Palier 3 (au-delà)', '%', 1]] },
  { t: 'Repas (comptés tout seuls)', n: 'Repas de 11h : arrivée à 11h au plus tard et départ à 18h ou après. Repas de 18h : arrivée avant 18h et départ à 22h ou après.', f: [['repas', 'Montant d’un repas', '€'], ['midiArr', 'Repas de 11h : arrivée au plus tard', 'h'], ['midiDep', 'Repas de 11h : départ au plus tôt', 'h'], ['soirArr', 'Repas de 18h : arrivée avant', 'h'], ['soirDep', 'Repas de 18h : départ au plus tôt', 'h'], ['maxRepas', 'Repas maximum par jour', ''], ['pause', 'Pause retirée par repas', 'min']] },
  { t: 'Congés et impôts', f: [['cpMois', 'Congés acquis par mois', 'j'], ['plafondExo', 'Plafond heures sup sans impôt', '€']] },
  { t: 'Nuit et alertes', f: [['nuitDebut', 'Début des heures de nuit', 'h'], ['nuitFin', 'Fin des heures de nuit', 'h'], ['maxJour', 'Maximum par jour', 'h'], ['maxSem', 'Maximum par semaine', 'h'], ['maxMoy', 'Moyenne max sur 12 semaines', 'h'], ['repos', 'Repos minimum entre deux services', 'h'], ['maxJours', 'Jours travaillés max par semaine', '']] },
]
function vReglages() {
  return `
  <div class="head"><div><h1>Réglages</h1><p class="mut">Tes règles de calcul, tes options d'affichage et tes données.</p></div><span class="tag ok" id="autoSave">${icon('sync')}Enregistrement automatique</span></div>
  <section class="grid g2">
    ${GROUPS.map((g) => `<div class="panel"><h2>${esc(g.t)}</h2>${g.n ? `<p class="sm mut" style="margin-top:6px">${esc(g.n)}</p>` : ''}
      <div class="grid g2" style="margin-top:12px">${g.f.map(([k, label, suf, pct]) => field(`p-${k}`, label, show(pct ? Math.round(P[k] * 1000) / 10 : P[k]), suf)).join('')}</div>
      ${g.t === 'Salaire' ? `<label class="f" for="p-embauche" style="margin-top:12px">Date d'embauche (pour l'ancienneté et les jours fériés)<span class="in"><input id="p-embauche" type="date" value="${esc(P.embauche || C.firstWork || '')}"></span></label><p class="xs mut" style="margin-top:4px">${C.embauche ? `Ancienneté : ${esc(seniority(C.embauche))}` : ''}</p>` : ''}
      ${g.t.startsWith('Heures sup') ? `<h3 style="margin-top:18px">${icon('bank')} Compteur d'heures sup</h3><p class="sm mut" style="margin-top:4px">Les heures sup vont dans un compteur et ne sont payées que quand il dépasse le seuil.</p>
        <label class="check" style="margin-top:8px"><input type="checkbox" id="p-cptOn" ${P.cptOn ? 'checked' : ''}>Utiliser le compteur</label>
        <label class="check"><input type="checkbox" id="p-ficheOn" ${P.ficheOn ? 'checked' : ''}>Afficher aussi le compteur façon fiche de paie (Repos R : heures du mois − ${esc(fmtHM(L.round2(P.base * 52 / 12)))})</label>
        <div class="grid g2" style="margin-top:8px"><label class="f" for="p-cptDebut">Compte à partir du<span class="in"><input id="p-cptDebut" type="date" value="${esc(P.cptDebut || '')}"></span></label>${field('p-cptSeuil', 'Payé quand le compteur dépasse', show(P.cptSeuil), 'h')}${field('p-cptRecup', 'Retiré par jour de récupération', show(P.cptRecup), 'h', 'placeholder="0"')}</div>
        <div class="chips" role="group" aria-label="Ce qui est payé" style="margin-top:10px">${[['depasse', 'Payer ce qui dépasse le seuil'], ['tout', 'Payer tout le compteur']].map(([v, l]) => `<button type="button" class="chip" data-act="cptMode" data-v="${v}" aria-pressed="${(P.cptMode || 'depasse') === v}">${l}</button>`).join('')}</div>
        <p class="xs mut" style="margin-top:6px">Une semaine compte dans le mois de son dimanche. Mets 0 h par jour de récupération si tes récups ne retirent rien au compteur.</p>` : ''}
      ${g.t.startsWith('Repas') ? `<p class="label" style="margin-top:14px">Repas payés</p>
        <div class="chips" role="group" aria-label="Repas payés">${[['horaires', 'Selon les horaires'], ['service', 'Comme ma fiche de paie']].map(([v, l]) => `<button type="button" class="chip" data-act="repasMode" data-v="${v}" aria-pressed="${(P.repasMode || 'horaires') === v}">${l}</button>`).join('')}</div>
        <p class="xs mut" style="margin-top:6px">${P.repasMode === 'service' ? 'Un repas pour chaque jour travaillé, compté du 1er au dernier jour du mois, comme sur ta fiche de paie. Les horaires ci-dessous servent seulement à la pause.' : 'Un repas compte quand tes horaires couvrent le moment du repas (règles ci-dessous).'}</p>` : ''}
      ${g.t.startsWith('Repas') ? `<label class="check" style="margin-top:8px"><input type="checkbox" id="p-deduire" ${P.deduire ? 'checked' : ''}>Retirer la pause du temps de travail quand un repas est compté</label><label class="check"><input type="checkbox" id="p-pause6h" ${P.pause6h ? 'checked' : ''}>Retirer 20 min de pause dès 6 h de travail, même sans repas (pause légale, comme Skello)</label>` : ''}</div>`).join('')}
    <div class="panel"><h2>Options</h2><p class="sm mut" style="margin-top:6px">Elles restent sur cet appareil.</p>
      <p class="xs mut" style="margin-top:12px"><b>Apparence</b></p>
      <p class="label" style="margin-top:14px">Couleur d'accent</p>
      <div class="swatches" role="group" aria-label="Couleur d'accent">${ACCENTS.map(([k, l, c]) => `<button type="button" class="sw" data-act="accent" data-v="${k}" aria-pressed="${(ACCENTS.some(([x]) => x === prefs.accent) ? prefs.accent : 'vermillon') === k}" aria-label="${l}" title="${l}" style="--c:${c}"></button>`).join('')}</div>
      <div class="chips" role="group" aria-label="Apparence" style="margin-top:12px">${[['sombre', 'Sombre'], ['clair', 'Clair'], ['auto', 'Automatique']].map(([v, l]) => `<button type="button" class="chip" data-act="theme" data-v="${v}" aria-pressed="${prefs.theme === v}">${l}</button>`).join('')}</div>
      <label class="check" style="margin-top:8px"><input type="checkbox" id="o-dec" ${prefs.decimal ? 'checked' : ''}>Afficher les heures en décimal (8,5 h au lieu de 8 h 30)</label>
      <label class="check"><input type="checkbox" id="o-tips" ${prefs.tips ? 'checked' : ''}>Noter mes pourboires chaque jour</label>
      ${standalone() && 'setAppBadge' in navigator ? `<label class="check"><input type="checkbox" id="o-badge" ${prefs.badge ? 'checked' : ''}>Pastille sur l'icône de l'appli : nombre de journées à compléter</label>` : ''}
      <div class="grid g2" style="margin-top:8px">${(() => { const ws = C.weeks.filter((w) => w.heures > 0).slice(-8), avg = ws.length ? Math.round(ws.reduce((a, w) => a + w.heures, 0) / ws.length) : 39, ms = C.months.filter((m) => m.totalBrut > 0).slice(-3), avgM = ms.length ? Math.round(ms.reduce((a, m) => a + m.totalBrut, 0) / ms.length / 10) * 10 : 200
      return field('o-gw', 'Objectif d’heures par semaine', prefs.goalWeek, 'h', `placeholder="${avg}"`) + field('o-gm', 'Objectif dû par mois', prefs.goalMonth, '€', `placeholder="${avgM}"`) + (prefs.goalWeek || prefs.goalMonth ? '' : `<button type="button" class="btn sm2" data-act="goalAuto" data-w="${avg}" data-m="${avgM}" style="grid-column:1/-1">${icon('sync')}Utiliser ma moyenne : ${avg} h et ${avgM} € par mois</button>`) })()}</div>
      <h3 style="margin-top:20px">Raccourcis clavier</h3>
      <p class="sm mut" style="margin-top:6px">N : saisir aujourd'hui · P : pointer · / : chercher · 1 à 9 : changer d'onglet · ← → : semaine ou mois précédent ou suivant</p>
    </div>
  </section>
  ${sync ? syncPanel() : sheetPanel()}
  ${calPanel()}
  <section class="panel"><h2>Mes données</h2><p class="sm mut" style="margin-top:6px">Le fichier Excel recrée tout ton suivi : jours, semaines, mois, preuves et réglages.</p>
    <div class="row" style="margin-top:12px">
      <button class="btn pri" data-act="xlsx">${icon('down')}Télécharger le tableau Excel</button>
      <button class="btn" data-act="csv">${icon('down')}Fichier CSV</button>
      <button class="btn pri" data-act="backupFile">${icon('down')}Télécharger une sauvegarde</button>
      <button class="btn" data-act="backup">${icon('copy')}Copier une sauvegarde</button>
      <button class="btn" data-act="restore">Restaurer une sauvegarde</button>
      <button class="btn danger" data-act="resetParams">Revenir aux réglages de départ</button>
    </div></section>`
}
let paramsTimer = 0
function autoSaved(txt, bad) { const t = $('#autoSave'); if (!t) return; t.className = `tag ${bad ? 'bad' : 'ok'} pop`; t.innerHTML = `${icon(bad ? 'edit' : 'sync')}${esc(txt)}`; setTimeout(() => t.classList.remove('pop'), 400) }
function applyPrefsFromForm() {
  prefs.decimal = !!$('#o-dec')?.checked; prefs.tips = !!$('#o-tips')?.checked
  prefs.goalWeek = $('#o-gw')?.value.trim() ?? prefs.goalWeek; prefs.goalMonth = $('#o-gm')?.value.trim() ?? prefs.goalMonth
  savePrefs(); L.setDecimal(prefs.decimal); recompute(); renderSync(); renderPunch(); autoSaved('Options appliquées')
}
document.addEventListener('change', (e) => {
  if (ui.route !== 'reglages' || !e.target.closest?.('#view')) return
  const id = e.target.id || ''
  if (id === 'o-badge') toggleBadge(e.target)
  else if (/^o-(dec|tips|gw|gm)$/.test(id)) applyPrefsFromForm()
  else if (/^p-/.test(id)) { clearTimeout(paramsTimer); autoSaved('Enregistrement…'); paramsTimer = setTimeout(() => saveParams(undefined, true), 350) }
})
async function saveParams(p, silent) {
  const next = { ...P }
  if (!p) {
    for (const g of GROUPS) for (const [k, label, , pct] of g.f) {
      const v = num($(`#p-${k}`)?.value)
      if (v == null) { if (silent) autoSaved(`Valeur invalide : ${label}`, true); else toast(`Valeur invalide : ${label}`); return }
      next[k] = pct ? v / 100 : v
    }
    next.cptOn = !!$('#p-cptOn')?.checked
    next.ficheOn = !!$('#p-ficheOn')?.checked
    const cd = $('#p-cptDebut')?.value; if (cd) next.cptDebut = cd
    for (const [k, label] of [['cptSeuil', 'Seuil du compteur'], ['cptRecup', 'Heures retirées par récupération']]) { const raw = $(`#p-${k}`)?.value.trim(); const v = raw === '' ? 0 : num(raw); if (v == null || v < 0) { if (silent) autoSaved(`Valeur invalide : ${label}`, true); else toast(`Valeur invalide : ${label}`); return } next[k] = v }
    next.deduire = !!$('#p-deduire')?.checked
    next.pause6h = !!$('#p-pause6h')?.checked
    const emb = $('#p-embauche')?.value
    if (emb && emb !== C.firstWork) next.embauche = emb; else if (!emb || emb === C.firstWork) delete next.embauche
  }
  try { await store.saveParams(p || next); dirty = true; if (silent) autoSaved('Enregistré'); else toast('Réglages enregistrés') } catch (e) { if (silent) autoSaved(failMsg(e), true); else toast(failMsg(e)) }
}

// ---------------------------------------------------------------- fenêtre générique
const dlg = $('#dlg')
function openDialog(title, body, foot) {
  $('#dlgTitle').textContent = title
  $('#dlgBody').innerHTML = body
  $('#dlgFoot').innerHTML = foot || ''
  if (!dlg.open) dlg.showModal()
  renderPunch()
}
dlg.addEventListener('close', () => { draft = null; if (dlgCtl) { dlgCtl.abort(); dlgCtl = null } renderPunch(); if (dirty) renderView() })
let dlgCtl = null

// ---------------------------------------------------------------- saisie d'une journée
const PRESETS = [['10h00', '18h00'], ['10h00', '19h00'], ['14h00', '22h00'], ['14h00', '23h00'], ['18h00', '23h00'], ['10h00', '22h00']]
function presets() {
  const n = new Map()
  for (const e of Object.values(S.days)) if (e.arr && e.dep) { const k = `${e.arr}|${e.dep}`; n.set(k, (n.get(k) || 0) + 1) }
  const freq = [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k.split('|')).slice(0, 4)
  const out = [], seen = new Set()
  for (const p of [...freq, ...PRESETS]) { const k = p.join('|'); if (!seen.has(k)) { seen.add(k); out.push(p) } if (out.length >= 6) break }
  return out
}
function openDay(date, restore) {
  const e = restore || S.days[date] || {}
  draft = { date, arr: e.arr || '', dep: e.dep || '', planArr: e.planArr || '', planDep: e.planDep || '', type: e.type || '', rem: e.rem || '', pourb: e.pourb != null ? show(e.pourb) : '', pauseMin: e.pauseMin != null ? show(e.pauseMin) : '' }
  const had = !!S.days[date]
  openDialog(cap1(L.fmtDateLong(date)), `
    ${draft.planArr && draft.planDep && !draft.arr ? `<button type="button" class="btn pri wide sugg" data-act="asPlanned" data-a="${esc(draft.planArr)}" data-d="${esc(draft.planDep)}"><span>Comme prévu au planning</span><b class="tnum">${esc(draft.planArr)} → ${esc(draft.planDep)}</b></button>` : ''}
    <div><p class="label" style="margin-bottom:8px">Horaires habituels</p><div class="chips" id="presets">${presets().map(([a, d]) => `<button type="button" class="chip" data-act="preset" data-a="${esc(a)}" data-d="${esc(d)}" aria-pressed="${draft.arr === a && draft.dep === d}">${esc(a.replace('h00', 'h'))} → ${esc(d.replace('h00', 'h'))}</button>`).join('')}</div></div>
    <div class="grid g2">
      <div><label class="f" for="f-arr">Arrivée<span class="in"><input id="f-arr" value="${esc(draft.arr)}" placeholder="14h00" autocomplete="off"></span></label><button type="button" class="btn" style="min-height:36px;margin-top:6px" data-act="now" data-f="f-arr">Maintenant</button></div>
      <div><label class="f" for="f-dep">Départ<span class="in"><input id="f-dep" value="${esc(draft.dep)}" placeholder="23h00" autocomplete="off"></span></label><button type="button" class="btn" style="min-height:36px;margin-top:6px" data-act="now" data-f="f-dep">Maintenant</button></div>
    </div>
    <details class="item" ${draft.planArr || draft.planDep ? 'open' : ''}><summary><b>Horaires prévus (planning)</b><span class="mut sm">facultatif</span></summary>
      <div class="body grid g2">${field('f-parr', 'Arrivée prévue', draft.planArr, '', 'placeholder="14h00" inputmode="text"')}${field('f-pdep', 'Départ prévu', draft.planDep, '', 'placeholder="23h00" inputmode="text"')}</div></details>
    <div><p class="label" style="margin-bottom:8px">Type de journée</p><div class="chips" id="types">${L.DAY_TYPES.map((t) => `<button type="button" class="chip" data-act="dtype" data-t="${esc(t)}" aria-pressed="${(draft.type || 'Travail') === t}">${esc(t)}</button>`).join('')}</div></div>
    ${field('f-pmin', 'Pause réellement prise (si différente du calcul)', draft.pauseMin, 'min', 'placeholder="auto"')}
    ${prefs.tips ? field('f-tips', 'Pourboires du jour', draft.pourb, '€', 'placeholder="0"') : ''}
    <label class="f" for="f-rem">Remarque ou preuve<textarea class="x in" id="f-rem" rows="2" placeholder="Ex. photo du planning IMG_2301">${esc(draft.rem)}</textarea></label>
    <div id="sugg" aria-live="polite"></div>
    <div class="calc" id="calc" aria-live="polite"></div>`,
    `<button type="button" class="btn pri" data-act="saveDay" style="flex:1">Enregistrer</button>${had ? '<button type="button" class="btn danger" data-act="delDay">Effacer</button>' : ''}<button class="btn" value="cancel">Fermer</button>`)
  for (const id of ['f-arr', 'f-dep', 'f-parr', 'f-pdep', 'f-rem', 'f-tips', 'f-pmin']) $(`#${id}`)?.addEventListener('input', readDraft)
  updateCalc()
  setTimeout(() => { if (!matchMedia('(pointer: coarse)').matches) $('#f-arr')?.focus() }, 60)
}
function readDraft() {
  if (!draft) return
  draft.arr = $('#f-arr')?.value.trim() ?? draft.arr
  draft.dep = $('#f-dep')?.value.trim() ?? draft.dep
  draft.planArr = $('#f-parr')?.value.trim() ?? draft.planArr
  draft.planDep = $('#f-pdep')?.value.trim() ?? draft.planDep
  draft.rem = $('#f-rem')?.value ?? draft.rem
  if ($('#f-tips')) draft.pourb = $('#f-tips').value
  if ($('#f-pmin')) draft.pauseMin = $('#f-pmin').value.trim()
  for (const b of document.querySelectorAll('#presets .chip')) b.setAttribute('aria-pressed', String(b.dataset.a === draft.arr && b.dataset.d === draft.dep))
  updateCalc()
}
const draftEntry = () => ({ arr: draft.arr, dep: draft.dep, planArr: draft.planArr, planDep: draft.planDep, type: draft.type, rem: draft.rem.trim(), pourb: num(draft.pourb) || '', pauseMin: draft.pauseMin !== '' && num(draft.pauseMin) != null ? num(draft.pauseMin) : '' })
// départ le plus fréquent pour cette heure d'arrivée (ou celui du planning)
function suggestDep(arr) {
  if (!arr || L.parseTime(arr) == null) return ''
  if (draft.planArr === arr && draft.planDep) return draft.planDep
  const n = new Map()
  for (const e of Object.values(S.days)) if (e.arr === arr && e.dep) n.set(e.dep, (n.get(e.dep) || 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || draft.planDep || ''
}
function updateCalc() {
  const sg = $('#sugg')
  if (sg && draft) { const v = !draft.dep ? suggestDep(L.parseTime(draft.arr) != null ? L.fmtClock(L.parseTime(draft.arr)) : '') : ''; sg.innerHTML = v ? `<button type="button" class="chip sugg" data-act="sugDep" data-v="${esc(v)}">${icon('sync')}Départ habituel : ${esc(v)} · toucher pour remplir</button>` : '' }
  const box = $('#calc'); if (!box || !draft) return
  const bad = ['arr', 'dep', 'planArr', 'planDep'].some((k) => draft[k] && L.parseTime(draft[k]) == null)
  const d = L.computeDay(draft.date, draftEntry(), getDay(L.addDays(draft.date, -1)), P)
  const w = getWeek(L.mondayOf(draft.date))
  const newWeek = w.override ? null : L.round2(w.heures - getDay(draft.date).heures + d.heures)
  box.innerHTML = bad ? '<p style="color:var(--bad)">Écris l’heure comme 14h30, 14:30 ou 1430.</p>'
    : d.worked ? `<p class="label">Calcul automatique</p><div class="row" style="margin-top:6px;align-items:baseline"><span class="mid">${esc(fmtHM(d.heures))}</span>
      ${d.ferie ? mkFer(d.ferie, 1) : ''}${d.repas ? mkRepas(d.repas, mealWhen(d), 1) : '<span class="tag">pas de repas</span>'}${d.pause ? `<span class="tag">− ${d.pause} min de pause${draft.pauseMin !== '' ? ' (notée)' : !d.repas ? ' (dès 6 h)' : ''}</span>` : ''}${d.nuit ? mkNuit(d.nuit, 1) : ''}</div>
      ${d.alerts.map((a) => `<p style="margin-top:6px">${mkBad(a, 1)}</p>`).join('')}
      ${newWeek != null ? `<p class="sm mut" style="margin-top:8px">Ta semaine passe à <b style="color:var(--ink)">${esc(fmtHM(newWeek))}</b> · ${esc(L.palierLabel(L.computeHS(newWeek, P).palier, P))}</p>` : ''}`
    : `<p class="sm mut">${d.off ? `${esc(draft.type)} : la journée ne compte pas dans les heures.` : d.plan ? `Prévu : ${esc(fmtHM(d.plan.heures))}, ${d.plan.repas} repas. Tape l’arrivée et le départ réels une fois la journée faite.` : 'Tape une arrivée et un départ, ou choisis un horaire habituel.'}</p>`
  const save = document.querySelector('[data-act="saveDay"]'); if (save) save.disabled = bad
}
async function saveDraft(del) {
  if (!draft) return
  const date = draft.date, before = S.days[date] ? { ...S.days[date] } : null
  const e = del ? null : draftEntry()
  dlg.close()
  try {
    await store.saveDay(date, e)
    toast(del ? 'Journée effacée' : 'Journée enregistrée', 'Annuler', () => store.saveDay(date, before).catch((x) => toast(failMsg(x))))
  } catch (x) { toast(failMsg(x)) }
}

// reprendre les horaires de la semaine précédente comme planning de celle-ci
async function copyPrevWeek() {
  const changes = []
  for (let i = 0; i < 7; i++) {
    const d = L.addDays(ui.weekOf, i), src = S.days[L.addDays(d, -7)] || {}, cur = S.days[d] || {}
    const a = src.planArr || src.arr, b = src.planDep || src.dep
    if (a && b && !cur.arr && !cur.planArr && !cur.type) changes.push([d, cur, { ...cur, planArr: a, planDep: b }])
  }
  if (!changes.length) { toast('Rien à reprendre : la semaine précédente est vide ou celle-ci est déjà remplie.'); return }
  try {
    for (const [d, , next] of changes) await store.saveDay(d, next)
    toast(`${changes.length} journée(s) prévue(s) reprises`, 'Annuler', async () => { for (const [d, before] of changes) await store.saveDay(d, Object.keys(before).length ? before : null).catch(() => {}) })
  } catch (x) { toast(failMsg(x)) }
}

// ---------------------------------------------------------------- PDF → images (pdf.js, chargé seulement quand il faut)
const isPdf = (f) => !!f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''))
const okFile = (f) => !!f && (f.type.startsWith('image/') || isPdf(f))
let pdfLib = null
async function loadPdf() {
  if (pdfLib) return pdfLib
  await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = new URL('./vendor/pdf.min.js', import.meta.url).href; sc.onload = ok; sc.onerror = () => ko(new Error('pdf')); document.head.append(sc) })
  const lib = window.pdfjsLib; if (!lib) throw new Error('pdf')
  lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.js', import.meta.url).href
  return (pdfLib = lib)
}
async function pdfToImages(f, max = 3) {
  const lib = await loadPdf()
  const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise
  const out = []
  try {
    for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
      const pg = await doc.getPage(i), v1 = pg.getViewport({ scale: 1 })
      const vp = pg.getViewport({ scale: Math.min(3, 2200 / Math.max(v1.width, v1.height)) })
      const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height)
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
      await pg.render({ canvasContext: ctx, viewport: vp }).promise
      out.push(await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9)))
    }
  } finally { doc.destroy() }
  return out
}
const imagesOf = async (f) => (isPdf(f) ? pdfToImages(f) : [f])
async function showPreview(f, img, note) {
  if (!f || !img) return
  img.hidden = true
  if (note) note.textContent = ''
  try {
    const src = isPdf(f) ? (await pdfToImages(f, 1))[0] : f
    img.src = URL.createObjectURL(src); img.hidden = false
    if (note && isPdf(f)) note.textContent = `PDF : ${f.name}`
  } catch { if (note) note.textContent = `Je n'arrive pas à ouvrir ce PDF (${f.name}). Essaie une capture d'écran.` }
}

// ---------------------------------------------------------------- photo du planning → horaires
async function photoCapable() {
  const s = await cap('sample'); if (!s) return null
  const l = await s.limits?.().catch(() => null)
  return l?.images ? s : null
}
async function openImport() {
  let name = ''; try { name = localStorage.getItem('aurora-prenom-planning') || '' } catch { /* rien */ }
  imRows = null; payRead = null
  openDialog('Ajouter une photo', `
    <p class="mut sm">Planning, capture Skello, feuille de pointage ou fiche de paie : envoie la photo ou le PDF, Claude reconnaît ce que c'est et remplit tout seul. Tu vérifies, puis tu enregistres. Tu peux aussi coller une capture (Ctrl V) ou la glisser ici.</p>
    ${field('im-name', 'Ton prénom sur le planning (si plusieurs personnes)', name, '', 'inputmode="text" placeholder="Prénom"')}
    <label class="f drop" for="im-file" id="im-drop">Photo ou PDF<input id="im-file" type="file" accept="image/*,application/pdf,.pdf" class="x"></label>
    <p id="im-note" class="xs mut"></p><img id="im-prev" class="photo" alt="" hidden>
    <div id="im-out"></div>`, '<button type="button" class="btn pri" data-act="imRead" style="flex:1">Lire la photo</button><button class="btn" value="cancel">Fermer</button>')
  const inp = $('#im-file'), prev = () => { const f = inp.files?.[0]; if (f) { $('#im-out').innerHTML = ''; showPreview(f, $('#im-prev'), $('#im-note')) } }
  inp.addEventListener('change', prev)
  const take = (f) => { if (!okFile(f)) return; const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; prev() }
  const zone = $('#dlgBody')
  zone.addEventListener('dragover', (e) => { e.preventDefault(); $('#im-drop').classList.add('on') })
  zone.addEventListener('dragleave', () => $('#im-drop').classList.remove('on'))
  zone.addEventListener('drop', (e) => { e.preventDefault(); $('#im-drop').classList.remove('on'); take(e.dataTransfer.files?.[0]) })
  if (!(await photoCapable())) $('#im-out').innerHTML = '<p class="sm" style="color:var(--bad)">La lecture de photo marche seulement depuis claude.ai, connecté.</p>'
}
document.addEventListener('paste', (e) => {
  const inp = $('#im-file'); if (!dlg.open || !inp) return
  const f = [...(e.clipboardData?.files || [])].find(okFile); if (!f) return
  e.preventDefault(); const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change'))
})
let imRows = null, imKind = 'planning'
async function readPlanning() {
  const f = $('#im-file')?.files?.[0], out = $('#im-out')
  if (!f) { out.innerHTML = '<p class="sm" style="color:var(--bad)">Choisis d’abord une photo ou un PDF.</p>'; return }
  const s = await photoCapable(); if (!s) { out.innerHTML = '<p class="sm" style="color:var(--bad)">La lecture de photo marche seulement depuis claude.ai, connecté.</p>'; return }
  const name = $('#im-name').value.trim(); try { localStorage.setItem('aurora-prenom-planning', name) } catch { /* rien */ }
  out.innerHTML = `<p class="sm mut"><span class="pulse"></span>Claude lit ${isPdf(f) ? 'le PDF' : 'la photo'}…</p>`
  dlgCtl = new AbortController()
  try {
    const res = await s.json(`Tu aides une personne qui travaille en restauration ou dans les loisirs (convention HCR) à tenir son suivi d'heures. Nous sommes le ${L.todayIso()} (semaine du lundi ${L.mondayOf(L.todayIso())}). Si l'année n'est pas écrite, prends l'année la plus proche de cette date.
Regarde l'image (ou les pages, s'il y en a plusieurs) et dis d'abord ce que c'est :
- "planning" : un planning de travail à venir ou une capture de l'application Skello (horaires PRÉVUS) ;
- "pointage" : des heures réellement faites (badgeuse, feuille d'émargement, relevé de pointage, note manuscrite d'heures faites) ;
- "fiche_de_paie" : une fiche de paie française ;
- "autre" : autre chose.
Pour "planning" et "pointage" : trouve les horaires de ${name ? `la personne qui s'appelle « ${name} »` : "la personne (s'il y a plusieurs personnes, prends la ligne la plus visible)"}. Ignore les jours de repos. Un service qui finit après minuit garde la date du jour où il commence.
Pour "fiche_de_paie" : lis la période et, en montants BRUTS (colonne gain ou à payer), la somme des heures supplémentaires ou complémentaires (toutes majorations) et leur nombre d'heures, les repas (indemnité de repas ou avantage en nature nourriture ajouté au brut, pas la retenue), et le salaire brut.
Réponds uniquement en JSON : {"type":"planning"|"pointage"|"fiche_de_paie"|"autre","resume":"une phrase","jours":[{"date":"AAAA-MM-JJ","arrivee":"14h00","depart":"23h00"}],"mois":"AAAA-MM" ou null,"heures_sup_brut":nombre ou null,"heures_sup_nombre":nombre ou null,"repas_brut":nombre ou null,"salaire_brut":nombre ou null,"repos_r":nombre ou null,"lignes":[{"libelle":"…","montant":nombre}]}. "repos_r" = pour une fiche de paie, le solde du compteur « Repos R » en heures, avec son signe. Mets [] ou null pour ce qui ne s'applique pas.`, { images: await imagesOf(f), signal: dlgCtl.signal, cache: false })
    if (!res || typeof res !== 'object') throw { code: 'invalid_json' }
    imKind = ['planning', 'pointage', 'fiche_de_paie'].includes(res.type) ? res.type : 'autre'
    const resume = typeof res.resume === 'string' ? res.resume.slice(0, 200) : ''
    if (imKind === 'fiche_de_paie') {
      payRead = { mois: /^\d{4}-\d{2}$/.test(String(res.mois)) ? res.mois : (C.months.filter((m) => m.heures > 0).at(-1)?.key || L.todayIso().slice(0, 7)), hs: num(res.heures_sup_brut), hsN: num(res.heures_sup_nombre), repas: num(res.repas_brut), reposR: num(res.repos_r), lignes: Array.isArray(res.lignes) ? res.lignes.filter((l) => l && typeof l.libelle === 'string').slice(0, 20) : [] }
      out.innerHTML = `<p class="sm"><span class="tag t0">Fiche de paie reconnue</span> ${esc(resume)}</p><div id="pay-out"></div>`
      renderPayResult(); return
    }
    if (imKind === 'autre') {
      out.innerHTML = `<p class="sm"><span class="tag">Pas un planning ni une fiche de paie</span> ${esc(resume)}</p><p class="sm mut" style="margin-top:8px">Tu peux la garder comme preuve dans l'onglet Preuves.</p>`
      $('#dlgFoot').innerHTML = '<button type="button" class="btn pri" data-act="toProofs" style="flex:1">Aller aux preuves</button><button class="btn" value="cancel">Fermer</button>'; return
    }
    imRows = (Array.isArray(res.jours) ? res.jours : []).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x?.date)) && L.parseTime(x.arrivee) != null && L.parseTime(x.depart) != null).map((x) => ({ date: x.date, arr: L.fmtClock(L.parseTime(x.arrivee)), dep: L.fmtClock(L.parseTime(x.depart)) })).sort((a, b) => (a.date < b.date ? -1 : 1))
    const conflict = (r) => { const e = S.days[r.date] || {}; return imKind === 'pointage' ? (e.arr && (e.arr !== r.arr || e.dep !== r.dep) ? `déjà pointé ${e.arr} → ${e.dep || '?'}` : '') : (e.planArr && (e.planArr !== r.arr || e.planDep !== r.dep) ? `prévu avant ${e.planArr} → ${e.planDep}` : '') }
    out.innerHTML = imRows.length ? `<p class="sm"><span class="tag t0">${imKind === 'planning' ? 'Planning reconnu' : 'Pointage reconnu'}</span> ${esc(resume)}</p>
      <div class="chips" role="group" aria-label="Enregistrer comme" style="margin-top:10px"><button type="button" class="chip" data-act="imAs" data-v="plan" aria-pressed="${imKind === 'planning'}">Horaires prévus</button><button type="button" class="chip" data-act="imAs" data-v="real" aria-pressed="${imKind !== 'planning'}">Heures faites</button></div>
      <div class="list" style="margin-top:10px">${imRows.map((r, i) => { const c = conflict(r); return `<label class="check zone"><input type="checkbox" data-i="${i}" checked><span style="text-transform:capitalize;flex:1">${esc(L.fmtDateLong(r.date))}${c ? `<br><span class="xs" style="color:var(--t2);text-transform:none">${esc(c)} : sera remplacé</span>` : ''}</span><b class="tnum">${esc(r.arr)} → ${esc(r.dep)}</b></label>` }).join('')}</div>`
      : '<p class="sm" style="color:var(--bad)">Je n’ai trouvé aucun horaire lisible. Essaie une photo plus nette, bien droite, ou indique ton prénom.</p>'
    if (imRows.length) $('#dlgFoot').innerHTML = `<button type="button" class="btn pri" data-act="imSave" style="flex:1">Enregistrer ${imRows.length} journée(s)</button><button class="btn" value="cancel">Fermer</button>`
  } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'cancelled') out.innerHTML = `<p class="sm" style="color:var(--bad)">${esc(sampleError(e?.code))}</p>` }
  finally { dlgCtl = null }
}
async function savePlanning() {
  const asPlan = document.querySelector('[data-act=imAs][data-v=plan]')?.getAttribute('aria-pressed') === 'true'
  const keep = (imRows || []).filter((_, i) => document.querySelector(`#im-out input[data-i="${i}"]`)?.checked)
  dlg.close()
  try {
    const snap = keep.map((r) => [r.date, S.days[r.date] ? { ...S.days[r.date] } : null])
    for (const r of keep) { const cur = S.days[r.date] || {}; await store.saveDay(r.date, asPlan ? { ...cur, planArr: r.arr, planDep: r.dep } : { ...cur, arr: r.arr, dep: r.dep }) }
    const before = snap
    toast(`${keep.length} journée(s) ${asPlan ? 'prévue(s)' : 'pointée(s)'} enregistrée(s)`, 'Annuler', async () => { for (const [d, e] of before) await store.saveDay(d, e).catch(() => {}) })
  } catch (x) { toast(failMsg(x)) }
}

// ---------------------------------------------------------------- fiche de paie en photo → comparaison
let payRead = null
async function openPayslip() {
  payRead = null
  openDialog('Lire ma fiche de paie', `
    <p class="mut sm">Envoie ta fiche de paie en PDF, ou prends-la en photo bien à plat. Claude lit les heures sup et les repas payés, puis les compare à ce que tu as pointé.</p>
    <label class="f" for="pay-file">Fiche de paie (PDF ou photo)<input id="pay-file" type="file" accept="image/*,application/pdf,.pdf" class="x"></label>
    <p id="pay-note" class="xs mut"></p><img id="pay-prev" class="photo" alt="" hidden><div id="pay-out"></div>`, '<button type="button" class="btn pri" data-act="payRead" style="flex:1">Lire la fiche</button><button class="btn" value="cancel">Fermer</button>')
  $('#pay-file').addEventListener('change', (ev) => { const f = ev.target.files?.[0]; if (f) { $('#pay-out').innerHTML = ''; showPreview(f, $('#pay-prev'), $('#pay-note')) } })
  if (!(await photoCapable())) $('#pay-out').innerHTML = '<p class="sm" style="color:var(--bad)">La lecture de photo marche seulement depuis claude.ai, connecté.</p>'
}
async function readPayslip() {
  const f = $('#pay-file')?.files?.[0], out = $('#pay-out')
  if (!f) { out.innerHTML = '<p class="sm" style="color:var(--bad)">Choisis d’abord une photo ou un PDF.</p>'; return }
  const s = await photoCapable(); if (!s) { out.innerHTML = '<p class="sm" style="color:var(--bad)">La lecture de photo marche seulement depuis claude.ai, connecté.</p>'; return }
  out.innerHTML = '<p class="sm mut">Lecture en cours…</p>'
  dlgCtl = new AbortController()
  try {
    const r = await s.json(`Cette image (une ou plusieurs pages) est une fiche de paie française (convention HCR : hôtels, cafés, restaurants). Nous sommes le ${L.todayIso()}.
Lis la période de paie et les lignes suivantes, en montants BRUTS (colonne « gain » ou « à payer ») :
- heures supplémentaires ou complémentaires (toutes majorations confondues : 10 %, 20 %, 25 %, 50 %…), somme des montants et somme des heures ;
- repas : indemnité de repas ou avantage en nature nourriture (montant ajouté au brut, pas la retenue) ;
- salaire brut total.
Réponds uniquement en JSON : {"mois":"AAAA-MM","heures_sup_brut":nombre ou null,"heures_sup_nombre":nombre ou null,"repas_brut":nombre ou null,"salaire_brut":nombre ou null,"repos_r":nombre ou null,"lignes":[{"libelle":"…","montant":nombre}]}. "repos_r" = le solde du compteur « Repos R » (ou repos compensateur / récupération) en heures, en bas de la fiche, avec son signe, sinon null. Dans "lignes", recopie seulement les lignes d'heures sup et de repas utilisées. Mets null si une valeur n'est pas lisible.`, { images: await imagesOf(f), signal: dlgCtl.signal, cache: false })
    if (!r || typeof r !== 'object') throw { code: 'invalid_json' }
    payRead = { mois: /^\d{4}-\d{2}$/.test(String(r.mois)) ? r.mois : (C.months.filter((m) => m.heures > 0).at(-1)?.key || L.todayIso().slice(0, 7)), hs: num(r.heures_sup_brut), hsN: num(r.heures_sup_nombre), repas: num(r.repas_brut), reposR: num(r.repos_r), lignes: Array.isArray(r.lignes) ? r.lignes.filter((l) => l && typeof l.libelle === 'string').slice(0, 20) : [] }
    renderPayResult()
  } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'cancelled') out.innerHTML = `<p class="sm" style="color:var(--bad)">${esc(sampleError(e?.code))}</p>` }
  dlgCtl = null
}
function renderPayResult() {
  const r = payRead, out = $('#pay-out'); if (!r || !out) return
  const opts = [...new Set([r.mois, ...C.months.filter((m) => m.heures > 0).map((m) => m.key)])].sort().reverse()
  const m = C.months.find((x) => x.key === r.mois)
  const paid = L.round2((r.hs || 0) + (r.repas || 0))
  out.innerHTML = `<div class="calc">
    <label class="f" for="pay-month">Mois de la fiche<span class="in"><select id="pay-month">${opts.map((k) => `<option value="${k}" ${k === r.mois ? 'selected' : ''}>${esc(L.monthLabel(k))}</option>`).join('')}</select></span></label>
    <div class="kv" style="margin-top:10px">${[['Heures sup payées', r.hs != null ? `${fmtEur(r.hs)}${r.hsN ? ` · ${show(r.hsN)} h` : ''}` : 'non trouvées'], ['Repas payés', r.repas != null ? fmtEur(r.repas) : 'non trouvés'], ...(r.reposR != null ? [['Repos R sur la fiche', `${show(r.reposR)} h`]] : []), ...(m ? [['Heures sup selon ton suivi', `${fmtEur(m.hsBrut)} · ${fmtHM(m.hs)}`], ['Repas selon ton suivi', `${fmtEur(m.repasBrut)} · ${m.repas}`]] : [])].map(([k, v]) => `<div class="zone" style="background:var(--bg)"><p class="xs mut">${esc(k)}</p><p class="val">${esc(v)}</p></div>`).join('')}</div>
    ${r.lignes.length ? `<details style="margin-top:10px"><summary class="sm"><b>Lignes lues sur la fiche</b></summary>${r.lignes.map((l) => `<p class="sm row between"><span>${esc(l.libelle)}</span><span class="tnum">${esc(fmtEur(Number(l.montant) || 0))}</span></p>`).join('')}</details>` : ''}
    <div style="margin-top:10px">${field('pay-paid', 'Total payé (heures sup + repas, brut) : vérifie et corrige si besoin', show(paid), '€')}</div>
    <p id="pay-cmp" class="sm" style="margin-top:8px"></p>
    <p class="xs mut" style="margin-top:6px">Lecture automatique : vérifie toujours les montants avec ta fiche avant d'enregistrer.</p></div>`
  const cmp = () => { const mm = C.months.find((x) => x.key === $('#pay-month').value), v = num($('#pay-paid').value); $('#pay-cmp').innerHTML = mm && v != null ? `Dû selon ton suivi : <b>${esc(fmtEur(mm.totalBrut))}</b> · ${v - mm.totalBrut >= -0.5 ? '<span class="tag ok">Tout est payé</span>' : `<span class="tag bad">Il manque ${esc(fmtEur(mm.totalBrut - v))}</span>`}` : 'Aucune heure pointée ce mois-là : impossible de comparer.' }
  $('#pay-month').addEventListener('change', cmp); $('#pay-paid').addEventListener('input', cmp); cmp()
  $('#dlgFoot').innerHTML = '<button type="button" class="btn pri" data-act="paySave" style="flex:1">Enregistrer pour ce mois</button><button class="btn" value="cancel">Fermer</button>'
}
async function savePayslip() {
  const key = $('#pay-month')?.value, v = num($('#pay-paid')?.value)
  if (!key || v == null) { toast('Montant invalide'); return }
  const file = $('#im-file')?.files?.[0] || $('#pay-file')?.files?.[0]
  const r = payRead, fiche = r ? { hs: r.hs ?? '', hsN: r.hsN ?? '', repas: r.repas ?? '', reposR: r.reposR ?? '', lignes: (r.lignes || []).map((l) => ({ libelle: String(l.libelle).slice(0, 80), montant: Number(l.montant) || 0 })), lu: L.todayIso() } : null
  const m = C.months.find((x) => x.key === key)
  dlg.close()
  try {
    let proof = S.months[key]?.preuve || ''
    if (file) {
      const assets = await cap('assets')
      if (assets) {
        const up = await assets.upload(file)
        proof = `fp${key.replace('-', '')}`
        await store.saveProof(proof, { date: L.addDays(`${L.addMonths(key, 1)}-01`, -1), type: 'Fiche de paie', desc: `Fiche de paie de ${L.monthLabel(key)} : ${fiche?.hs != null && fiche.hs !== '' ? `heures sup ${fmtEur(fiche.hs)}` : 'heures sup non lues'}, ${fiche?.repas != null && fiche.repas !== '' ? `repas ${fmtEur(fiche.repas)}` : 'repas non lus'}, total retenu ${fmtEur(v)}${m ? ` · dû selon le suivi ${fmtEur(m.totalBrut)}` : ''}`, fichier: file.name || '', photo: up.id, photoType: up.contentType || file.type })
      }
    }
    await store.saveMonth(key, { ...(S.months[key] || {}), paye: v, ...(fiche ? { fiche } : {}), ...(r?.reposR != null ? { reposR: r.reposR } : {}), ...(proof ? { preuve: proof } : {}), ...(m ? { duAuMoment: L.round2(m.totalBrut) } : {}) })
    toast(proof ? 'Fiche de paie enregistrée et archivée dans tes preuves' : 'Fiche de paie enregistrée')
  } catch (x) { toast(failMsg(x)) }
}

// ---------------------------------------------------------------- Google Sheet relié
const SHEET_TABS = { jours: 'Jours', semaines: 'Semaines', mois: 'Mois' }
let sheetState = { busy: false, msg: '', bad: false }, sheetTimer = null
const sheetIdFrom = (v) => { const m = String(v || '').match(/\/d\/([A-Za-z0-9_-]{20,})/) || String(v || '').trim().match(/^([A-Za-z0-9_-]{20,})$/); return m ? m[1] : '' }
const canSheet = () => store.state.mode === 'cloud' && store.state.canWrite && !!P.gsheet
function stampNow() { const d = new Date(); return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` }
function hashStr(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return String(h >>> 0) }
const SHEET_ERR = {
  needs_reauth: 'Google demande de te reconnecter : ouvre Réglages, Connecteurs, Google Sheets dans Claude.',
  server_not_connected: 'Google Sheets n’est pas connecté à ton compte Claude.',
  approval_required: 'Autorise l’accès à Google Sheets dans la fenêtre de Claude, puis réessaie.',
  denied: 'Accès à Google Sheets refusé. Tu peux réessayer quand tu veux.',
  not_in_manifest: 'Cette version du site n’a pas le droit d’écrire dans Google Sheets.',
  rate_limited: 'Trop de mises à jour d’un coup : nouvel essai dans une minute.',
  server_unavailable: 'Google Sheets ne répond pas pour l’instant : nouvel essai bientôt.',
  timeout: 'Google Sheets a mis trop de temps à répondre : nouvel essai bientôt.',
  tool_error: 'Google a refusé l’écriture : vérifie que le tableau existe encore et que les onglets Jours, Semaines et Mois n’ont pas été renommés.',
}
async function syncSheet(manual = false) {
  clearTimeout(sheetTimer)
  if (!P.gsheet) { if (manual) toast('Ajoute d’abord le lien de ton Google Sheet'); return }
  if (store.state.mode !== 'cloud' || !store.state.canWrite) { if (manual) toast('La synchro marche depuis claude.ai, pour la propriétaire du site'); return }
  if (sheetState.busy) return
  const t = L.sheetTables(C, P, stampNow())
  const body = JSON.stringify([t.jours.slice(2), t.semaines.slice(2), t.mois.slice(2)])
  const h = hashStr(P.gsheet + body)
  if (!manual && h === prefs.sheetHash) return
  const mcp = await cap('mcp')
  if (!mcp) { sheetState = { busy: false, msg: 'La synchro marche seulement depuis claude.ai.', bad: true }; if (manual) toast(sheetState.msg); renderSheetPanel(); return }
  sheetState = { busy: true, msg: 'Envoi vers Google Sheets…', bad: false }; renderSheetPanel()
  try {
    const id = P.gsheet
    await mcp.callTool('Google Sheets', 'batch_clear_values', { spreadsheetId: id, ranges: Object.values(SHEET_TABS).map((n) => `'${n}'!A1:Z2000`) })
    for (const [k, n] of Object.entries(SHEET_TABS)) await mcp.callTool('Google Sheets', 'update_values', { spreadsheetId: id, range: `'${n}'!A1`, values: t[k].map((r) => r.map((v) => (v == null ? '' : v))) })
    prefs.sheetHash = h; prefs.sheetAt = stampNow(); savePrefs()
    sheetState = { busy: false, msg: `Synchronisé le ${prefs.sheetAt}`, bad: false }
    if (manual) toast('Google Sheet mis à jour')
  } catch (e) {
    const code = e?.code || 'tool_error'
    sheetState = { busy: false, msg: SHEET_ERR[code] || 'La synchro n’a pas marché. Réessaie dans un moment.', bad: true }
    if (manual) toast(sheetState.msg)
    if (['rate_limited', 'server_unavailable', 'timeout'].includes(code) && prefs.autoSheet) sheetTimer = setTimeout(() => syncSheet(false), 60000)
  }
  renderSheetPanel(); renderSync()
}
function scheduleSheet() { if (!prefs.autoSheet || !canSheet()) return; clearTimeout(sheetTimer); sheetTimer = setTimeout(() => syncSheet(false), 5000) }
function sheetPanel() {
  if (standalone()) return soloNote('La synchro avec Google Sheet')
  const st = sheetState.msg || (prefs.sheetAt ? `Dernière synchro : ${prefs.sheetAt}` : P.gsheet ? 'Pas encore synchronisé depuis cet appareil.' : 'Aucun tableau relié.')
  return `<section class="panel" id="sheetPanel"><div class="row between"><h2>${icon('sheet')}Google Sheet relié</h2><span class="tag ${P.gsheet ? (sheetState.bad ? 'bad' : 'ok') : ''}">${P.gsheet ? (sheetState.bad ? 'à vérifier' : 'relié') : 'non relié'}</span></div>
    <p class="sm mut" style="margin-top:6px">Ton tableau « Suivi d’heures et repas » se remplit tout seul : onglets Jours, Semaines et Mois réécrits quelques secondes après chaque changement. Les autres onglets (accueil, simulateur d’heures sup, sources, comparatif des conventions) restent à toi.</p>
    <p class="sm" id="sheetMsg" style="margin-top:10px;${sheetState.bad ? 'color:var(--bad)' : ''}">${sheetState.busy ? '<span class="pulse"></span>' : ''}${esc(st)}</p>
    <div class="row" style="margin-top:12px">
      ${P.gsheet ? `<button class="btn pri" data-act="sheetSync" ${sheetState.busy ? 'disabled' : ''}>${icon('sync')}Synchroniser maintenant</button><button class="btn" data-act="sheetOpen">${icon('sheet')}Ouvrir le tableau</button>` : ''}
      <label class="check" style="margin:0"><input type="checkbox" id="o-sheet" ${prefs.autoSheet ? 'checked' : ''}>Synchro automatique</label>
    </div>
    <details style="margin-top:12px"><summary class="sm"><b>${P.gsheet ? 'Changer de tableau' : 'Relier un tableau'}</b></summary>
      <div class="row" style="margin-top:8px;align-items:flex-end">${field('o-gsheet', 'Lien du Google Sheet', P.gsheet ? `https://docs.google.com/spreadsheets/d/${P.gsheet}/edit` : '', '', 'inputmode="url" placeholder="https://docs.google.com/spreadsheets/d/…"')}<button class="btn" data-act="sheetLink">Relier</button></div>
      <p class="xs mut" style="margin-top:6px">Le tableau doit avoir des onglets nommés Jours, Semaines et Mois. Numbers sur iPhone ou Mac peut ouvrir ce Google Sheet (Fichier, Exporter en Excel) ou le fichier Excel ci-dessous.</p></details>
  </section>`
}
function renderSheetPanel() { const el = $('#sheetPanel'); if (el && !el.contains(document.activeElement)) el.outerHTML = sheetPanel() }
async function saveSheetLink() {
  const raw = $('#o-gsheet')?.value.trim(), id = raw ? sheetIdFrom(raw) : ''
  if (raw && !id) { toast('Lien Google Sheet non reconnu'); return }
  try { const { gsheet: _old, ...rest } = P; await store.saveParams(id ? { ...rest, gsheet: id } : rest); prefs.sheetHash = ''; savePrefs(); toast(id ? 'Tableau relié' : 'Tableau délié'); if (id) syncSheet(true) } catch (x) { toast(failMsg(x)) }
}
document.addEventListener('change', (e) => { if (e.target.id === 'o-sheet') { prefs.autoSheet = e.target.checked; savePrefs(); if (prefs.autoSheet) scheduleSheet() } })

// ---------------------------------------------------------------- exports
const loadXLSX = () => (window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, ko) => {
  const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
  s.onload = () => ok(window.XLSX); s.onerror = () => ko(new Error('xlsx')); document.head.append(s)
}))
async function exportXlsx() {
  toast('Préparation du fichier Excel…')
  try {
    const X = await loadXLSX()
    const wb = X.utils.book_new()
    const add = (name, rows, cols) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = cols.map((w) => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name) }
    const days = [...C.days.values()].filter((d) => d.worked || d.plan || d.entry.type || d.entry.rem)
    add('Jours', [['Date', 'Jour', 'Arrivée', 'Départ', 'Type', 'Heures', 'Repas', 'Pause (min)', 'Nuit (h)', 'Prévu arrivée', 'Prévu départ', 'Pourboires', 'Remarque'],
      ...days.map((d) => [d.date, L.dayName(d.date), d.entry.arr || '', d.entry.dep || '', d.entry.type || '', d.worked ? d.heures : '', d.repas || '', d.pause || '', d.nuit || '', d.entry.planArr || '', d.entry.planDep || '', d.tips || '', d.entry.rem || ''])], [11, 10, 8, 8, 12, 8, 7, 9, 8, 10, 10, 10, 50])
    add('Semaines', [['Lundi', 'Dimanche', 'Heures', 'Total saisi', 'Heures sup', '+10 %', '+20 %', '+50 %', 'Heures sup (€)', 'Repas', 'Repas (€)', 'Total brut (€)', 'Nuit (h)', 'Alertes', 'Remarque'],
      ...C.weeks.filter((w) => w.hasData).map((w) => [w.lundi, w.dimanche, w.heures, w.override ? 'oui' : '', w.hs, w.h1, w.h2, w.h3, L.round2(w.brut), w.repas, L.round2(w.repasBrut), L.round2(w.totalBrut), w.nuit, w.alerts.join(' ; '), w.entry.rem || ''])], [11, 11, 8, 10, 10, 7, 7, 7, 12, 7, 10, 12, 8, 40, 40])
    add('Mois', [['Mois', 'Heures', 'Heures sup', 'Heures sup (€)', 'Repas', 'Repas (€)', 'Total dû (€)', 'Payé (€)', 'Écart (€)'],
      ...C.months.filter((m) => m.heures > 0 || m.paye != null).map((m) => [L.monthLabel(m.key), L.round2(m.heures), L.round2(m.hs), L.round2(m.hsBrut), m.repas, L.round2(m.repasBrut), L.round2(m.totalBrut), m.paye ?? '', m.ecart != null ? L.round2(m.ecart) : ''])], [16, 9, 10, 13, 7, 10, 12, 10, 10])
    add('Preuves', [['Date', 'Type', 'Description', 'Fichier'], ...Object.values(S.proofs).map((p) => [p.date || '', p.type || '', p.desc || '', p.fichier || ''])], [11, 16, 60, 16])
    add('Réglages', [['Réglage', 'Valeur'], ...Object.entries(P).map(([k, v]) => [k, typeof v === 'boolean' ? (v ? 'oui' : 'non') : v])], [16, 10])
    const buf = X.write(wb, { type: 'array', bookType: 'xlsx' })
    const r = await offerDownload(`suivi-heures-${L.todayIso()}.xlsx`, new Blob([buf]))
    if (r === 'unavailable') toast("Le téléchargement n'est pas disponible ici")
  } catch { toast("Impossible de préparer le fichier Excel. Vérifie ta connexion.") }
}
// relevé d'heures du mois : un document à part, imprimable ou à enregistrer en PDF depuis le navigateur
async function exportReleve(key) {
  const m = C.months.find((x) => x.key === key); if (!m) return
  const rows = m.weeks.flatMap((w) => w.days.filter((d) => d.worked || d.entry.type).map((d) => `<tr><td>${esc(cap1(L.fmtDateLong(d.date)))}</td><td>${esc(d.entry.arr || '')}</td><td>${esc(d.entry.dep || '')}</td><td>${d.worked ? d.pause : ''}</td><td class="n">${d.worked ? esc(fmtHM(d.heures)) : esc(d.entry.type)}</td><td class="n">${d.worked ? d.repas : ''}</td><td>${esc(d.entry.rem || '')}</td></tr>`).join('') + `<tr class="w"><td colspan="4">Semaine du ${L.fmtDate(w.lundi)} au ${L.fmtDate(w.dimanche)}${w.override ? ' (total saisi)' : ''}</td><td class="n">${esc(fmtHM(w.heures))}</td><td class="n">${w.repas}</td><td>${w.hs ? `dont ${esc(fmtHM(w.hs))} d'heures sup : ${esc(fmtEur(w.brut))}` : ''}</td></tr>`).join('')
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Relevé d'heures ${esc(L.monthLabel(key))}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px}h1{font-size:22px;margin:0 0 4px}p{margin:0 0 16px;color:#555}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}th{font-size:12px;color:#555}.n{text-align:right;white-space:nowrap}tr.w td{background:#f3f5fb;font-weight:600}.tot{margin-top:18px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.tot div{border:1px solid #ddd;border-radius:8px;padding:10px}.tot b{display:block;font-size:18px}.sig{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:48px}.sig div{border-top:1px solid #999;padding-top:6px;color:#555}@media print{body{margin:12mm}}</style></head><body>
  <h1>Relevé d'heures · ${esc(L.monthLabel(key))}</h1><p>Convention HCR · taux horaire brut ${esc(fmtEur(P.taux))} · base ${fmtN(P.base)} h par semaine · repas ${esc(fmtEur(P.repas))} · pause de ${P.pause} min retirée par repas${P.pause6h ? ', 20 min dès 6 h de travail sans repas' : ''}</p>
  <table><thead><tr><th>Jour</th><th>Arrivée</th><th>Départ</th><th>Pause (min)</th><th class="n">Heures</th><th class="n">Repas</th><th>Remarque</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="tot"><div>Heures travaillées<b>${esc(fmtHM(m.heures))}</b></div><div>Heures sup<b>${esc(fmtHM(m.hs))} · ${esc(fmtEur(m.hsBrut))}</b></div><div>Repas<b>${m.repas} · ${esc(fmtEur(m.repasBrut))}</b></div><div>Total dû (brut)<b>${esc(fmtEur(m.totalBrut))}</b></div></div>
  ${m.paye != null ? `<p style="margin-top:14px">Payé sur la fiche de paie : ${esc(fmtEur(m.paye))} · écart : ${esc(fmtEur(m.ecart))}</p>` : ''}
  <div class="sig"><div>Signature du salarié</div><div>Signature de l'employeur</div></div>
  <p style="margin-top:24px;font-size:12px">Établi le ${esc(L.fmtDateLong(L.todayIso()))} à partir du suivi d'heures Aurora. Ouvrir dans un navigateur puis Imprimer (ou Enregistrer en PDF).</p></body></html>`
  const r = await offerDownload(`releve-heures-${key}.html`, html)
  if (r === 'unavailable') toast("Le téléchargement n'est pas disponible ici")
}
// ---------------------------------------------------------------- lettre de réclamation
const LETTRE_KEY = 'aurora-lettre'
function openLettre(key) {
  const m = C.months.find((x) => x.key === key); if (!m) return
  let v = {}; try { v = JSON.parse(localStorage.getItem(LETTRE_KEY) || '{}') } catch { /* rien */ }
  const proofs = Object.entries(S.proofs).filter(([, p]) => p.date && m.weeks.some((w) => p.date >= w.lundi && p.date <= w.dimanche))
  openDialog(`Lettre de réclamation · ${L.monthLabel(key)}`, `
    <p class="sm mut">Il manque <b style="color:var(--bad)">${esc(fmtEur(-m.ecart))}</b> brut sur ta fiche de ${esc(L.monthLabel(key))}. Complète ces champs une fois : ils restent sur cet appareil.</p>
    <div class="grid g2">${field('lt-nom', 'Ton prénom et nom', v.nom || '', '', 'inputmode="text" autocomplete="name"')}${field('lt-poste', 'Ton poste', v.poste || 'Employé polyvalent', '', 'inputmode="text"')}</div>
    ${field('lt-emp', "Nom de l'employeur", v.emp || '', '', 'inputmode="text"')}
    ${field('lt-ville', 'Ville', v.ville || '', '', 'inputmode="text"')}
    <p class="xs mut">${proofs.length ? `${proofs.length} preuve(s) de ce mois seront citées en annexe.` : 'Aucune preuve enregistrée pour ce mois : ajoute-en dans Preuves pour appuyer ta demande.'}</p>
    <div class="zone sm"><b>Conseils</b><br>Remets la lettre en main propre contre signature, ou envoie-la en recommandé avec accusé de réception. Garde une copie. Tu as 3 ans pour réclamer un salaire (Code du travail, L3245-1). En cas de doute : 0 806 000 126 (gratuit).</div>`,
    `<button type="button" class="btn pri" data-act="lettreGo" data-key="${esc(key)}" style="flex:1">${icon('down')}Créer la lettre</button><button class="btn" value="cancel">Fermer</button>`)
}
async function exportLettre(key) {
  const m = C.months.find((x) => x.key === key); if (!m) return
  const v = { nom: $('#lt-nom').value.trim(), poste: $('#lt-poste').value.trim(), emp: $('#lt-emp').value.trim(), ville: $('#lt-ville').value.trim() }
  try { localStorage.setItem(LETTRE_KEY, JSON.stringify(v)) } catch { /* rien */ }
  const proofs = Object.values(S.proofs).filter((p) => p.date && m.weeks.some((w) => p.date >= w.lundi && p.date <= w.dimanche)).sort((a, b) => (a.date < b.date ? -1 : 1))
  const dateY = (iso) => `${L.fmtDateLong(iso).replace(/^\S+ /, '')} ${iso.slice(0, 4)}`.replace(/(\d{4}) \1$/, '$1')
  const emb = C.embauche ? dateY(C.embauche) : ''
  const pct = (r) => `${Math.round(r * 100)} %`
  const rows = m.weeks.filter((w) => w.heures > 0).map((w) => `<tr><td>${L.fmtDate(w.lundi)} → ${L.fmtDate(w.dimanche)}</td><td class="n">${esc(fmtHM(w.heures))}</td><td class="n">${esc(fmtHM(w.h1))}</td><td class="n">${esc(fmtHM(w.h2))}</td><td class="n">${esc(fmtHM(w.h3))}</td><td class="n">${esc(fmtEur(w.brut))}</td><td class="n">${w.repas}</td><td class="n">${esc(fmtEur(w.totalBrut))}</td></tr>`).join('')
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Demande de régularisation ${esc(L.monthLabel(key))}</title><style>body{font:15px/1.6 Georgia,serif;color:#111;max-width:720px;margin:40px auto;padding:0 24px}.hd{display:flex;justify-content:space-between;gap:24px;margin-bottom:28px}p{margin:0 0 12px}h2{font:600 15px system-ui,sans-serif;margin:28px 0 8px}table{width:100%;border-collapse:collapse;font:13px system-ui,sans-serif}th,td{border-bottom:1px solid #ddd;padding:6px}th{text-align:left;color:#555}.n{text-align:right;white-space:nowrap}.tot td{font-weight:700;background:#f3f5fb}.sig{margin-top:36px}ul{margin:0;padding-left:20px}@media print{body{margin:14mm auto}}</style></head><body>
  <div class="hd"><div><b>${esc(v.nom || '[Prénom Nom]')}</b><br>${esc(v.poste || '')}</div><div style="text-align:right"><b>${esc(v.emp || "[Nom de l'employeur]")}</b><br>À l'attention de la direction</div></div>
  <p style="text-align:right">${esc(v.ville || '[Ville]')}, le ${esc(dateY(L.todayIso()))}</p>
  <p><b>Objet : demande de régularisation des heures supplémentaires et indemnités de repas de ${esc(L.monthLabel(key))}</b></p>
  <p>Madame, Monsieur,</p>
  <p>Je travaille dans votre établissement${emb ? ` depuis le ${esc(emb)}` : ''}${v.poste ? ` au poste « ${esc(v.poste)} »` : ''}. J'ai comparé mon bulletin de paie de ${esc(L.monthLabel(key))} avec le relevé de mes horaires de travail. Il apparaît qu'une partie des sommes qui me sont dues n'a pas été réglée.</p>
  <p>Sur cette période, j'ai travaillé <b>${esc(fmtHM(m.heures))}</b>${m.hs > 0 ? `, dont <b>${esc(fmtHM(m.hs))} d'heures supplémentaires</b> : ${[[m.h1, P.r1], [m.h2, P.r2], [m.h3, P.r3]].filter(([h]) => h > 0).map(([h, r]) => `${esc(fmtHM(h))} majorées de ${pct(r)}`).join(', ')}, conformément à la convention collective des hôtels, cafés, restaurants (avenant n° 2 du 5 février 2007), soit <b>${esc(fmtEur(m.hsBrut))} brut</b> au taux horaire de ${esc(fmtEur(P.taux))}. S'y ajoutent` : `. Au titre de la convention collective des hôtels, cafés, restaurants, j'ai droit à`} <b>${m.repas} indemnité${m.repas > 1 ? 's' : ''} de repas</b> à ${esc(fmtEur(P.repas))}, soit ${esc(fmtEur(m.repasBrut))} brut${m.ferieBrut ? `, et ${esc(fmtEur(m.ferieBrut))} brut au titre du 1er mai travaillé` : ''}.</p>
  <p>Le total dû s'élève donc à <b>${esc(fmtEur(m.totalBrut))} brut</b>. Mon bulletin fait apparaître ${esc(fmtEur(m.paye))} brut pour ces éléments, soit un <b>écart de ${esc(fmtEur(-m.ecart))} brut</b> en ma défaveur.</p>
  <p>Je vous remercie de bien vouloir procéder à la régularisation de cette somme sur mon prochain bulletin de paie, ou, si vous estimez qu'elle n'est pas due, de m'indiquer par écrit les éléments sur lesquels vous vous fondez.</p>
  <p>Je reste disponible pour en parler et vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.</p>
  <div class="sig">${esc(v.nom || '[Prénom Nom]')}<br><br>Signature :</div>
  <h2>Annexe 1 · Détail par semaine (une semaine compte dans le mois de son dimanche)</h2>
  <table><thead><tr><th>Semaine</th><th class="n">Heures</th><th class="n">+${pct(P.r1)}</th><th class="n">+${pct(P.r2)}</th><th class="n">+${pct(P.r3)}</th><th class="n">Heures sup</th><th class="n">Repas</th><th class="n">Total dû</th></tr></thead><tbody>${rows}<tr class="tot"><td>Total</td><td class="n">${esc(fmtHM(m.heures))}</td><td class="n">${esc(fmtHM(m.h1))}</td><td class="n">${esc(fmtHM(m.h2))}</td><td class="n">${esc(fmtHM(m.h3))}</td><td class="n">${esc(fmtEur(m.hsBrut))}</td><td class="n">${m.repas}</td><td class="n">${esc(fmtEur(m.totalBrut))}</td></tr></tbody></table>
  <h2>Annexe 2 · Justificatifs disponibles</h2>
  ${proofs.length ? `<ul>${proofs.map((p) => `<li>${esc(L.fmtDate(p.date))} · ${esc(p.type || '')}${p.desc ? ` : ${esc(p.desc)}` : ''}${p.fichier ? ` (${esc(p.fichier)})` : ''}</li>`).join('')}</ul>` : '<p>Relevé d\'heures jour par jour disponible sur demande.</p>'}
  </body></html>`
  dlg.close()
  const r = await offerDownload(`lettre-reclamation-${key}.html`, html)
  if (r === 'unavailable') toast("Le téléchargement n'est pas disponible ici")
  else toast('Lettre prête : ouvre-la puis Imprimer ou Enregistrer en PDF')
}
async function exportCsv() {
  const r = await offerDownload(`mes-heures-${L.todayIso()}.csv`, '\ufeff' + L.toCsv(C))
  if (r === 'unavailable') toast("Le téléchargement n'est pas disponible ici")
}
const toDataUrl = (b) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(b) })
async function downloadBackup() {
  toast('Préparation de la sauvegarde…')
  const data = store.exportAll(), files = {}
  const ids = [...new Set(Object.values(S.proofs).map((p) => p.photo).filter(Boolean))]
  for (const id of ids) {
    try {
      const b = standalone() ? await getLocalFile(id) : await (await fetch(photoUrl(id))).blob()
      if (b && b.size < 15e6) files[id] = await toDataUrl(b)
    } catch { /* fichier introuvable : la preuve garde sa description */ }
  }
  const r = await offerDownload(`aurora-sauvegarde-${L.todayIso()}.json`, JSON.stringify({ ...data, files }))
  toast(r === 'saved' ? `Sauvegarde téléchargée${Object.keys(files).length ? ` avec ${Object.keys(files).length} fichier(s)` : ''}` : r === 'declined' ? 'Téléchargement annulé' : "Le téléchargement n'est pas disponible ici : utilise « Copier une sauvegarde »")
}
// ---------------------------------------------------------------- synchro iPhone ↔ Mac
// sur ton-nom.github.io, le dépôt de données est proposé tout seul : ton-nom/aurora-donnees
const defaultRepo = () => { const m = location.hostname.match(/^([\w-]+)\.github\.io$/i); return m ? `${m[1]}/aurora-donnees` : '' }
function syncPanel() {
  const on = sync.on(), st = sync.state
  return `<section class="panel" id="syncPanel"><div class="row between"><h2>${icon('sync')}Synchro iPhone ↔ Mac</h2><span class="tag ${on ? (st.bad ? 'bad' : 'ok') : ''}">${on ? (st.bad ? 'En panne' : 'Activée') : 'Pas activée'}</span></div>
    <p class="sm mut" style="margin-top:6px">Tes données sont rangées dans un dépôt GitHub <b>privé</b> à toi : chaque appareil connecté retrouve les mêmes heures, quelques secondes après chaque changement. Ça fait aussi une sauvegarde automatique, avec tout l'historique.</p>
    ${on ? `<p class="sm" id="syncMsg" style="margin-top:12px;${st.bad ? 'color:var(--bad)' : ''}">${st.busy ? '<span class="pulse"></span>' : ''}${esc(st.msg || 'Prête.')}</p>
      <p class="xs mut" style="margin-top:4px" id="syncPend">${syncPendHtml()}</p>
      <div class="row" style="margin-top:12px"><button class="btn pri" data-act="syncNow" ${st.busy ? 'disabled' : ''}>${icon('sync')}Synchroniser maintenant</button><button class="btn" data-act="syncOff">Déconnecter cet appareil</button></div>`
    : `<div class="grid g2" style="margin-top:12px">
        <label class="f" for="s-repo">Dépôt GitHub privé<span class="in"><input id="s-repo" class="x" value="${esc(defaultRepo())}" placeholder="ton-nom/aurora-donnees" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="url"></span></label>
        <label class="f" for="s-token">Clé GitHub<span class="in"><input id="s-token" class="x" type="password" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false"></span></label>
      </div>
      <p class="sm" id="syncMsg" style="margin-top:10px;color:var(--bad)">${st.bad ? esc(st.msg) : ''}</p>
      <div class="row" style="margin-top:8px"><button class="btn pri" data-act="syncConnect">${icon('sync')}Connecter cet appareil</button></div>
      <details class="item" style="margin-top:12px"><summary><b>Comment avoir la clé</b><span class="mut sm">5 minutes, une seule fois</span></summary><div class="body sm">
        <ol style="margin:0;padding-left:1.2em;display:grid;gap:6px">
          <li>Sur github.com, crée un dépôt <b>privé</b> nommé <b>aurora-donnees</b> (vide, sans README).</li>
          <li>Ta photo en haut à droite → <b>Settings</b> → <b>Developer settings</b> → <b>Personal access tokens</b> → <b>Fine-grained tokens</b> → <b>Generate new token</b>.</li>
          <li>Nom : Aurora. Expiration : la plus longue proposée.</li>
          <li><b>Repository access</b> : <b>Only select repositories</b> → <b>aurora-donnees</b>.</li>
          <li><b>Permissions</b> → <b>Contents</b> : <b>Read and write</b>. Rien d'autre.</li>
          <li><b>Generate token</b>, copie la clé (elle commence par github_pat_), colle-la ici sur chaque appareil.</li>
        </ol>
        <p class="xs mut" style="margin-top:8px">La clé reste dans ce navigateur, elle n'est jamais dans les sauvegardes. Ne la donne à personne : elle ne sert qu'à ce dépôt.</p></div></details>`}
  </section>`
}
function syncPendHtml() {
  const n = sync.pending()
  return `Dépôt : ${esc(sync.repo())}${n ? ` · <b style="color:var(--ink)">${n} changement${n > 1 ? 's' : ''} en attente d'envoi</b>${navigator.onLine ? '' : ' (pas de réseau)'}` : ''}`
}
function updSyncPanel() {
  const pd = $('#syncPend'); if (pd && sync?.on()) pd.innerHTML = syncPendHtml()
  const m = $('#syncMsg'); if (!m || !sync?.on()) return
  const st = sync.state
  m.style.color = st.bad ? 'var(--bad)' : ''; m.innerHTML = `${st.busy ? '<span class="pulse"></span>' : ''}${esc(st.msg || 'Prête.')}`
  const b = document.querySelector('[data-act=syncNow]'); if (b) b.disabled = st.busy
  const tag = $('#syncPanel .tag'); if (tag) { tag.className = `tag ${st.bad ? 'bad' : 'ok'}`; tag.textContent = st.bad ? 'En panne' : 'Activée' }
}
async function doSyncConnect() {
  const btn = document.querySelector('[data-act=syncConnect]'), out = $('#syncMsg')
  if (btn) btn.disabled = true; if (out) { out.style.color = ''; out.innerHTML = '<span class="pulse"></span>Connexion…' }
  try {
    await sync.connect($('#s-repo')?.value, $('#s-token')?.value)
    renderView()
    toast(sync.state.bad ? sync.state.msg : 'Synchro activée sur cet appareil')
  } catch (e) {
    if (out) { out.style.color = 'var(--bad)'; out.textContent = e?.message || 'La connexion n’a pas marché.' }
    if (btn) btn.disabled = false
  }
}

// ---------------------------------------------------------------- calendrier : rappels pour pointer, planning Skello
const upcomingShifts = () => {
  const today = L.todayIso()
  return Object.entries(S.days).filter(([d, e]) => d >= today && e.planArr && e.planDep && !e.arr && !(e.type && L.OFF_TYPES.includes(e.type)))
    .sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, e]) => ({ date, arr: e.planArr, dep: e.planDep, label: 'Travail' }))
}
function calPanel() {
  const all = upcomingShifts(), done = prefs.icsDone || {}, fresh = all.filter((x) => done[x.date] !== `${x.arr}-${x.dep}`)
  const st = prefs.icsStart === undefined ? 5 : prefs.icsStart, end = prefs.icsEnd !== false
  return `<section class="panel" id="calPanel"><h2>${icon('cal')}Calendrier et planning</h2>
    <p class="sm mut" style="margin-top:6px">Envoie tes services prévus dans le Calendrier de ton iPhone et de ton Mac, avec une alerte pour penser à pointer. Un site seul ne peut pas t'envoyer de notification : le Calendrier, si.</p>
    <p class="label" style="margin-top:14px">Alerte d'arrivée</p>
    <div class="chips" role="group" aria-label="Alerte d'arrivée">${[['0', 'À l’heure'], ['5', '5 min avant'], ['15', '15 min avant'], ['off', 'Aucune']].map(([v, l]) => `<button type="button" class="chip" data-act="icsAlert" data-v="${v}" aria-pressed="${String(st === null ? 'off' : st) === v}">${l}</button>`).join('')}</div>
    <label class="check" style="margin-top:8px"><input type="checkbox" data-act="icsEndT" ${end ? 'checked' : ''}>Alerte à l'heure de fin pour pointer le départ</label>
    <p class="sm" style="margin-top:10px">${all.length ? `${all.length} service(s) prévu(s) à venir${fresh.length < all.length ? `, dont ${fresh.length} pas encore envoyé(s) au Calendrier` : ''}.` : 'Aucun service prévu à venir : ajoute ton planning d’abord.'}</p>
    <div class="row" style="margin-top:10px">
      <button class="btn pri" data-act="icsExport" ${fresh.length ? '' : 'disabled'}>${icon('cal')}Ajouter ${fresh.length || ''} service(s) au Calendrier</button>
      ${fresh.length < all.length ? `<button class="btn" data-act="icsAll">Tout renvoyer</button>` : ''}
      <button class="btn" data-act="icsImport">${icon('down')}Importer un planning (.ics)</button>
    </div>
    <p class="xs mut" style="margin-top:8px">Conseil : fais-le depuis le Mac. Le fichier s'ouvre dans Calendrier, et iCloud l'envoie tout seul sur ton iPhone. Si un horaire change, supprime l'ancien service dans Calendrier avant de renvoyer.</p>
  </section>`
}
async function exportIcs(all) {
  const list = upcomingShifts(), done = { ...(prefs.icsDone || {}) }
  const pick = all ? list : list.filter((x) => done[x.date] !== `${x.arr}-${x.dep}`)
  if (!pick.length) { toast('Rien de nouveau à envoyer'); return }
  const st = prefs.icsStart === undefined ? 5 : prefs.icsStart
  const text = buildIcs(pick, { start: st, end: prefs.icsEnd !== false })
  const r = await offerDownload(`aurora-planning-${L.todayIso()}.ics`, text)
  if (r !== 'saved') { toast(r === 'declined' ? 'Téléchargement annulé' : "Le téléchargement n'est pas disponible ici"); return }
  for (const x of pick) done[x.date] = `${x.arr}-${x.dep}`
  for (const d of Object.keys(done)) if (d < L.addDays(L.todayIso(), -60)) delete done[d]
  prefs.icsDone = done; savePrefs(); renderView()
  toast(`${pick.length} service(s) prêts : ouvre le fichier pour les ajouter au Calendrier`)
}
let icsRows = []
function openIcsImport() {
  icsRows = []
  openDialog('Importer un planning', `<p class="sm mut">Choisis un fichier calendrier (.ics) exporté par Skello, Google Agenda ou Calendrier. Tes horaires y deviennent des services prévus : rien n'est pointé à ta place.</p>
    <label class="f" for="ics-file" style="margin-top:10px">Fichier .ics<input id="ics-file" type="file" accept=".ics,text/calendar" class="x"></label>
    <label class="f" for="ics-url" style="margin-top:10px">Ou un lien d'agenda (webcal:// ou https://)<span class="in"><input id="ics-url" class="x" placeholder="webcal://…" autocapitalize="off" spellcheck="false" inputmode="url"></span></label>
    <div id="ics-out" style="margin-top:12px"></div>`,
  '<button type="button" class="btn pri" data-act="icsRead" style="flex:1">Lire le planning</button><button class="btn" value="cancel">Fermer</button>')
}
async function readIcs() {
  const out = $('#ics-out'), f = $('#ics-file')?.files?.[0], url = $('#ics-url')?.value.trim()
  let text = ''
  try {
    if (f) text = await f.text()
    else if (url) {
      out.innerHTML = '<p class="sm"><span class="pulse"></span>Lecture du lien…</p>'
      try { const r = await fetch(url.replace(/^webcal:\/\//i, 'https://'), { cache: 'no-store' }); if (!r.ok) throw new Error(); text = await r.text() }
      catch { out.innerHTML = '<p class="sm" style="color:var(--bad)">Ce lien ne se laisse pas lire depuis le site. Ouvre-le dans Safari, enregistre le fichier .ics, puis choisis-le ici.</p>'; return }
    } else { out.innerHTML = '<p class="sm" style="color:var(--bad)">Choisis un fichier ou colle un lien.</p>'; return }
  } catch { out.innerHTML = '<p class="sm" style="color:var(--bad)">Ce fichier ne se lit pas.</p>'; return }
  const { shifts, skipped } = parseIcs(text)
  icsRows = shifts.filter((x) => !S.days[x.date]?.arr)
  const pointed = shifts.length - icsRows.length
  if (!shifts.length) { out.innerHTML = `<p class="sm" style="color:var(--bad)">Aucun service avec des horaires dans ce fichier.${skipped.length ? ` (${skipped.length} journée(s) de repos ou d'absence ignorée(s).)` : ''}</p>`; return }
  out.innerHTML = `<div class="list">${icsRows.map((x) => { const cur = S.days[x.date] || {}; const ch = cur.planArr && (cur.planArr !== x.arr || cur.planDep !== x.dep)
      return `<div class="check-item"><span class="sm" style="flex:1"><b style="text-transform:capitalize">${esc(L.dayName(x.date))}</b> ${esc(L.fmtDate(x.date))}</span><span class="sm tnum">${esc(x.arr)} → ${esc(x.dep)}</span>${ch ? `<span class="tag">remplace ${esc(cur.planArr)} → ${esc(cur.planDep)}</span>` : ''}${x.coupure ? '<span class="tag bad">coupure : vérifie</span>' : ''}</div>` }).join('')}</div>
    <p class="xs mut" style="margin-top:8px">${pointed ? `${pointed} jour(s) déjà pointé(s) laissé(s) tels quels. ` : ''}${skipped.length ? `${skipped.length} repos ou absence(s) ignoré(s).` : ''}</p>`
  $('#dlgFoot').innerHTML = `<button type="button" class="btn pri" data-act="icsSave" style="flex:1" ${icsRows.length ? '' : 'disabled'}>Enregistrer ${icsRows.length} service(s) prévu(s)</button><button class="btn" value="cancel">Fermer</button>`
}
async function saveIcs() {
  const b = document.querySelector('[data-act=icsSave]'); if (b) b.disabled = true
  for (const x of icsRows) { const cur = S.days[x.date] || {}; await store.saveDay(x.date, { ...cur, planArr: x.arr, planDep: x.dep }) }
  dlg.close(); toast(`${icsRows.length} service(s) prévu(s) ajouté(s)`); icsRows = []
}

function openRestore() {
  openDialog('Restaurer une sauvegarde', `<label class="f" for="rs-file">Fichier de sauvegarde (.json)<input id="rs-file" type="file" accept=".json,application/json" class="x"></label><p class="sm mut" style="margin-top:8px">Ou colle ici une sauvegarde copiée depuis Réglages. Les journées, semaines, mois et preuves qu'elle contient remplacent ceux des mêmes dates ; le reste ne bouge pas.</p><textarea id="rs-text" class="x zone" rows="10" placeholder="Colle la sauvegarde ici"></textarea><p id="rs-out" class="sm"></p>`,
    '<button type="button" class="btn pri" data-act="rsGo" style="flex:1">Restaurer</button><button class="btn" value="cancel">Fermer</button>')
}
async function doRestore() {
  let data
  const rf = $('#rs-file')?.files?.[0]
  try { data = JSON.parse(rf ? await rf.text() : $('#rs-text').value) } catch { $('#rs-out').textContent = 'Ce texte n’est pas une sauvegarde lisible.'; return }
  if (!data || typeof data !== 'object' || !data.days) { $('#rs-out').textContent = 'Ce texte n’est pas une sauvegarde d’Aurora.'; return }
  const btn = document.querySelector('[data-act="rsGo"]'); if (btn) btn.disabled = true
  let n = 0
  try {
    for (const [k, v] of Object.entries(data.days || {})) { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') { await store.saveDay(k, v); n++ } }
    for (const [k, v] of Object.entries(data.weeks || {})) { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') { await store.saveWeek(k, v); n++ } }
    for (const [k, v] of Object.entries(data.months || {})) { if (/^\d{4}-\d{2}$/.test(k) && v && typeof v === 'object') { await store.saveMonth(k, v); n++ } }
    for (const [k, v] of Object.entries(data.proofs || {})) { if (/^[\w-]{1,60}$/.test(k) && v && typeof v === 'object') { await store.saveProof(k, v); n++ } }
    if (data.params && typeof data.params === 'object') await store.saveParams({ ...P, ...data.params })
    if (standalone() && data.files && typeof data.files === 'object') for (const [id, u] of Object.entries(data.files)) { if (/^[\w-]{1,80}$/.test(id) && typeof u === 'string' && u.startsWith('data:')) { await saveLocalFile(id, await (await fetch(u)).blob()); localUrls.delete(id); n++ } }
    dlg.close(); renderView(); toast(`${n} élément(s) restauré(s)`)
  } catch (x) { $('#rs-out').textContent = failMsg(x); if (btn) btn.disabled = false }
}

// ---------------------------------------------------------------- palette de commandes (Ctrl K / ⌘ K)
const cmd = $('#cmd'), isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
$('#cmdKey').textContent = isMac ? '⌘ K' : 'Ctrl K'
const ROUTE_NAMES = { apercu: 'Aperçu', jours: 'Journées', calendrier: 'Calendrier', semaines: 'Semaines', mois: 'Mois', analyse: 'Analyse', preuves: 'Preuves', assistant: 'Assistant', reglages: 'Réglages' }
let cmdSel = 0, cmdItems = []
function cmdBuild(q) {
  const cur = L.todayIso().slice(0, 7)
  const acts = [
    { g: 'Actions', t: "Saisir la journée d'aujourd'hui", k: 'N', run: () => openDay(L.todayIso()) },
    { g: 'Actions', t: 'Pointer maintenant', k: 'P', run: punch },
    { g: 'Actions', t: 'Ajouter une photo (planning, pointage, fiche de paie)', run: openImport, claude: true },
    { g: 'Actions', t: 'Synchroniser le Google Sheet', run: () => syncSheet(true), claude: true },
    { g: 'Actions', t: 'Saisir le planning prévu de la semaine', run: () => { ui.quick = 'plan'; gotoRoute('jours') } },
    { g: 'Actions', t: 'Importer un planning (.ics)', run: openIcsImport },
    { g: 'Actions', t: 'Ajouter mes services au Calendrier', run: () => exportIcs(false) },
    ...(sync?.on() ? [{ g: 'Actions', t: 'Synchroniser iPhone ↔ Mac maintenant', run: () => sync.now() }] : []),
    { g: 'Actions', t: 'Télécharger une sauvegarde', run: downloadBackup },
    ...C.months.filter((m) => m.ecart != null && m.ecart < -0.5).map((m) => ({ g: 'Actions', t: `Lettre de réclamation : ${L.monthLabel(m.key)}`, run: () => openLettre(m.key) })),
    { g: 'Actions', t: 'Passer en mode clair', run: () => { prefs.theme = 'clair'; savePrefs(); applyTheme() } },
    { g: 'Actions', t: 'Passer en mode sombre', run: () => { prefs.theme = 'sombre'; savePrefs(); applyTheme() } },
    { g: 'Actions', t: 'Lire ma fiche de paie en photo', run: openPayslip, claude: true },
    { g: 'Actions', t: "Relevé d'heures du mois", run: () => exportReleve(C.months.some((m) => m.key === cur) ? cur : C.months.at(-1)?.key) },
    { g: 'Actions', t: 'Télécharger le tableau Excel', run: exportXlsx },
    { g: 'Actions', t: 'Télécharger le fichier CSV', run: exportCsv },
    { g: 'Actions', t: 'Copier une sauvegarde', run: () => copyText(JSON.stringify(store.exportAll()), 'Sauvegarde copiée') },
    { g: 'Actions', t: "Poser une question à l'assistant", run: () => { location.hash = 'assistant'; setTimeout(() => $('#ask')?.focus(), 80) }, claude: true },
    ...ROUTES.map((r, i) => ({ g: 'Aller à', t: ROUTE_NAMES[r], k: String(i + 1), run: () => { location.hash = r }, claude: r === 'assistant' })),
  ].filter((a) => !(a.claude && standalone()))
  const n = q.trim().toLowerCase()
  const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  let list = n ? acts.filter((a) => norm(a.t).includes(norm(n))) : acts
  if (n) {
    const days = Object.entries(S.days).filter(([d, e]) => norm(`${d} ${L.fmtDateLong(d)} ${L.fmtDate(d)} ${e.rem || ''} ${e.type || ''} ${e.arr || ''}`).includes(norm(n))).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 8)
    list = list.concat(days.map(([d, e]) => ({ g: 'Journées', t: cap1(L.fmtDateLong(d)), k: e.arr && e.dep ? `${e.arr} → ${e.dep}` : e.type || 'prévu', run: () => openDay(d) })))
  }
  return list
}
function cmdRender() {
  let g = ''
  $('#cmdList').innerHTML = cmdItems.length ? cmdItems.map((it, i) => `${it.g !== g ? `<div class="grp">${esc((g = it.g))}</div>` : ''}<button type="button" role="option" data-i="${i}" aria-selected="${i === cmdSel}"><span>${esc(it.t)}</span>${it.k ? `<small>${esc(it.k)}</small>` : ''}</button>`).join('') : '<p class="mut sm" style="padding:12px">Aucun résultat</p>'
  $('#cmdList [aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
}
function openCmd() {
  if (dlg.open) return
  $('#cmdQ').value = ''; cmdSel = 0; cmdItems = cmdBuild(''); cmdRender()
  cmd.showModal(); setTimeout(() => $('#cmdQ').focus(), 20)
}
const cmdRun = (i) => { const it = cmdItems[i]; if (!it) return; cmd.close(); setTimeout(it.run, 30) }
$('#cmdBtn').addEventListener('click', openCmd)
$('#cmdQ').addEventListener('input', (e) => { cmdItems = cmdBuild(e.target.value); cmdSel = 0; cmdRender() })
$('#cmdQ').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); cmdSel = Math.min(cmdItems.length - 1, cmdSel + 1); cmdRender() }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cmdSel = Math.max(0, cmdSel - 1); cmdRender() }
  else if (e.key === 'Enter') { e.preventDefault(); cmdRun(cmdSel) }
})
$('#cmdList').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) cmdRun(+b.dataset.i) })
cmd.addEventListener('click', (e) => { if (e.target === cmd) cmd.close() })
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (cmd.open) cmd.close(); else openCmd() } })

// ---------------------------------------------------------------- rendu des vues
const VIEWS = { apercu: vApercu, jours: vJours, calendrier: vCalendrier, semaines: vSemaines, mois: vMois, analyse: vAnalyse, preuves: vPreuves, assistant: vAssistant, reglages: vReglages }
const localUrls = new Map()
async function hydratePhotos(root) {
  for (const im of root.querySelectorAll('img[data-photo]')) {
    const id = im.dataset.photo
    if (!localUrls.has(id)) { const b = await getLocalFile(id); localUrls.set(id, b ? URL.createObjectURL(b) : '') }
    const u = localUrls.get(id); if (u) im.src = u; else im.replaceWith(Object.assign(document.createElement('p'), { className: 'xs mut', textContent: 'Fichier pas encore sur cet appareil : restaure une sauvegarde avec fichiers.' }))
  }
}
const proofSrc = (id) => (standalone() ? `data-photo="${esc(id)}"` : `src="${esc(photoUrl(id))}"`)
function renderView() {
  if (!C) return
  const main = $('#view')
  // ne pas effacer ce qui est en train d'être tapé : on redessine dès que le champ est quitté
  const a = document.activeElement
  if (a && main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'range') { dirty = true; return }
  dirty = false
  main.innerHTML = VIEWS[ui.route]()
  document.body.classList.toggle('solo', standalone())
  hydratePhotos(main)
  bindStage(); watchReveals(); tickClock()
  if (ui.route === 'assistant') { const c = $('#chat'); if (c) c.scrollTop = c.scrollHeight }
}
// lumière qui suit le pointeur sur les cartes
document.addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('.panel, .zone, .check-item, .cell, .drow'); if (!el) return
  const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`)
}, { passive: true })
// onde au toucher sur les boutons
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.('.btn, .chip, .cell, .drow, .check-item .btn, .tabs a'); if (!el || reduce) return
  const r = el.getBoundingClientRect(), w = document.createElement('i'); w.className = 'ripple'
  const size = Math.max(r.width, r.height) * 2; w.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`
  el.append(w); setTimeout(() => w.remove(), 600)
}, { passive: true })
// balayer une journée : à gauche « pointé comme prévu », à droite « repos »
let rowSw = null
document.addEventListener('touchstart', (e) => {
  const r = e.target.closest?.('.drow, .dcard'); if (!r || e.touches.length !== 1) { rowSw = null; return }
  const st = S.days[r.dataset.date] || {}
  rowSw = { r, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, plan: !!(st.planArr && st.planDep && !st.arr), can: !st.arr && !st.type }
}, { passive: true })
document.addEventListener('touchmove', (e) => {
  if (!rowSw) return
  const dx = e.touches[0].clientX - rowSw.x, dy = e.touches[0].clientY - rowSw.y
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(rowSw.dx) < 10) { rowSw.r.style.transform = ''; rowSw = null; return }
  rowSw.dx = dx; const lim = (dx < 0 && rowSw.plan) || (dx > 0 && rowSw.can) ? 110 : 24
  const v = Math.max(-lim, Math.min(lim, dx)); rowSw.r.style.transform = `translateX(${v}px)`; rowSw.r.dataset.sw = v < -60 ? 'plan' : v > 60 ? 'repos' : ''
}, { passive: true })
document.addEventListener('touchend', () => {
  if (!rowSw) return
  const { r } = rowSw, how = r.dataset.sw; rowSw = null; r.style.transform = ''; r.dataset.sw = ''
  if (how) { buzz(); r.dataset.noclick = '1'; setTimeout(() => { delete r.dataset.noclick }, 400); resolvePlans([r.dataset.date], how === 'plan' ? 'plan' : 'repos') }
}, { passive: true })
document.addEventListener('click', (e) => { const r = e.target.closest?.('.drow, .dcard'); if (r?.dataset.noclick) { e.stopPropagation(); e.preventDefault() } }, true)
// barre sous l'onglet actif qui glisse d'un onglet à l'autre
function moveInk() {
  const nav = $('#tabs'), a = nav?.querySelector('[aria-current=page]'); if (!a) return
  let ink = nav.querySelector('.ink'); if (!ink) { ink = document.createElement('i'); ink.className = 'ink'; nav.append(ink) }
  ink.style.transform = `translateX(${a.offsetLeft}px)`; ink.style.width = `${a.offsetWidth}px`
  const left = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2; nav.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' })
}
addEventListener('resize', () => { moveInk(); clearTimeout(bindStage.t); bindStage.t = setTimeout(bindStage, 200) })
setTimeout(moveInk, 250); document.fonts?.ready?.then(() => moveInk())
startScroll()
// balayer à gauche ou à droite pour changer d'onglet (téléphone)
let swipe = null
$('#view').addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1 || e.target.closest('.scroll, table, input, textarea, select, .bars, .cal, dialog, .drow, .dcard')) { swipe = null; return }
  swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
}, { passive: true })
$('#view').addEventListener('touchend', (e) => {
  if (!swipe) return
  const dx = e.changedTouches[0].clientX - swipe.x, dy = e.changedTouches[0].clientY - swipe.y, dt = Date.now() - swipe.t; swipe = null
  if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || dt > 600) return
  const i = ROUTES.indexOf(ui.route) + (dx < 0 ? 1 : -1); if (i < 0 || i >= ROUTES.length) return
  document.documentElement.dataset.dir = dx < 0 ? 'next' : 'prev'; location.hash = ROUTES[i]
}, { passive: true })
const buzz = () => { try { navigator.vibrate?.(12) } catch { /* rien */ } }

// animations à l'arrivée sur un onglet : chiffres qui montent, barres qui poussent
function animateIn() {
  if (reduce) return
  const view = $('#view'); if (!view) return
  view.classList.remove('grow'); void view.offsetWidth; view.classList.add('grow'); clearTimeout(animateIn.t); animateIn.t = setTimeout(() => view.classList.remove('grow'), 1400)
  const els = [...view.querySelectorAll('.big, .mid')].filter((el) => el.children.length === 0 && /\d/.test(el.textContent)).slice(0, 14)
  for (const el of els) {
    const final = el.textContent, m = final.match(/-?\d+(?:[\s\u202f\u00a0]\d{3})*(?:,\d+)?/); if (!m) continue
    const target = Number(m[0].replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')); if (!Number.isFinite(target) || target === 0) continue
    const dec = (m[0].split(',')[1] || '').length, t0 = performance.now(), dur = 700
    const fmt = (v) => final.replace(m[0], v.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }))
    el.style.minWidth = `${el.getBoundingClientRect().width}px`
    const step = (now) => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); if (!el.isConnected) return; el.textContent = k < 1 ? fmt(target * e) : final; if (k < 1) requestAnimationFrame(step); else el.style.minWidth = '' }
    requestAnimationFrame(step)
  }
}
// change d'onglet sans tout redessiner deux fois
const gotoRoute = (r) => { if (location.hash === `#${r}`) go(r); else location.hash = r }
function renderAll() { renderSync(); renderPunch(); renderNet(); if (!dlg.open) renderView(); else dirty = true; updateBadge() }
// pastille sur l'icône (appli de l'écran d'accueil ou du Dock) : journées pas pointées ou sans départ
let lastBadge = -1
function updateBadge() {
  if (!standalone() || !('setAppBadge' in navigator) || !C) return
  const n = prefs.badge ? checks().filter((x) => x.k === 'plan' || x.k === 'open').length : 0
  if (n === lastBadge) return
  lastBadge = n
  ;(n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {})
}
async function toggleBadge(box) {
  prefs.badge = box.checked
  if (prefs.badge && 'Notification' in window && Notification.permission === 'default') {
    const r = await Notification.requestPermission().catch(() => 'denied')
    if (r !== 'granted') { prefs.badge = false; box.checked = false; toast("Pour la pastille, autorise les notifications d'Aurora dans les réglages de l'iPhone ou du Mac"); savePrefs(); return }
  }
  savePrefs(); lastBadge = -1; updateBadge(); autoSaved(prefs.badge ? 'Pastille activée' : 'Pastille retirée')
}
function go(route, scrollTop = true) {
  ui.route = ROUTES.includes(route) ? route : 'apercu'
  const run = () => { renderSync(); renderView(); animateIn(); moveInk() }
  if (document.startViewTransition && !reduce) document.startViewTransition(run); else run()
  if (scrollTop) { const tb = $('.tabsbar'), y = tb.offsetHeight ? tb.offsetTop : 0; if (window.scrollY > y) { if (lenis) lenis.scrollTo(y, { duration: 0.9 }); else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }) } }
}
addEventListener('hashchange', () => {
  const to = location.hash.slice(1), dir = document.documentElement.dataset
  if (!dir.dir || dir.dir === 'none') dir.dir = ROUTES.indexOf(to) >= ROUTES.indexOf(ui.route) ? 'next' : 'prev'
  go(to); setTimeout(() => { dir.dir = 'none' }, 400)
})

// ---------------------------------------------------------------- actions (un seul écouteur pour tous les boutons)
document.addEventListener('click', (ev) => {
  const sh = ev.target.closest('[data-sheet]')
  if (sh) { if (!P.gsheet) { ev.preventDefault(); location.hash = 'reglages'; setTimeout(() => $('#sheetPanel')?.scrollIntoView({ block: 'center' }), 400); toast('Ajoute le lien de ton Google Sheet pour ouvrir le tableau d’ici') } else if (canSheet()) syncSheet(false); return }
  const t = ev.target.closest('[data-act]'); if (!t) return
  const d = t.dataset
  const acts = {
    day: () => openDay(d.date),
    punch: punch,
    openPunchDay: () => openDay(punchState().date),
    wk: () => { const to = d.n === '0' ? L.mondayOf(L.todayIso()) : L.addDays(ui.weekOf, 7 * +d.n); ui.wkDir = to < ui.weekOf ? -1 : to > ui.weekOf ? 1 : 0; ui.weekOf = to; go('jours', false); ui.wkDir = 0 },
    calhi: () => { const cal = $('.cal'), on = cal.dataset.hi === d.k; if (on) delete cal.dataset.hi; else cal.dataset.hi = d.k; document.querySelectorAll('.calkey [data-act=calhi]').forEach((b) => b.setAttribute('aria-pressed', String(!on && b.dataset.k === d.k))) },
    cptMode: () => { saveParams({ ...P, cptMode: d.v }) },
    repasMode: () => { const was = P.repasMode || 'horaires'; if (was === d.v) return; saveParams({ ...P, repasMode: d.v }, true).then(() => toast(d.v === 'service' ? 'Repas comptés comme ta fiche : un par jour travaillé' : 'Repas comptés selon tes horaires', 'Annuler', () => saveParams({ ...P, repasMode: was }, true))) },
    saveRR: async () => {
      const k = d.key, raw = $(`#rr-${k}`)?.value.trim() ?? '', v = raw === '' ? '' : num(raw.replace('−', '-'))
      if (v == null) { toast('Nombre invalide, par exemple -8,88'); return }
      try { await store.saveMonth(k, { ...(S.months[k] || {}), reposR: v }); renderView(); toast('Repos R enregistré') } catch (x) { toast(failMsg(x)) }
    },
    mo: () => { const to = d.n === '0' ? L.todayIso().slice(0, 7) : L.addMonths(ui.calMonth, +d.n); ui.calDir = to < ui.calMonth ? -1 : to > ui.calMonth ? 1 : 0; ui.calMonth = to; go('calendrier', false); ui.calDir = 0 },
    week: () => { ui.openWeek = d.key; location.hash = 'semaines' },
    month: () => { ui.calMonth = d.key; location.hash = 'calendrier' },
    goMois: () => { location.hash = 'mois' },
    chkDone: () => resolvePlans([d.date], 'done'), chkRepos: () => resolvePlans([d.date], 'repos'),
    chkAllDone: () => resolvePlans(checks().filter((x) => x.k === 'plan').map((x) => x.d), 'done'),
    goalAuto: () => { $('#o-gw').value = d.w; $('#o-gm').value = d.m; t.remove(); applyPrefsFromForm() },
    sugDep: () => { $('#f-dep').value = d.v; readDraft(); $('#f-dep').classList.add('flash'); setTimeout(() => $('#f-dep')?.classList.remove('flash'), 600) },
    asPlanned: () => { $('#f-arr').value = d.a; $('#f-dep').value = d.d; readDraft() },
    chkMore: () => { ui.allChecks = !ui.allChecks; renderView() },
    photo: () => openImport(),
    sheetSync: () => syncSheet(true), sheetLink: saveSheetLink, sheetOpen: () => window.open(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(P.gsheet)}/edit`, '_blank', 'noopener'),
    accent: () => { prefs.accent = d.v; savePrefs(); applyTheme(); buzz(); for (const b of document.querySelectorAll('[data-act=accent]')) b.setAttribute('aria-pressed', String(b === t)); autoSaved('Couleur appliquée') },
    more: () => openCmd(),
    theme: () => { prefs.theme = d.v; savePrefs(); applyTheme(); for (const b of document.querySelectorAll('[data-act=theme]')) b.setAttribute('aria-pressed', String(b === t)) },
    view: () => { ui.quick = d.v === 'cards' ? false : d.v; go('jours', false) },
    planNext: () => { ui.weekOf = d.date; ui.quick = 'plan'; gotoRoute('jours') },
    recapHide: () => { prefs.recapHide = { ...(prefs.recapHide || {}), [d.key]: true }; savePrefs(); renderView(); toast('Résumé masqué', 'Annuler', () => { delete prefs.recapHide[d.key]; savePrefs(); renderView() }) },
    recapCopy: () => copyText(recapText(d.key), 'Résumé copié'),
    recapFiche: () => { gotoRoute('mois'); setTimeout(() => { const el = $(`#mp-${d.key}`); if (!el) return; if (lenis) lenis.scrollTo(el, { offset: -90, duration: 1 }); else el.scrollIntoView(); el.classList.add('flash'); setTimeout(() => $(`#m-${d.key}`)?.focus(), 900) }, 350) },
    planSave, planGo: () => { ui.quick = 'plan'; gotoRoute('jours') },
    quickSave, quickFill: () => { for (let i = 0; i < 7; i++) { const date = L.addDays(ui.weekOf, i), e = S.days[date] || {}, a = $(`#qa-${date}`), b = $(`#qd-${date}`); if (a && !a.value && e.planArr) a.value = e.planArr; if (b && !b.value && e.planDep) b.value = e.planDep } quickUpdate() },
    releve: () => exportReleve(d.key),
    lettre: () => openLettre(d.key), lettreGo: () => exportLettre(d.key),
    imAs: () => { for (const b of document.querySelectorAll('[data-act=imAs]')) b.setAttribute('aria-pressed', String(b === t)) },
    toProofs: () => { dlg.close(); location.hash = 'preuves' },
    import: openImport, copyPrev: copyPrevWeek, imRead: readPlanning, imSave: savePlanning,
    payslip: openPayslip, payRead: readPayslip, paySave: savePayslip,
    preset: () => { $('#f-arr').value = d.a; $('#f-dep').value = d.d; if (draft && draft.type && !['Travail', 'Travail sans pause', 'Formation'].includes(draft.type)) { draft.type = ''; for (const b of document.querySelectorAll('#types .chip')) b.setAttribute('aria-pressed', String(b.dataset.t === 'Travail')) } readDraft() },
    now: () => { $(`#${d.f}`).value = nowTime(); readDraft() },
    dtype: () => { draft.type = d.t === 'Travail' ? '' : d.t; for (const b of document.querySelectorAll('#types .chip')) b.setAttribute('aria-pressed', String(b === t)); updateCalc() },
    saveDay: () => saveDraft(false),
    delDay: () => { if (t.dataset.sure) saveDraft(true); else { t.dataset.sure = '1'; t.textContent = 'Effacer pour de bon ?' } },
    saveWeek: async () => {
      const k = d.key, g = (p) => num($(`#w-${p}-${k}`)?.value)
      const e = { ...(S.weeks[k] || {}), heures: g('h') ?? '', repasHist: g('r') ?? '', nuit: g('n') ?? '', minuit: g('m') ?? '', rem: $(`#w-t-${k}`)?.value.trim() || '' }
      ui.openWeek = k
      try { await store.saveWeek(k, e); dirty = true; t.blur(); renderView(); toast('Semaine enregistrée') } catch (x) { toast(failMsg(x)) }
    },
    saveMonth: async () => {
      const k = d.key, raw = $(`#m-${k}`)?.value.trim(), v = raw ? num(raw) : null
      if (raw && v == null) { toast('Montant invalide'); return }
      try { await store.saveMonth(k, { ...(S.months[k] || {}), paye: v ?? '' }); t.blur(); renderView(); toast('Fiche de paie enregistrée') } catch (x) { toast(failMsg(x)) }
    },
    toMonth: () => { const el = $(`#mp-${d.key}`); if (!el) return; if (lenis) lenis.scrollTo(el, { offset: -90, duration: 1.2 }); else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') },
    recap: () => { const m = C.months.find((x) => x.key === d.key); if (m) copyText(L.monthRecap(m, P), 'Récapitulatif copié') },
    viewPdf: async () => {
      openDialog(d.name || 'PDF', '<p class="sm mut" id="pdfv"><span class="pulse"></span>Ouverture du PDF…</p>', '<button class="btn" value="cancel">Fermer</button>')
      try {
        const blob = standalone() ? await getLocalFile(d.photo) : await (await fetch(d.src)).blob()
        if (!blob) throw new Error('absent')
        const pages = await pdfToImages(new File([blob], 'preuve.pdf', { type: 'application/pdf' }), 6)
        $('#dlgBody').innerHTML = pages.map((b, i) => `<img class="photo" style="margin-top:${i ? 10 : 0}px;background:#fff" src="${URL.createObjectURL(b)}" alt="Page ${i + 1}">`).join('')
      } catch { const el = $('#pdfv'); if (el) el.textContent = "Je n'arrive pas à ouvrir ce PDF ici." }
    },
    addProof: async () => {
      const date = $('#pr-date').value, type = $('#pr-type').value, desc = $('#pr-desc').value.trim(), fichier = $('#pr-file').value.trim(), file = $('#pr-photo').files?.[0]
      if (!desc && !fichier && !file) { toast('Décris la preuve ou ajoute une photo ou un PDF'); return }
      t.disabled = true
      try {
        let photo = '', photoType = ''
        if (file) {
          if (standalone()) { photo = `loc${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; photoType = file.type || (isPdf(file) ? 'application/pdf' : 'image/jpeg'); await saveLocalFile(photo, file) }
          else {
            const assets = await cap('assets')
            if (!assets) { toast("L'envoi de fichiers marche seulement depuis claude.ai, pour la personne qui a créé le site."); t.disabled = false; return }
            const up = await assets.upload(file); photo = up.id; photoType = up.contentType || file.type
          }
        }
        const id = `p${date.replace(/-/g, '')}${Date.now().toString(36).slice(-4)}`
        await store.saveProof(id, { date, type, desc, fichier, photo, photoType })
        toast('Preuve ajoutée')
      } catch (x) { toast(x?.message && x?.code === 'unsupported_type' ? x.message : failMsg(x)); t.disabled = false }
    },
    delProof: () => {
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Supprimer pour de bon ?'; return }
      const before = S.proofs[d.key] ? { ...S.proofs[d.key] } : null
      store.saveProof(d.key, null).then(() => toast('Preuve supprimée', 'Annuler', () => store.saveProof(d.key, before))).catch((x) => toast(failMsg(x)))
    },
    ask: () => sendChat(d.q),
    send: () => { const a = $('#ask'); const q = a.value; a.value = ''; a.blur(); sendChat(q) },
    chatClear: () => { chatCtl?.abort(); ui.chat = []; renderView() },
    saveParams: () => { document.activeElement?.blur(); saveParams() },
    resetParams: () => { if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Revenir aux valeurs de départ ?'; return } saveParams({ ...L.DEFAULT_PARAMS, ...(P.gsheet ? { gsheet: P.gsheet } : {}) }) },
    savePrefs: () => {
      prefs.decimal = $('#o-dec').checked; prefs.tips = $('#o-tips').checked
      prefs.goalWeek = $('#o-gw').value.trim(); prefs.goalMonth = $('#o-gm').value.trim()
      savePrefs(); L.setDecimal(prefs.decimal); document.activeElement?.blur(); renderAll(); toast('Options appliquées')
    },
    xlsx: exportXlsx, csv: exportCsv,
    backup: () => copyText(JSON.stringify(store.exportAll()), 'Sauvegarde copiée : colle-la dans une note ou un mail'),
    restore: openRestore, rsGo: doRestore, backupFile: downloadBackup,
    syncConnect: doSyncConnect, syncNow: () => sync?.now(), syncOff: () => { if (confirm('Déconnecter la synchro sur cet appareil ? Tes données restent ici et sur GitHub.')) { sync?.disconnect(); renderView() } },
    icsExport: () => exportIcs(false), icsAll: () => exportIcs(true), icsImport: openIcsImport, icsRead: readIcs, icsSave: saveIcs,
    icsAlert: () => { prefs.icsStart = d.v === 'off' ? null : +d.v; savePrefs(); renderView() }, icsEndT: () => { prefs.icsEnd = !prefs.icsEnd; savePrefs(); renderView() },
  }
  const f = acts[d.act]
  if (f) { if (t.tagName === 'BUTTON' && t.type !== 'submit' && t.getAttribute('value') !== 'cancel') ev.preventDefault(); f() }
})
document.addEventListener('change', (ev) => { if (/^qt-/.test(ev.target.id)) quickUpdate() })
document.addEventListener('focusout', () => setTimeout(() => { if (dirty && !dlg.open && !ui.quick && !$('#view').contains(document.activeElement)) renderView() }, 0))
document.addEventListener('input', (ev) => {
  const t = ev.target
  if (t.id === 'q') { ui.q = t.value; const pos0 = t.selectionStart; dirty = false; $('#view').innerHTML = vJours(); const q = $('#q'); q.focus(); q.setSelectionRange(pos0, pos0) }
  if (/^q[adt]-/.test(t.id)) quickUpdate()
  if (/^p[ad]-\d/.test(t.id)) planUpdate()
  if (t.id === 'sim-h' || t.id === 'sim-r') {
    if (t.id === 'sim-h') ui.sim = +t.value; else ui.simR = t.value
    $('#simOut').textContent = fmtHM(ui.sim); $('#simRes').innerHTML = simCells(L.computeHS(ui.sim, P), Math.max(0, Math.round(num(ui.simR) || 0)))
  }
})
document.addEventListener('keydown', (ev) => {
  if (ev.target.id === 'ask' && ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); document.querySelector('[data-act="send"]')?.click(); return }
  if (dlg.open || cmd.open || ev.metaKey || ev.ctrlKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return
  const k = ev.key
  if (k === 'n' || k === 'N') { ev.preventDefault(); openDay(L.todayIso()) }
  else if (k === 'p' || k === 'P') { ev.preventDefault(); punch() }
  else if (k === '/') { ev.preventDefault(); location.hash = 'jours'; setTimeout(() => $('#q')?.focus(), 80) }
  else if (/^[1-9]$/.test(k)) location.hash = ROUTES[+k - 1]
  else if ((k === 'ArrowLeft' || k === 'ArrowRight') && (ui.route === 'jours' || ui.route === 'calendrier')) {
    const n = k === 'ArrowLeft' ? -1 : 1
    if (ui.route === 'jours') { ui.wkDir = n; ui.weekOf = L.addDays(ui.weekOf, 7 * n); go('jours', false); ui.wkDir = 0 } else { ui.calDir = n; ui.calMonth = L.addMonths(ui.calMonth, n); go('calendrier', false); ui.calDir = 0 }
  }
})
$('#newDay').addEventListener('click', () => openDay(L.todayIso()))
$('#photoBtn').addEventListener('click', () => openImport())

// le chrono du service avance tout seul
setInterval(() => { if (C) renderPunch() }, 20000)

// ---------------------------------------------------------------- démarrage (et retour à l'état après une nouvelle version)
const hot = window.claude?.hot
hot?.snapshot?.(() => ({ route: ui.route, weekOf: ui.weekOf, calMonth: ui.calMonth, chat: ui.chat.slice(-20), draft: dlg.open && draft ? { ...draft } : null }))
function boot(data = {}) {
  if (data.weekOf) ui.weekOf = data.weekOf
  if (data.calMonth) ui.calMonth = data.calMonth
  if (Array.isArray(data.chat)) ui.chat = data.chat
  ui.route = ROUTES.includes(location.hash.slice(1)) ? location.hash.slice(1) : (ROUTES.includes(data.route) ? data.route : 'apercu')
  recompute(); renderAll()
  store.start().then(() => { if (data.draft?.date) openDay(data.draft.date, data.draft); if (sync?.on()) sync.now() })
}
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {})
}

// ---------------------------------------------------------------- version sans Claude : appli installable et utilisable hors ligne
if (standalone() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}
