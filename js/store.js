// Stockage : la base de la page publiée (collections jours, semaines, mois, preuves et le
// document config/params), mêmes emplacements que l'ancienne version, donc aucune donnée perdue.
// Sans base (aperçu local, déconnecté), tout reste dans ce navigateur.
import { DEFAULT_PARAMS } from './logic.js'

const LOCAL_KEY = 'aurora-heures-v1'
const CACHE_KEY = 'aurora-cache-v2'
// date de dernière modification de chaque élément, pour la synchro entre appareils (version sans Claude)
const META_KEY = 'aurora-sync-meta'
const COLS = { days: 'jours', weeks: 'semaines', months: 'mois', proofs: 'preuves' }
// seuls les identifiants attendus sont gardés (dates, mois, identifiants de preuve)
const ID_OK = { days: /^\d{4}-\d{2}-\d{2}$/, weeks: /^\d{4}-\d{2}-\d{2}$/, months: /^\d{4}-\d{2}$/, proofs: /^[\w.~:@+-]{1,120}$/ }
const only = (key, o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([id, v]) => ID_OK[key].test(id) && v && typeof v === 'object'))

const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage plein ou bloqué */ } }

// retire les champs vides : un document ne garde que ce qui a été saisi
export function clean(o) {
  const out = {}
  for (const [k, v] of Object.entries(o || {})) if (v !== '' && v != null && !(typeof v === 'number' && Number.isNaN(v))) out[k] = v
  return out
}

export function createStore(onChange) {
  const state = { mode: 'loading', canWrite: true, days: {}, weeks: {}, months: {}, proofs: {}, params: { ...DEFAULT_PARAMS } }
  let db = null
  const emit = () => { onChange(state); if (state.mode === 'cloud') writeJSON(CACHE_KEY, { days: state.days, weeks: state.weeks, months: state.months, proofs: state.proofs, params: state.params }) }

  // affichage immédiat avec la dernière copie connue, avant que la base réponde
  const cached = readJSON(CACHE_KEY)
  if (cached) for (const k of Object.keys(COLS)) state[k] = only(k, cached[k])
  if (cached?.params) state.params = { ...DEFAULT_PARAMS, ...cached.params }

  const useLocal = () => {
    const l = readJSON(LOCAL_KEY) || {}
    state.mode = 'local'
    for (const k of Object.keys(COLS)) state[k] = only(k, l[k])
    state.params = { ...DEFAULT_PARAMS, ...(l.params || {}) }
    emit()
  }
  const saveLocal = () => writeJSON(LOCAL_KEY, { days: state.days, weeks: state.weeks, months: state.months, proofs: state.proofs, params: state.params })
  const meta = readJSON(META_KEY) || {}
  let onLocal = null
  const touch = (path) => { meta[path] = Date.now(); writeJSON(META_KEY, meta); onLocal?.() }

  const start = async () => {
    const api = window.claude?.use ? await window.claude.use('db').catch(() => null) : null
    if (!api) { useLocal(); return }
    db = api
    const user = await window.claude.use('user').catch(() => null)
    const can = user?.can ? await Promise.resolve(user.can('data.write')).catch(() => null) : null
    if (can === false) state.canWrite = false
    state.mode = 'cloud'
    let pending = Object.keys(COLS).length + 1
    const ready = () => { if (--pending <= 0) emit() }
    for (const [key, col] of Object.entries(COLS)) {
      let first = true
      db.collection(col).onSnapshot((snap) => {
        const next = {}
        for (const d of snap.docs) if (d.exists && ID_OK[key].test(d.id)) next[d.id] = { ...d.data() }
        state[key] = next
        if (first) { first = false; ready() } else emit()
      }, () => { if (first) { first = false; ready() } })
    }
    let firstP = true
    db.doc('config/params').onSnapshot((snap) => {
      state.params = { ...DEFAULT_PARAMS, ...(snap.exists ? snap.data() : {}) }
      if (firstP) { firstP = false; ready() } else emit()
    }, () => { if (firstP) { firstP = false; ready() } })
  }

  // une écriture à la fois par document : les suivantes attendent la précédente
  const chains = new Map()
  const queue = (path, fn) => {
    const prev = chains.get(path) || Promise.resolve()
    const next = prev.catch(() => {}).then(fn)
    chains.set(path, next)
    return next
  }

  const put = async (key, id, value) => {
    const data = value ? clean(value) : null
    const empty = !data || Object.keys(data).length === 0
    if (empty) delete state[key][id]; else state[key][id] = data
    emit()
    if (state.mode !== 'cloud') { saveLocal(); touch(`${key}/${id}`); return }
    const path = `${COLS[key]}/${id}`
    try {
      await queue(path, () => (empty ? db.doc(path).delete() : db.doc(path).set(data)))
    } catch (e) {
      if (e?.code === 'invalid_argument') state.canWrite = false
      throw e
    }
  }

  return {
    state,
    start,
    saveDay: (date, e) => put('days', date, e),
    saveWeek: (lundi, e) => put('weeks', lundi, e),
    saveMonth: (key, e) => put('months', key, e),
    saveProof: (id, e) => put('proofs', id, e),
    async saveParams(p) {
      state.params = { ...DEFAULT_PARAMS, ...p }
      emit()
      if (state.mode !== 'cloud') { saveLocal(); touch('params'); return }
      await queue('config/params', () => db.doc('config/params').set({ ...state.params }))
    },
    // sauvegarde complète (copier / coller) pour garder une copie ailleurs
    // ---- synchro entre appareils : chaque élément avec sa date de modification (v: null = supprimé)
    set onLocalChange(fn) { onLocal = fn },
    syncSnapshot() {
      const out = {}
      for (const k of Object.keys(COLS)) for (const [id, v] of Object.entries(state[k])) out[`${k}/${id}`] = { t: meta[`${k}/${id}`] || 0, v }
      out.params = { t: meta.params || 0, v: state.params }
      for (const [path, t] of Object.entries(meta)) if (!out[path]) out[path] = { t, v: null }
      return out
    },
    applySync(records) {
      for (const k of Object.keys(COLS)) state[k] = {}
      for (const [path, r] of Object.entries(records || {})) {
        if (!r || typeof r !== 'object' || typeof r.t !== 'number') continue
        meta[path] = r.t
        if (path === 'params') { if (r.v && typeof r.v === 'object') state.params = { ...DEFAULT_PARAMS, ...r.v }; continue }
        const [k, id] = path.split('/')
        if (COLS[k] && ID_OK[k].test(id) && r.v && typeof r.v === 'object') state[k][id] = r.v
      }
      writeJSON(META_KEY, meta); saveLocal(); emit()
    },
    exportAll: () => ({ version: 2, exportedAt: new Date().toISOString(), days: state.days, weeks: state.weeks, months: state.months, proofs: state.proofs, params: state.params }),
  }
}

