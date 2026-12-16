<template>
  <div class="space-y-6">
    <!-- Top Summary Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="saas-card p-5 space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Menunggu Review</div>
        <div class="text-2xl font-black text-amber-600 tabular-nums">{{ store.stats.pending_count || 0 }}</div>
        <div class="text-xs text-slate-500">Notif tertangkap siap disetujui</div>
      </div>

      <div class="saas-card p-5 space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Otomatis Masuk</div>
        <div class="text-2xl font-black text-emerald-700 font-mono tabular-nums">
          +Rp {{ formatNumber(store.stats.auto_income) }}
        </div>
        <div class="text-xs text-slate-500">{{ store.stats.posted_count || 0 }} transaksi direkap ke buku kas</div>
      </div>

      <div class="saas-card p-5 space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Otomatis Keluar</div>
        <div class="text-2xl font-black text-rose-600 font-mono tabular-nums">
          -Rp {{ formatNumber(store.stats.auto_expense) }}
        </div>
        <div class="text-xs text-slate-500">Anti-duplikat 5 menit & filter OTP aktif</div>
      </div>
    </div>

    <!-- Main 2-Column Layout: Config + Simulator -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <!-- Left: Engine Config & Android Permission Wizard -->
      <div class="xl:col-span-5 saas-card p-5 sm:p-6 space-y-5">
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Mesin Auto-Rekap Notifikasi</h2>
            <p class="text-xs text-slate-500 mt-0.5">Baca notif BCA, Mandiri, BRI, BNI, SeaBank, GoPay, OVO, DANA, QRIS</p>
          </div>
          <span
            class="text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0"
            :class="store.settings.autoPostEnabled ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'"
          >
            {{ store.settings.autoPostEnabled ? 'Auto-Post Aktif' : 'Mode Review' }}
          </span>
        </div>

        <!-- Mode Toggle: Auto-Post vs Review Inbox -->
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <div class="text-xs font-bold text-slate-900">Rekap Otomatis Langsung ke Saldo</div>
            <div class="text-[11px] text-slate-500">
              Jika mati, notifikasi masuk ke Inbox Review 1-klik sebelum mengubah saldo.
            </div>
          </div>
          <button
            @click="toggleAutoPost"
            type="button"
            :class="[
              'w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0',
              store.settings.autoPostEnabled ? 'bg-emerald-600' : 'bg-slate-300'
            ]"
          >
            <div
              :class="[
                'w-5 h-5 rounded-full bg-white shadow-xs transition-transform',
                store.settings.autoPostEnabled ? 'translate-x-6' : 'translate-x-0'
              ]"
            ></div>
          </button>
        </div>

        <!-- Android Native Listener Panel -->
        <div class="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="text-xs font-extrabold text-slate-900">Android Background Listener</div>
            <span
              class="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
              :class="store.nativeStatus.isAndroid ? (store.nativeStatus.granted ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700') : 'bg-slate-100 text-slate-600'"
            >
              {{ store.nativeStatus.isAndroid ? (store.nativeStatus.granted ? 'Izin Aktif' : 'Izin Belum Aktif') : 'Web / Desktop Mode' }}
            </span>
          </div>

          <div v-if="store.nativeStatus.isAndroid" class="space-y-2.5">
            <div class="flex flex-wrap gap-2">
              <button
                @click="store.syncNativeConfig(!store.nativeStatus.enabled)"
                type="button"
                :class="[
                  'px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all',
                  store.nativeStatus.enabled ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                ]"
              >
                {{ store.nativeStatus.enabled ? 'Listener: AKTIF' : 'Aktifkan Listener' }}
              </button>
              <button
                @click="store.openAndroidNotifSettings()"
                type="button"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                Buka Akses Notifikasi
              </button>
              <button
                @click="store.openAndroidAppInfo()"
                type="button"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer"
              >
                Setelan Terbatas (Android 13+)
              </button>
              <button
                @click="runNativeOsTest"
                :disabled="nativeTestRunning"
                type="button"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white cursor-pointer"
              >
                {{ nativeTestRunning ? 'Mengirim Notif OS...' : 'Tes Notif OS Asli HP' }}
              </button>
            </div>
            <div v-if="nativeTestMsg" class="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] font-semibold text-sky-900">
              {{ nativeTestMsg }}
            </div>
            <div v-if="store.nativeStatus.lastCapturedAt" class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5 text-slate-700 font-mono">
              <div>Last Notif: <strong>{{ store.nativeStatus.lastPackage }}</strong> ({{ formatDateTime(store.nativeStatus.lastCapturedAt) }})</div>
              <div>Post Server: <strong>{{ store.nativeStatus.lastPostStatus || '-' }}</strong> <span v-if="store.nativeStatus.lastError" class="text-rose-700">• {{ store.nativeStatus.lastError }}</span></div>
            </div>
            <p class="text-[11px] text-slate-500 leading-relaxed">
              Khusus Android 13–15+ untuk APK non-PlayStore: ketuk <strong>Setelan Terbatas</strong> → menu <strong>⋮ (pojok kanan atas)</strong> → <strong>Izinkan setelan terbatas</strong>, lalu nyalakan <strong>CAKUE Auto-Rekap Mutasi</strong> di Akses Notifikasi.
            </p>
          </div>
          <p v-else class="text-[11px] text-slate-500 leading-relaxed">
            Listener latar belakang berjalan otomatis di aplikasi <strong>Android APK CAKUE</strong> (termasuk BCA, Blu, Mandiri, BRI, BNI, BSI, GoBiz, GrabMerchant, GoPay, OVO, DANA, & SMS Bank). Dari browser/PC, gunakan <strong>Simulator Parser</strong> di samping untuk uji coba langsung ke database PostgreSQL.
          </p>
        </div>

        <!-- Mapping Provider -> Kantong Rekening -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <div class="text-xs font-extrabold text-slate-800">Mapping Bank / E-Wallet ke Kantong</div>
            <button
              @click="saveMapping"
              type="button"
              class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
            >
              Simpan Mapping
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            <div v-for="prov in SUPPORTED_PROVIDERS" :key="prov" class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200/80">
              <span class="text-[11px] font-bold text-slate-700 shrink-0">{{ prov }}</span>
              <select
                v-model="localProviderMap[prov]"
                class="text-[11px] font-medium bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800 max-w-[140px] truncate"
              >
                <option value="">Otomatis</option>
                <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">{{ acc.name }}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: Live Parser Simulator & Test Bench -->
      <div class="xl:col-span-7 saas-card p-5 sm:p-6 space-y-4">
        <div class="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Simulator & Tester Notifikasi Bank (Live DB)</h2>
            <p class="text-xs text-slate-500 mt-0.5">Uji format notifikasi asli BCA, Mandiri, BRI, GoPay, DANA, atau filter OTP/Promo</p>
          </div>
          <button
            @click="store.loadCaptures()"
            type="button"
            class="px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
          >
            Refresh Log
          </button>
        </div>

        <!-- 1-Click Real Indonesian Notification Presets -->
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="preset in presets"
            :key="preset.label"
            @click="applyPreset(preset)"
            type="button"
            class="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-slate-700 transition-colors cursor-pointer"
          >
            {{ preset.label }}
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Package / Sumber App</label>
            <input
              v-model="simPkg"
              type="text"
              placeholder="com.bca / id.bmri.livin / com.gojek.app"
              class="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Judul Notifikasi</label>
            <input
              v-model="simTitle"
              type="text"
              placeholder="Contoh: BCA mobile / Livin' by Mandiri"
              class="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Isi Teks Notifikasi</label>
          <textarea
            v-model="simText"
            rows="2"
            placeholder="Tempel teks notifikasi bank/e-wallet..."
            class="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
          ></textarea>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <label class="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input v-model="simBypassDedup" type="checkbox" class="rounded border-slate-300 text-emerald-600" />
            <span>Abaikan kunci duplikat 5 menit (khusus uji berulang)</span>
          </label>

          <button
            @click="runSimulation"
            :disabled="simRunning || !simText.trim()"
            type="button"
            class="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
          >
            {{ simRunning ? 'Memproses Parser...' : 'Simulasikan Tangkap Notif' }}
          </button>
        </div>

        <!-- Last Parse Result Feedback -->
        <div
          v-if="store.lastResult"
          class="p-3.5 rounded-xl border text-xs space-y-1"
          :class="store.lastResult.duplicate ? 'bg-amber-50 border-amber-200 text-amber-900' : (store.lastResult.parsed?.ignored ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-emerald-50 border-emerald-200 text-emerald-950')"
        >
          <div class="font-bold flex items-center justify-between gap-2">
            <span>
              {{ store.lastResult.duplicate ? 'Duplikat Terdeteksi (Dicegah)' : `Hasil Parser: ${store.lastResult.parsed?.provider || '-'} • ${store.lastResult.status || store.lastResult.parsed?.reason}` }}
            </span>
            <span v-if="store.lastResult.parsed?.confidence" class="font-mono text-[10px]">
              Confidence {{ Math.round(store.lastResult.parsed.confidence * 100) }}%
            </span>
          </div>
          <div v-if="!store.lastResult.duplicate" class="text-[11px]">
            Tipe: <strong>{{ store.lastResult.parsed?.txType || 'Diabaikan' }}</strong> •
            Nominal: <strong class="font-mono">Rp {{ formatNumber(store.lastResult.parsed?.amount) }}</strong> •
            Kategori: <strong>{{ store.lastResult.parsed?.category || '-' }}</strong> •
            Status: <strong>{{ store.lastResult.status }}</strong>
          </div>
          <div v-else class="text-[11px]">{{ store.lastResult.message }}</div>
        </div>
      </div>
    </div>

    <!-- Inbox Auto-Rekap Table -->
    <div class="saas-card p-5 sm:p-6 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 class="text-base font-extrabold text-slate-900">Inbox & Riwayat Notifikasi Tertangkap</h3>
          <p class="text-xs text-slate-500">Setujui notifikasi tertunda atau audit transaksi yang otomatis masuk ke buku kas</p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="f in filterTabs"
            :key="f.id"
            @click="activeFilter = f.id"
            type="button"
            :class="[
              'px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors',
              activeFilter === f.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            ]"
          >
            {{ f.label }}
          </button>
        </div>
      </div>

      <div v-if="filteredCaptures.length === 0" class="py-10 text-center text-xs text-slate-400">
        Belum ada notifikasi pada filter ini. Coba uji salah satu preset di Simulator Parser di atas!
      </div>

      <div v-else class="space-y-2.5">
        <div
          v-for="cap in filteredCaptures"
          :key="cap.id"
          class="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-900 text-white">
                {{ cap.provider }}
              </span>
              <span
                class="px-2 py-0.5 rounded-md text-[10px] font-bold"
                :class="statusBadgeClass(cap.status)"
              >
                {{ statusLabel(cap.status) }}
              </span>
              <span v-if="cap.accountName" class="text-[11px] font-semibold text-slate-600">
                → {{ cap.accountName }}
              </span>
              <span v-if="cap.category" class="text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                {{ cap.category }}
              </span>
            </div>
            <div class="text-xs font-medium text-slate-800 break-words">{{ cap.rawText }}</div>
            <div class="text-[10px] font-mono text-slate-400">
              {{ cap.id }} • {{ formatDateTime(cap.capturedAt) }} • Source: {{ cap.source }}
            </div>
          </div>

          <div class="flex items-center justify-between lg:justify-end gap-3 shrink-0">
            <div
              class="text-sm font-black font-mono tabular-nums"
              :class="cap.txType === 'income' ? 'text-emerald-700' : (cap.txType === 'expense' ? 'text-rose-600' : 'text-slate-400')"
            >
              {{ cap.txType === 'income' ? '+' : (cap.txType === 'expense' ? '-' : '') }}Rp {{ formatNumber(cap.amount) }}
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <select
                v-if="cap.status === 'pending_review' && cap.amount > 0"
                v-model="pendingAccountOverrides[cap.id]"
                class="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 max-w-[160px]"
                title="Pilih rekening tujuan/sumber"
              >
                <option value="">{{ cap.accountName || 'Rekening Default' }}</option>
                <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">
                  {{ acc.name }}
                </option>
              </select>
              <button
                v-if="cap.status === 'pending_review' && cap.amount > 0"
                @click="approveWithOverride(cap)"
                type="button"
                class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Setujui & Rekap
              </button>
              <button
                v-if="cap.status === 'pending_review'"
                @click="store.rejectCapture(cap.id)"
                type="button"
                class="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-xs font-bold cursor-pointer"
              >
                Tolak
              </button>
              <button
                @click="store.deleteCapture(cap.id)"
                type="button"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                title="Hapus Log"
              >
                <Icon name="close" custom-class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useAutoCaptureStore, SUPPORTED_PROVIDERS } from '../../stores/autoCaptureStore'
