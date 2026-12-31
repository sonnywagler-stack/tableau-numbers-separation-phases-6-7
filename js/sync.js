// Synchro entre appareils (iPhone, Mac…) pour la version sans Claude.
// Les données sont rangées dans un dépôt GitHub PRIVÉ de la personne : un fichier
// aurora-donnees.json (chaque élément avec sa date de modification) et un dossier
// fichiers/ pour les photos et PDF des preuves. La clé GitHub reste dans ce navigateur.
import { saveLocalFile, getLocalFile, localFileIds } from './store.js'

const CFG_KEY = 'aurora-sync-cfg'
const DATA = 'aurora-donnees.json'
const API = 'https://api.github.com'

export const syncCfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null') } catch { return null } }
const saveCfg = (c) => { try { if (c) localStorage.setItem(CFG_KEY, JSON.stringify(c)); else localStorage.removeItem(CFG_KEY) } catch { /* stockage bloqué */ } }

// ---------- outils
const stable = (v) => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}` : JSON.stringify(v ?? null)
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s) }
const fromB64 = (b64) => { const s = atob(b64.replace(/\s/g, '')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out }

class SyncError extends Error { constructor(code, msg) { super(msg); this.code = code } }
const MSG = {
  key: 'Clé refusée ou expirée : crée une nouvelle clé sur GitHub et entre-la ici.',
  perm: "La clé n'a pas le droit d'écrire : sur GitHub, mets « Contents » en « Read and write ».",
  repo: "Dépôt introuvable : vérifie son nom (ton-nom/aurora-donnees) et que la clé a bien accès à ce dépôt.",
  public: 'Ce dépôt est public : tes heures seraient visibles par tout le monde. Passe-le en privé sur GitHub, puis réessaie.',
  net: 'Pas de réseau : la synchro reprendra toute seule.',
  limit: 'GitHub demande de patienter un peu. La synchro reprendra toute seule.',
  other: 'La synchro n’a pas marché. Elle réessaiera toute seule.',
}

async function gh(cfg, path, opt = {}) {
  let r
  try {
    r = await fetch(`${API}/repos/${cfg.repo}${path}`, {
      cache: 'no-store', ...opt,
      headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
    })
  } catch { throw new SyncError('net', MSG.net) }
  if (r.status === 401) throw new SyncError('key', MSG.key)
  if (r.status === 403 || r.status === 429) throw new SyncError(r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429 ? 'limit' : 'perm', r.status === 429 ? MSG.limit : r.headers.get('x-ratelimit-remaining') === '0' ? MSG.limit : MSG.perm)
  return r
}
// lit un fichier du dépôt : { sha, bytes } ou null s'il n'existe pas encore
async function getFile(cfg, path) {
  const r = await gh(cfg, `/contents/${path}`)
  if (r.status === 404) return null
  if (!r.ok) throw new SyncError('other', MSG.other)
  const j = await r.json()
  if (j.content && j.encoding === 'base64') return { sha: j.sha, bytes: fromB64(j.content) }
  // gros fichier (plus de 1 Mo) : on passe par le contenu brut
  const b = await gh(cfg, `/git/blobs/${j.sha}`)
  if (!b.ok) throw new SyncError('other', MSG.other)
  const bj = await b.json()
  return { sha: j.sha, bytes: fromB64(bj.content || '') }
}
async function putFile(cfg, path, bytes, sha, message) {
  const r = await gh(cfg, `/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: toB64(bytes), ...(sha ? { sha } : {}) }) })
  if (r.status === 409 || r.status === 422) return { conflict: true }
  if (r.status === 404) throw new SyncError('repo', MSG.repo)
  if (!r.ok) throw new SyncError('other', MSG.other)
  return { sha: (await r.json()).content?.sha }
}

// fusion : pour chaque élément, la version modifiée le plus récemment gagne
export function mergeRecords(local, remote) {
  const out = {}
  for (const path of new Set([...Object.keys(local || {}), ...Object.keys(remote || {})])) {
    const a = local?.[path], b = remote?.[path]
    out[path] = !b ? a : !a ? b : (b.t > a.t ? b : a)
  }
  return out
}
const sameRecords = (a, b) => {
  const ka = Object.keys(a || {}), kb = Object.keys(b || {})
  if (ka.length !== kb.length) return false
  return ka.every((k) => b[k] && a[k].t === b[k].t && stable(a[k].v) === stable(b[k].v))
}