// ---------- capacités de la page publiée : Claude, photos, téléchargements
export const cap = (name) => (window.claude?.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null))

export async function offerDownload(filename, data) {
  const dl = await cap('downloads')
  if (!dl) {
    // hors de claude.ai : lien de téléchargement classique
    try {
      const url = URL.createObjectURL(new Blob([data], { type: filename.endsWith('.html') ? 'text/html' : filename.endsWith('.ics') ? 'text/calendar' : 'application/octet-stream' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: filename })
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000)
      return 'saved'
    } catch { return 'unavailable' }
  }
  try { await dl.save({ filename, data }); return 'saved' } catch (e) { return e?.code === 'declined' ? 'declined' : 'unavailable' }
}

export const sampleError = (code) => ({
  not_granted: "Tu n'as pas autorisé Claude pour cette page.",
  sampling_disabled: "Claude n'est pas disponible sur ce compte.",
  rate_limited: 'Trop de demandes pour le moment. Réessaie dans quelques minutes.',
  session_expired: 'Reconnecte-toi à Claude, puis réessaie.',
  image_rejected: 'Cette image ne passe pas. Essaie une photo JPEG ou PNG plus petite.',
  images_unavailable: "L'envoi de photos n'est pas disponible ici.",
  refused: 'Claude a refusé cette demande. Reformule-la.',
  invalid_json: "La réponse n'était pas lisible. Réessaie avec une photo plus nette.",
  empty_completion: "Claude n'a rien répondu. Réessaie.",
  prompt_too_large: 'Trop de données à envoyer en une fois.',
}[code] || 'Ça n’a pas marché. Réessaie dans un moment.')

// adresse d'une photo de preuve : identifiant d'envoi, ou adresse déjà complète
export const photoUrl = (p) => !p ? '' : /^(data:image\/|blob:|\/_blob\/|https:\/\/)/.test(p) ? p : `/_blob/${encodeURIComponent(p)}`

// ---------- fichiers des preuves quand le site tourne seul (hors de claude.ai) : gardés dans ce navigateur
const IDB_NAME = 'aurora-fichiers'
const idb = () => new Promise((ok, ko) => {
  if (!('indexedDB' in self)) { ko(new Error('idb')); return }
  const r = indexedDB.open(IDB_NAME, 1)
  r.onupgradeneeded = () => r.result.createObjectStore('f')
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error)
})
const tx = async (mode, fn) => { const db = await idb(); return new Promise((ok, ko) => { const t = db.transaction('f', mode), req = fn(t.objectStore('f')); t.oncomplete = () => ok(req?.result); t.onerror = () => ko(t.error) }) }
export const saveLocalFile = (id, blob) => tx('readwrite', (s) => s.put(blob, id))
export const getLocalFile = (id) => tx('readonly', (s) => s.get(id)).catch(() => null)
export const localFileIds = () => tx('readonly', (s) => s.getAllKeys()).catch(() => [])
