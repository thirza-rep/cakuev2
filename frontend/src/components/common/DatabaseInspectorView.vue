<template>
  <div class="space-y-6">
    <!-- Top PostgreSQL Engine & Mini PC Connection Card -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div class="xl:col-span-7 saas-card p-5 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full" :class="errorMsg ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'"></span>
              <h2 class="text-base sm:text-lg font-black text-slate-900">Live PostgreSQL Inspector (Mini PC)</h2>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">
              Membaca isi database PostgreSQL secara langsung untuk memastikan setiap daftar & transaksi tersimpan ACID.
            </p>
          </div>
          <button
            @click="fetchInspector"
            :disabled="loading"
            type="button"
            class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-all"
          >
            {{ loading ? 'Memuat DB...' : 'Refresh Data DB' }}
          </button>
        </div>

        <div v-if="errorMsg" class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {{ errorMsg }}
        </div>

        <div v-if="data" class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div class="text-[10px] font-bold uppercase text-slate-400">Database & Port</div>
            <div class="font-mono font-extrabold text-slate-900 mt-0.5">{{ data.engine?.database }}:{{ data.engine?.postgresPort }}</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div class="text-[10px] font-bold uppercase text-slate-400">Query Latency</div>
            <div class="font-mono font-extrabold text-emerald-700 mt-0.5">{{ data.engine?.latencyMs ?? '-' }} ms</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div class="text-[10px] font-bold uppercase text-slate-400">Scope Data</div>
            <div class="font-bold text-slate-900 mt-0.5 truncate">{{ data.scope === 'superadmin' ? 'Superadmin Global' : 'Tenant Saya' }}</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div class="text-[10px] font-bold uppercase text-slate-400">Workspace Aktif</div>
            <div class="font-mono font-bold text-slate-800 mt-0.5 truncate">{{ data.ownerEmail }}</div>
          </div>
        </div>
      </div>

      <!-- Mini PC Adminer & Direct Connection Box -->
      <div class="xl:col-span-5 saas-card p-5 sm:p-6 space-y-3 bg-gradient-to-br from-white to-slate-50">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-black text-slate-900">Akses GUI Adminer & DBeaver Mini PC</h3>
          <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Aktif :8088</span>
        </div>
        <p class="text-[11px] text-slate-600 leading-relaxed">
          Untuk melihat struktur 15 tabel & menjalankan SQL manual di browser Mini PC:
        </p>

        <div class="space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-slate-200">
            <div class="min-w-0">
              <div class="text-[10px] text-slate-400 font-bold">Adminer Wi-Fi LAN</div>
              <div class="font-mono font-bold text-slate-800 truncate">http://192.168.1.13:8088</div>
            </div>
            <button @click="copyText('http://192.168.1.13:8088', 'lan')" type="button" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0">
              {{ copiedKey === 'lan' ? 'Tersalin' : 'Salin' }}
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-slate-200">
            <div class="min-w-0">
              <div class="text-[10px] text-slate-400 font-bold">Adminer Tailscale VPN</div>
              <div class="font-mono font-bold text-slate-800 truncate">http://100.88.200.16:8088</div>
            </div>
            <button @click="copyText('http://100.88.200.16:8088', 'ts')" type="button" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0">
              {{ copiedKey === 'ts' ? 'Tersalin' : 'Salin' }}
            </button>
          </div>

          <div class="p-2.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] flex flex-wrap gap-x-4 gap-y-1">
            <span>System: <strong>PostgreSQL</strong></span>
            <span>Server: <strong>postgres</strong></span>
            <span>User: <strong>cakue_user</strong></span>
            <span>DB: <strong>cakue_db</strong></span>
          </div>
        </div>
      </div>
    </div>

    <!-- Global Cluster Row Counts (Khusus Superadmin) -->
    <div v-if="data?.globalTableStats" class="saas-card p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-black text-slate-900">Statistik Seluruh 15 Tabel PostgreSQL Cluster</h3>
        <span class="text-[10px] font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 font-bold">Superadmin View</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
        <div
          v-for="t in data.globalTableStats"
          :key="t.table_name"
          class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
        >
          <span class="text-[11px] font-mono text-slate-700 truncate">{{ t.table_name }}</span>
          <span class="text-xs font-black font-mono text-emerald-700 shrink-0">{{ t.row_count }}</span>
        </div>
      </div>
    </div>

    <!-- Interactive Live Row Browser (Scoped to User's PostgreSQL Rows) -->
    <div class="saas-card p-5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 class="text-base font-extrabold text-slate-900">Inspeksi Baris Data Live di PostgreSQL</h3>
          <p class="text-xs text-slate-500">Pilih tabel untuk melihat record riil yang sudah tersimpan di Mini PC.</p>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="tab in tableTabs"
            :key="tab.key"
            @click="activeTable = tab.key"
            type="button"
            :class="[
              'px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5',
              activeTable === tab.key ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            ]"
          >
            <span>{{ tab.label }}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.2 rounded bg-black/15">
              {{ getCount(tab.key) }}
            </span>
          </button>
        </div>
      </div>

      <div v-if="activeRows.length === 0" class="py-10 text-center text-xs text-slate-400">
        Belum ada baris pada tabel <strong>{{ activeTable }}</strong> untuk akun ini di PostgreSQL.
      </div>

      <div v-else class="overflow-x-auto border border-slate-200 rounded-2xl">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[10px] uppercase">
            <tr>
              <th v-for="col in activeColumns" :key="col" class="py-2.5 px-3 whitespace-nowrap">{{ col }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="(row, idx) in activeRows" :key="idx" class="hover:bg-slate-50/70">
              <td v-for="col in activeColumns" :key="col" class="py-2.5 px-3 font-mono text-[11px] text-slate-800 max-w-xs truncate">
                {{ formatCell(row[col]) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { apiFetch } from '../../api/client.js'
import { useAuthStore } from '../../stores/authStore'

const authStore = useAuthStore()
const loading = ref(false)
const errorMsg = ref('')
const data = ref(null)
const activeTable = ref('accounts')
const copiedKey = ref('')

const tableTabs = [
  { key: 'accounts', label: 'accounts (Saldo)' },
  { key: 'journal_entries', label: 'journal_entries' },
  { key: 'captured_notifications', label: 'auto_capture' },
  { key: 'users', label: 'users' },
  { key: 'branches', label: 'branches' },
  { key: 'products', label: 'products' },
  { key: 'pos_orders', label: 'pos_orders' },
  { key: 'debts', label: 'debts' },
  { key: 'assets', label: 'assets' }
]

const activeRows = computed(() => {
  return data.value?.rows?.[activeTable.value] || []
})

const activeColumns = computed(() => {
  if (!activeRows.value.length) return []
  return Object.keys(activeRows.value[0])
})

function getCount(key) {
  if (key === 'users') return data.value?.rows?.users?.length || 0
  if (data.value?.tenantCounts?.[key] !== undefined) return data.value.tenantCounts[key]
  return data.value?.rows?.[key]?.length || 0
}

function formatCell(val) {
  if (val === null || val === undefined) return '—'
  if (typeof val === 'object') return JSON.stringify(val)
  return String(val)
}

async function copyText(text, key) {
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => { copiedKey.value = '' }, 2000)
  } catch (e) {}
}

async function fetchInspector() {
  loading.value = true
  errorMsg.value = ''
  try {
    const email = (authStore.currentUser?.email || authStore.user?.email || '').toLowerCase().trim()
    const res = await apiFetch('/api/system/db-inspector', {
      method: 'GET',
      headers: email ? { 'X-Workspace-Email': email } : {}
    })
    if (res.success) {
      data.value = res
    } else {
      errorMsg.value = res.message || 'Gagal memuat inspeksi PostgreSQL.'
    }
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchInspector()
})
</script>
