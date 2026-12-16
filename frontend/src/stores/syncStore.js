import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { apiFetch, checkServerHealth } from '../api/client.js'

function getQueueKey(email) {
  const safe = (email || 'guest').toLowerCase().trim().replace(/[^a-zA-Z0-9_-]/g, '_')
  return `cakue_sync_queue_${safe}`
}

function readQueue(email) {
  try {
    const raw = localStorage.getItem(getQueueKey(email))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch (e) {
    return []
  }
}

function writeQueue(email, items) {
  try {
    localStorage.setItem(getQueueKey(email), JSON.stringify(items))
  } catch (e) {}
}

function getActiveUserEmail() {
  try {
    const raw = localStorage.getItem('cakue_current_user')
    if (raw) {
      const u = JSON.parse(raw)
      return (u?.email || '').toLowerCase().trim()
    }
  } catch (e) {}
  return ''
}

export const useSyncStore = defineStore('sync', () => {
  const status = ref('idle') // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  const lastSyncedAt = ref(null)
  const lastError = ref(null)
  const pendingCount = ref(readQueue(getActiveUserEmail()).length)
  const serverHealth = ref({ ok: false, serverUrl: '' })

  let isFlushing = false

  const statusLabel = computed(() => {
    if (status.value === 'syncing') return 'Menyinkronkan ke PostgreSQL...'
    if (status.value === 'synced' && pendingCount.value === 0) return 'PostgreSQL Tersinkronisasi'
    if (pendingCount.value > 0) return `Offline Queue (${pendingCount.value} tertunda)`
    if (status.value === 'offline') return 'Mode Lokal (Server Offline)'
    if (status.value === 'error') return 'Sinkronisasi Tertunda'
    return 'Siap Sinkronisasi PostgreSQL'
  })

  function refreshPendingCount(email = getActiveUserEmail()) {
    pendingCount.value = readQueue(email).length
  }

  function hasToken() {
    return Boolean(typeof window !== 'undefined' && localStorage.getItem('cakue_auth_token'))
  }

  function buildHeaders(ownerEmail) {
    const clean = (ownerEmail || '').toLowerCase().trim()
    return clean ? { 'X-Workspace-Email': clean } : {}
  }

  async function enqueueAndSend(ownerEmail, method, path, body = null) {
    const email = (ownerEmail || getActiveUserEmail()).toLowerCase().trim()
    if (!email || !hasToken()) {
      status.value = 'offline'
      return { success: false, offline: true }
    }

    status.value = 'syncing'
    lastError.value = null

    try {
      const res = await apiFetch(path, {
        method,
        headers: buildHeaders(email),
        body: body !== null && body !== undefined ? JSON.stringify(body) : undefined
      })

      if (res.success) {
        status.value = 'synced'
        lastSyncedAt.value = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        if (readQueue(email).length > 0) {
          flushQueue(email)
        }
        return res
      }

      // Network / server error -> persist to offline sync queue
      if (!res.status || res.status >= 500) {
        const q = readQueue(email)
        q.push({
          id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ownerEmail: email,
          method,
          path,
          body,
          createdAt: new Date().toISOString()
        })
        writeQueue(email, q)
        pendingCount.value = q.length
        status.value = 'offline'
        lastError.value = res.message || 'Server tidak terjangkau'
      } else {
        status.value = 'error'
        lastError.value = res.message || `HTTP ${res.status}`
      }
      return res
    } catch (err) {
      const q = readQueue(email)
      q.push({
        id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerEmail: email,
        method,
        path,
        body,
        createdAt: new Date().toISOString()
      })
      writeQueue(email, q)
      pendingCount.value = q.length
      status.value = 'offline'
      lastError.value = err.message
      return { success: false, offline: true, message: err.message }
    }
  }

  async function flushQueue(ownerEmail = getActiveUserEmail()) {
    const email = (ownerEmail || '').toLowerCase().trim()
    if (!email || !hasToken() || isFlushing) return { flushed: 0 }

    const queue = readQueue(email)
    if (queue.length === 0) {
      pendingCount.value = 0
      return { flushed: 0 }
    }

    isFlushing = true
    status.value = 'syncing'
    const remaining = []
    let flushed = 0

    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i]
        const res = await apiFetch(item.path, {
          method: item.method,
          headers: buildHeaders(item.ownerEmail || email),
          body: item.body !== null && item.body !== undefined ? JSON.stringify(item.body) : undefined
        })
        if (res.success) {
          flushed++
        } else if (!res.status || res.status >= 500) {
          remaining.push(...queue.slice(i))
          break
        }
        // 4xx validation errors are dropped to prevent infinite queue blockage
      }

      writeQueue(email, remaining)
      pendingCount.value = remaining.length
      status.value = remaining.length === 0 ? 'synced' : 'offline'
      if (remaining.length === 0) {
        lastSyncedAt.value = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }
    } finally {
      isFlushing = false
    }

    return { flushed, remaining: remaining.length }
  }

  async function checkConnectivity() {
    const res = await checkServerHealth()
    serverHealth.value = res
    return res
  }

  return {
    status,
    statusLabel,
    lastSyncedAt,
    lastError,
    pendingCount,
    serverHealth,
    refreshPendingCount,
    enqueueAndSend,
    flushQueue,
    checkConnectivity
  }
})