// ---------- moteur
export function createSync(store, onStatus) {
  const st = { busy: false, again: false, msg: '', bad: false, at: '' }
  let timer = 0
  const say = (msg, bad = false, wait = false) => { st.msg = msg; st.bad = bad; st.wait = wait; onStatus?.(st) }

  async function once(cfg) {
    for (let tries = 0; tries < 4; tries++) {
      const remoteFile = await getFile(cfg, DATA)
      let remote = { records: {}, files: {} }
      if (remoteFile) { try { remote = JSON.parse(new TextDecoder().decode(remoteFile.bytes)) } catch { throw new SyncError('other', 'Le fichier aurora-donnees.json du dépôt est abîmé.') } }
      const local = store.syncSnapshot()
      const merged = mergeRecords(local, remote.records || {})
      if (!sameRecords(merged, local)) store.applySync(merged)

      // photos et PDF des preuves
      const files = { ...(remote.files || {}) }
      const mine = new Set(await localFileIds())
      const wanted = new Set(Object.values(merged).filter((r) => r.v?.photo && /^[\w-]{1,80}$/.test(r.v.photo)).map((r) => r.v.photo))
      for (const id of Object.keys(files)) {
        if (mine.has(id) || !wanted.has(id)) continue
        const f = await getFile(cfg, `fichiers/${id}`)
        if (f) { await saveLocalFile(id, new Blob([f.bytes], { type: files[id]?.type || 'application/octet-stream' })); mine.add(id) }
      }
      let filesChanged = false
      for (const id of mine) {
        if (files[id] || !wanted.has(id) || !/^[\w-]{1,80}$/.test(id)) continue
        const blob = await getLocalFile(id); if (!blob || blob.size > 40e6) continue
        const res = await putFile(cfg, `fichiers/${id}`, new Uint8Array(await blob.arrayBuffer()), null, 'Fichier de preuve')
        if (res.conflict) { const ex = await getFile(cfg, `fichiers/${id}`); if (!ex) continue }
        files[id] = { type: blob.type || '' }; filesChanged = true
      }

      if (remoteFile && sameRecords(merged, remote.records || {}) && !filesChanged) return
      const body = new TextEncoder().encode(JSON.stringify({ version: 3, app: 'Aurora', updatedAt: new Date().toISOString(), records: merged, files }))
      const res = await putFile(cfg, DATA, body, remoteFile?.sha, 'Mise à jour du suivi')
      if (!res.conflict) return
      // un autre appareil a écrit entre-temps : on relit et on refusionne
    }
    throw new SyncError('other', MSG.other)
  }

  async function now() {
    const cfg = syncCfg(); if (!cfg) return
    if (st.busy) { st.again = true; return }
    if (!navigator.onLine) { say(MSG.net, false, true); return }
    st.busy = true; say('Synchro en cours…')
    try {
      let started
      do { st.again = false; started = Date.now(); await once(cfg) } while (st.again)
      st.at = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      saveCfg({ ...(syncCfg() || cfg), lastOk: started })
      say(`Synchronisé à ${st.at}`)
    } catch (e) {
      const wait = e?.code === 'net' || e?.code === 'limit'
      say(e instanceof SyncError ? e.message : MSG.other, !wait, wait)
    } finally { st.busy = false; onStatus?.(st) }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(now, 2500) }

  async function connect(repoIn, token) {
    const repo = String(repoIn || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '')
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new SyncError('repo', 'Écris le dépôt sous la forme ton-nom/aurora-donnees.')
    if (!String(token || '').trim()) throw new SyncError('key', 'Colle ta clé GitHub.')
    const cfg = { repo, token: token.trim() }
    const r = await gh(cfg, '')
    if (r.status === 404) throw new SyncError('repo', MSG.repo)
    if (!r.ok) throw new SyncError('other', MSG.other)
    const info = await r.json()
    if (!info.private) throw new SyncError('public', MSG.public)
    if (info.permissions && !info.permissions.push) throw new SyncError('perm', MSG.perm)
    saveCfg(cfg)
    await now()
  }
  const disconnect = () => { saveCfg(null); st.msg = ''; st.bad = false; onStatus?.(st) }

  // déclencheurs : après chaque changement, au retour sur l'appli, au retour du réseau, et toutes les 2 minutes
  store.onLocalChange = () => { if (syncCfg()) soon() }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && syncCfg()) now() })
  addEventListener('online', () => { if (syncCfg()) now() })
  setInterval(() => { if (document.visibilityState === 'visible' && syncCfg()) now() }, 120000)

  // changements faits sur cet appareil depuis la dernière synchro réussie
  const pending = () => { const c = syncCfg(); if (!c) return 0; const since = c.lastOk || 0; return Object.values(store.syncSnapshot()).filter((r) => r.t > since).length }
  return { state: st, now, connect, disconnect, pending, on: () => !!syncCfg(), repo: () => syncCfg()?.repo || '' }
}