import { useFinanceStore } from '../../stores/financeStore'
import Icon from '../common/Icon.vue'

const store = useAutoCaptureStore()
const financeStore = useFinanceStore()

const localProviderMap = ref({})
const pendingAccountOverrides = ref({})
const activeFilter = ref('all')

const simPkg = ref('com.bca')
const simTitle = ref('BCA mobile')
const simText = ref('m-BCA: Trf CR 150,000.00 dari BUDI SANTOSO a/c 1234567890')
const simBypassDedup = ref(true)
const simRunning = ref(false)
const nativeTestRunning = ref(false)
const nativeTestMsg = ref('')
let pollTimer = null

const presets = [
  { label: 'BCA Masuk (CR)', pkg: 'com.bca', title: 'BCA mobile', text: 'm-BCA: Trf CR 150,000.00 dari BUDI SANTOSO a/c 1234567890' },
  { label: 'GoBiz QRIS Masuk', pkg: 'com.gojek.gobiz', title: 'GoBiz', text: 'Pembayaran QRIS GoBiz diterima sebesar Rp 85.000 dari Pelanggan' },
  { label: 'Blu BCA Keluar', pkg: 'com.bcadigital.blu', title: 'blu by BCA Digital', text: 'Pembayaran QRIS ke Warung Makan sebesar Rp 45.000 berhasil' },
  { label: 'Livin Mandiri QRIS', pkg: 'id.bmri.livin', title: "Livin' by Mandiri", text: 'Pembayaran QRIS sukses sebesar Rp125.000 di Indomaret Jogja' },
  { label: 'SMS BRI Masuk', pkg: 'com.google.android.apps.messaging', title: 'BRI', text: 'BRI Info: Transfer masuk ke rekening sebesar Rp 500.000 dari SITI berhasil' },
  { label: 'DANA Bayar PLN', pkg: 'com.id.dana', title: 'DANA', text: 'Berhasil bayar Rp 42.000 ke PLN Token Listrik' },
  { label: 'Filter OTP (Harus Ditolak)', pkg: 'com.bca', title: 'BCA', text: 'Kode OTP rahasia Anda adalah 849201. Jangan berikan kepada siapapun!' },
  { label: 'Filter Promo (Harus Ditolak)', pkg: 'com.gojek.app', title: 'GoPay Promo', text: 'Promo Spesial! Cashback hingga Rp 50.000 untuk transaksi hari ini!' }
]

const filterTabs = [
  { id: 'all', label: 'Semua' },
  { id: 'pending_review', label: 'Menunggu Review' },
  { id: 'posted', label: 'Masuk Buku Kas' },
  { id: 'ignored', label: 'Promo / Ditolak' }
]

const filteredCaptures = computed(() => {
  if (activeFilter.value === 'all') return store.captures
  if (activeFilter.value === 'posted') return store.captures.filter(c => c.status === 'auto_posted' || c.status === 'approved')
  if (activeFilter.value === 'ignored') return store.captures.filter(c => c.status === 'ignored_promo' || c.status === 'rejected')
  return store.captures.filter(c => c.status === activeFilter.value)
})

watch(() => store.settings.providerAccountMap, (val) => {
  localProviderMap.value = { ...(val || {}) }
}, { immediate: true, deep: true })

onMounted(async () => {
  await store.loadCaptures()
  await store.refreshNativeStatus()
  pollTimer = setInterval(() => {
    store.loadCaptures()
    store.refreshNativeStatus()
  }, 8000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})

async function runNativeOsTest() {
  nativeTestRunning.value = true
  nativeTestMsg.value = ''
  try {
    const res = await store.triggerNativeTestNotification()
    nativeTestMsg.value = res?.message || 'Selesai memeriksa notifikasi OS Android.'
  } finally {
    nativeTestRunning.value = false
  }
}

async function approveWithOverride(cap) {
  const overrideAcc = pendingAccountOverrides.value[cap.id]
  await store.approveCapture(cap.id, overrideAcc ? { accountName: overrideAcc } : {})
}

function applyPreset(p) {
  simPkg.value = p.pkg
  simTitle.value = p.title
  simText.value = p.text
}

async function runSimulation() {
  simRunning.value = true
  try {
    await store.ingestNotification({
      packageName: simPkg.value,
      title: simTitle.value,
      text: simText.value,
      source: 'web_simulator',
      forceIgnoreDuplicate: simBypassDedup.value
    })
  } finally {
    simRunning.value = false
  }
}

async function toggleAutoPost() {
  await store.saveSettings({ autoPostEnabled: !store.settings.autoPostEnabled })
}

async function saveMapping() {
  await store.saveSettings({ providerAccountMap: localProviderMap.value })
}

function statusBadgeClass(st) {
  if (st === 'auto_posted') return 'bg-emerald-100 text-emerald-800'
  if (st === 'approved') return 'bg-sky-100 text-sky-800'
  if (st === 'pending_review') return 'bg-amber-100 text-amber-800'
  return 'bg-slate-200 text-slate-600'
}

function statusLabel(st) {
  if (st === 'auto_posted') return 'Auto-Post Masuk'
  if (st === 'approved') return 'Disetujui Manual'
  if (st === 'pending_review') return 'Menunggu Review'
  if (st === 'ignored_promo') return 'Difilter (OTP/Promo)'
  if (st === 'rejected') return 'Ditolak'
  return st
}

function formatNumber(n) {
  return (Number(n) || 0).toLocaleString('id-ID')
}

function formatDateTime(ts) {
  if (!ts) return '-'
  try {
    return new Date(ts).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
  } catch (e) {
    return ts
  }
}
</script>
