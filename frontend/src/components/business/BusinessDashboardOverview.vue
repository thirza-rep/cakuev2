<template>
  <div class="space-y-5 sm:space-y-6">
    <!-- 1. ACTIONABLE STATUS / QUICK ONBOARDING STRIP (HANYA MUNCUL JIKA PERLU AKSI) -->
    <div
      v-if="showSetupChecklist"
      class="saas-card p-4 sm:p-5 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/80 border border-emerald-200/90 space-y-3"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 class="text-sm sm:text-base font-black text-slate-900">
            Siapkan Operasional {{ authStore.businessUser.companyName || 'Usaha Anda' }}
          </h2>
          <p class="text-xs text-slate-600">
            Lengkapi langkah awal di bawah agar kasir POS, stok, dan pembukuan langsung sinkron ke PostgreSQL.
          </p>
        </div>
        <span class="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800 self-start sm:self-auto shrink-0">
          {{ completedSetupCount }}/3 Langkah
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <button
          @click="emit('open-inventory-add')"
          type="button"
          class="p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="font-bold text-slate-900 truncate">1. Tambah Produk Jual</div>
            <div class="text-[11px] text-slate-500 truncate">{{ stockStore.products.length }} produk terdaftar</div>
          </div>
          <span
            class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
            :class="stockStore.products.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'"
          >
            {{ stockStore.products.length > 0 ? '✓' : '+' }}
          </span>
        </button>

        <button
          @click="emit('open-cash-entry', 'income')"
          type="button"
          class="p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="font-bold text-slate-900 truncate">2. Input Modal / Kas Awal</div>
            <div class="text-[11px] text-slate-500 truncate">{{ financeStore.transactions.length }} transaksi kas</div>
          </div>
          <span
            class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
            :class="financeStore.transactions.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'"
          >
            {{ financeStore.transactions.length > 0 ? '✓' : '+' }}
          </span>
        </button>

        <button
          @click="emit('navigate', 'pos')"
          type="button"
          class="p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="font-bold text-slate-900 truncate">3. Coba Kasir POS</div>
            <div class="text-[11px] text-slate-500 truncate">{{ posStore.recentOrders.length }} transaksi POS</div>
          </div>
          <span
            class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
            :class="posStore.recentOrders.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'"
          >
            {{ posStore.recentOrders.length > 0 ? '✓' : '→' }}
          </span>
        </button>
      </div>
    </div>

    <!-- Compact Pending Notification / Low Stock Alert -->
    <div
      v-if="pendingNotifCount > 0 || lowStockItems.length > 0"
      class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs"
    >
      <div class="flex flex-wrap items-center gap-3 text-amber-950 font-semibold">
        <span v-if="pendingNotifCount > 0" class="inline-flex items-center gap-1.5">
          <Icon name="sparkles" custom-class="w-4 h-4 text-amber-700" />
          <span><strong>{{ pendingNotifCount }}</strong> notifikasi bank menunggu persetujuan</span>
        </span>
        <span v-if="lowStockItems.length > 0" class="inline-flex items-center gap-1.5">
          <Icon name="alert-circle" custom-class="w-4 h-4 text-rose-600" />
          <span><strong>{{ lowStockItems.length }}</strong> stok produk di outlet mendekati habis</span>
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="pendingNotifCount > 0"
          @click="emit('navigate', 'auto-recap')"
          type="button"
          class="px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer"
        >
          Review Notif Bank
        </button>
        <button
          v-if="lowStockItems.length > 0"
          @click="emit('navigate', 'inventory')"
          type="button"
          class="px-3 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100/60 text-amber-900 font-bold cursor-pointer"
        >
          Cek Stok Kritis
        </button>
      </div>
    </div>

    <!-- 2. 4 KPI OPERASIONAL UTAMA (ABOVE THE FOLD) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <!-- KPI 1: Total Kas Likuid -->
      <button
        @click="emit('navigate', 'journal')"
        type="button"
        class="saas-card p-4 sm:p-5 text-left space-y-2 hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group min-w-0"
      >
        <div class="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
          <span class="truncate group-hover:text-emerald-800">Total Kas Likuid</span>
          <span class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Icon name="wallet" custom-class="w-4 h-4" />
          </span>
        </div>
        <div class="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums truncate">
          Rp {{ formatNumber(financeStore.totalBalance) }}
        </div>
        <div class="text-[11px] font-semibold text-emerald-700 truncate">
          {{ financeStore.accounts.length }} rekening aktif →
        </div>
      </button>

      <!-- KPI 2: Omset Penjualan -->
      <button
        @click="emit('open-audit', 'income')"
        type="button"
        class="saas-card p-4 sm:p-5 text-left space-y-2 hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group min-w-0"
      >
        <div class="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
          <span class="truncate group-hover:text-emerald-800">Omset & Kas Masuk</span>
          <span class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Icon name="income" custom-class="w-4 h-4" />
          </span>
        </div>
        <div class="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums truncate">
          Rp {{ formatNumber(financeStore.totalIncome) }}
        </div>
        <div class="text-[11px] font-semibold text-slate-500 truncate">
          {{ posStore.recentOrders.length }} order POS • Audit →
        </div>
      </button>

      <!-- KPI 3: Pengeluaran & HPP -->
      <button
        @click="emit('open-audit', 'expense')"
        type="button"
        class="saas-card p-4 sm:p-5 text-left space-y-2 hover:border-rose-400 hover:shadow-md transition-all cursor-pointer group min-w-0"
      >
        <div class="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
          <span class="truncate group-hover:text-rose-700">Beban & HPP Keluar</span>
          <span class="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <Icon name="expense" custom-class="w-4 h-4" />
          </span>
        </div>
        <div class="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums truncate">
          Rp {{ formatNumber(financeStore.totalExpense) }}
        </div>
        <div class="text-[11px] font-semibold text-slate-500 truncate">
          HPP & operasional • Audit →
        </div>
      </button>

      <!-- KPI 4: Laba Bersih & Margin Real -->
      <button
        @click="emit('open-audit', 'net_profit')"
        type="button"
        class="saas-card p-4 sm:p-5 text-left space-y-2 hover:border-teal-500 hover:shadow-md transition-all cursor-pointer group min-w-0"
      >
        <div class="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
          <span class="truncate group-hover:text-teal-700">Surplus Laba Bersih</span>
          <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Icon name="chart" custom-class="w-4 h-4" />
          </span>
        </div>
        <div
          class="text-lg sm:text-2xl font-extrabold tabular-nums truncate"
          :class="financeStore.netSavings >= 0 ? 'text-emerald-700' : 'text-rose-700'"
        >
          Rp {{ formatNumber(financeStore.netSavings) }}
        </div>
        <div class="text-[11px] font-semibold text-teal-700 truncate">
          Net Margin {{ netMarginPercent }} • P&L →
        </div>
      </button>
    </div>

    <!-- 3. SHORTCUT AKSI OPERASIONAL UTAMA (4 TOMBOL JELAS) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <button
        v-if="authStore.canAccess('pos')"
        @click="emit('navigate', 'pos')"
        type="button"
        class="p-4 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 text-white shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-pointer text-left flex items-center gap-3"
      >
        <div class="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          <Icon name="store" custom-class="w-5 h-5 text-white" />
        </div>
        <div class="min-w-0">
          <div class="font-extrabold text-xs sm:text-sm truncate">Buka Kasir POS</div>
          <div class="text-[11px] text-emerald-100 truncate">Jualan & struk WA</div>
        </div>
      </button>

      <button
        v-if="authStore.canAccess('journal')"
        @click="emit('open-cash-entry', 'expense')"
        type="button"
        class="saas-card p-4 rounded-2xl hover:border-emerald-500 hover:shadow-md active:scale-[0.98] transition-all cursor-pointer text-left flex items-center gap-3"
      >
        <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
          <Icon name="plus" custom-class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <div class="font-extrabold text-xs sm:text-sm text-slate-900 truncate">Catat Kas / Transfer</div>
          <div class="text-[11px] text-slate-500 truncate">Masuk, keluar & saldo</div>
        </div>
      </button>

      <button
        v-if="authStore.canAccess('inventory')"
        @click="emit('navigate', 'inventory')"
        type="button"
        class="saas-card p-4 rounded-2xl hover:border-blue-500 hover:shadow-md active:scale-[0.98] transition-all cursor-pointer text-left flex items-center gap-3"
      >
        <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
          <Icon name="box" custom-class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <div class="font-extrabold text-xs sm:text-sm text-slate-900 truncate">Produk & Stok</div>
          <div class="text-[11px] text-slate-500 truncate">{{ stockStore.products.length }} SKU terdaftar</div>
        </div>
      </button>

      <button
        v-if="authStore.canAccess('auto-recap')"
        @click="emit('navigate', 'auto-recap')"
        type="button"
        class="saas-card p-4 rounded-2xl hover:border-amber-500 hover:shadow-md active:scale-[0.98] transition-all cursor-pointer text-left flex items-center gap-3"
      >
        <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
          <Icon name="sparkles" custom-class="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <div class="font-extrabold text-xs sm:text-sm text-slate-900 truncate">Auto-Rekap Bank</div>
          <div class="text-[11px] text-slate-500 truncate">{{ pendingNotifCount }} menunggu review</div>
        </div>
      </button>
    </div>

    <!-- 4. OPERATIONAL WORKSPACE SPLIT: SALDO REKENING & MUTASI vs STOK & POSISI ASET -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Left Column (7 cols): Rekening Kas + Mutasi Terbaru -->
      <div class="lg:col-span-7 space-y-5">
        <!-- Rekening Kas Bisnis -->
        <div class="saas-card p-4 sm:p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div>
              <h3 class="text-sm sm:text-base font-bold text-slate-900">Saldo Rekening Kas Usaha</h3>
              <p class="text-[11px] text-slate-500">Pemisahan likuiditas tunai, rekening bank & QRIS/e-wallet</p>
            </div>
            <button
              v-if="authStore.canAccess('journal')"
              @click="emit('open-cash-entry', 'transfer')"
              type="button"
              class="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer shrink-0"
            >
              Pindah Saldo
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div
              v-for="acc in financeStore.accounts"
              :key="acc.id"
              class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 min-w-0"
            >
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">{{ acc.type }}</div>
              <div class="text-xs font-bold text-slate-800 truncate">{{ acc.name }}</div>
              <div class="text-sm sm:text-base font-black font-mono text-emerald-800 tabular-nums truncate">
                Rp {{ formatNumber(acc.balance) }}
              </div>
            </div>
          </div>
        </div>

        <!-- Aktivitas Transaksi Terkini -->
        <div class="saas-card p-4 sm:p-5 space-y-3">
          <div class="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <div>
              <h3 class="text-sm sm:text-base font-bold text-slate-900">Transaksi Kas Terkini</h3>
              <p class="text-[11px] text-slate-500">Penjualan POS, mutasi manual & auto-rekap bank</p>
            </div>
            <button
              v-if="authStore.canAccess('journal')"
              @click="emit('navigate', 'journal')"
              type="button"
              class="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
            >
              <span>Buka Jurnal</span>
              <Icon name="chevron-right" custom-class="w-3.5 h-3.5" />
            </button>
          </div>

          <div v-if="financeStore.transactions.length === 0" class="py-8 text-center space-y-2.5">
            <div class="text-xs font-bold text-slate-700">Belum ada aktivitas kas tercatat</div>
            <p class="text-[11px] text-slate-500">Mulai catat modal/beban kas atau selesaikan order pertama di Kasir POS.</p>
            <button
              @click="emit('open-cash-entry', 'income')"
              type="button"
              class="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              + Catat Transaksi Pertama
            </button>
          </div>

          <div v-else class="divide-y divide-slate-100">
            <div
              v-for="t in financeStore.transactions.slice(0, 5)"
              :key="t.id"
              class="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div :class="['w-8 h-8 rounded-xl flex items-center justify-center shrink-0', t.type === 'income' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700']">
                  <Icon :name="t.type === 'income' ? 'income' : 'expense'" custom-class="w-4 h-4" />
                </div>
                <div class="min-w-0">
                  <div class="font-bold text-slate-900 truncate">{{ t.desc }}</div>
                  <div class="text-[11px] text-slate-500 truncate">{{ t.date }} • {{ t.category }} • {{ t.account }}</div>
                </div>
              </div>
              <div :class="['font-extrabold tabular-nums text-xs sm:text-sm shrink-0 whitespace-nowrap', t.type === 'income' ? 'text-emerald-700' : 'text-slate-900']">
                {{ t.type === 'income' ? '+' : '-' }} Rp {{ formatNumber(t.amount) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column (5 cols): Kesehatan Stok Cabang + Posisi Utang/Aset -->
      <div class="lg:col-span-5 space-y-5">
        <!-- Peringatan Stok Kritis & Ringkasan Outlet -->
        <div class="saas-card p-4 sm:p-5 space-y-3">
          <div class="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <div>
              <h3 class="text-sm sm:text-base font-bold text-slate-900">Kesehatan Stok Outlet</h3>
              <p class="text-[11px] text-slate-500">{{ authStore.branches.length }} lokasi aktif • {{ stockStore.products.length }} produk</p>
            </div>
            <button
              v-if="authStore.canAccess('inventory')"
              @click="emit('navigate', 'inventory')"
              type="button"
              class="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
            >
              Kelola Stok →
            </button>
          </div>

          <div v-if="stockStore.products.length === 0" class="py-5 text-center space-y-2">
            <div class="text-xs font-bold text-slate-700">Katalog Produk Masih Kosong</div>
            <button
              @click="emit('open-inventory-add')"
              type="button"
              class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              + Tambah Produk Pertama
            </button>
          </div>

          <div v-else-if="lowStockItems.length === 0" class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
            <Icon name="check" custom-class="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Stok di seluruh outlet saat ini aman di atas batas minimum.</span>
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="item in lowStockItems.slice(0, 4)"
              :key="`${item.branchId}-${item.productId}`"
              class="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200/80 flex items-center justify-between gap-2 text-xs"
            >
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">{{ item.productName }}</div>
                <div class="text-[10px] text-rose-700 truncate">{{ item.branchName }} • Min: {{ item.minAlert }}</div>
              </div>
              <span class="px-2 py-0.5 rounded-lg bg-rose-600 text-white font-mono font-bold text-[11px] shrink-0">
                Sisa {{ item.qty }}
              </span>
            </div>
          </div>
        </div>

        <!-- Ringkasan Utang, Piutang & Nilai Aset Tetap -->
        <div class="saas-card p-4 sm:p-5 space-y-3">
          <div class="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <h3 class="text-sm sm:text-base font-bold text-slate-900">Posisi Aset & Kewajiban</h3>
            <button
              v-if="authStore.canAccess('assets')"
              @click="emit('navigate', 'assets')"
              type="button"
              class="text-xs font-bold text-sky-700 hover:underline cursor-pointer"
            >
              Kelola Aset →
            </button>
          </div>

          <div class="space-y-2.5 text-xs">
            <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span class="font-semibold text-slate-600">Nilai Buku Aset Tetap</span>
              <span class="font-mono font-extrabold text-slate-900">Rp {{ formatNumber(totalAssetsBookValue) }}</span>
            </div>
            <div class="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
              <span class="font-semibold text-amber-900">Sisa Utang Usaha</span>
              <span class="font-mono font-extrabold text-amber-900">Rp {{ formatNumber(financeStore.totalUtang) }}</span>
            </div>
            <div class="flex items-center justify-between p-2.5 rounded-xl bg-sky-50/70 border border-sky-200/70">
              <span class="font-semibold text-sky-900">Piutang Pelanggan</span>
              <span class="font-mono font-extrabold text-sky-900">Rp {{ formatNumber(financeStore.totalPiutang) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useAuthStore } from '../../stores/authStore'
import { useFinanceStore } from '../../stores/financeStore'
import { useStockStore } from '../../stores/stockStore'
import { usePosStore } from '../../stores/posStore'
import { useAutoCaptureStore } from '../../stores/autoCaptureStore'
import Icon from '../common/Icon.vue'

const emit = defineEmits(['navigate', 'open-audit', 'open-cash-entry', 'open-inventory-add'])

const authStore = useAuthStore()
const financeStore = useFinanceStore()
const stockStore = useStockStore()
const posStore = usePosStore()
const autoCaptureStore = useAutoCaptureStore()

onMounted(() => {
  if (localStorage.getItem('cakue_auth_token')) {
    autoCaptureStore.loadCaptures().catch(() => {})
  }
})

const pendingNotifCount = computed(() => Number(autoCaptureStore.stats?.pending_count || 0))

const totalAssetsBookValue = computed(() => {
  return stockStore.assets.reduce((sum, a) => sum + (Number(a.currentValue) || 0), 0)
})

const netMarginPercent = computed(() => {
  if (financeStore.totalIncome <= 0) return '0.0%'
  return `${((financeStore.netSavings / financeStore.totalIncome) * 100).toFixed(1)}%`
})

const completedSetupCount = computed(() => {
  let c = 0
  if (stockStore.products.length > 0) c++
  if (financeStore.transactions.length > 0) c++
  if (posStore.recentOrders.length > 0) c++
  return c
})

const showSetupChecklist = computed(() => {
  return completedSetupCount.value < 3 && (stockStore.products.length === 0 || financeStore.transactions.length === 0)
})

const lowStockItems = computed(() => {
  const outletBranches = authStore.branches.filter(b => b.type !== 'warehouse')
  const branchesToCheck = outletBranches.length > 0 ? outletBranches : authStore.branches
  const items = []
  for (const prod of stockStore.products) {
    const minAlert = Number(prod.minAlert) || 10
    for (const br of branchesToCheck) {
      const qty = Number(stockStore.branchStocks[br.id]?.[prod.id] ?? 0)
      if (qty <= minAlert) {
        items.push({
          branchId: br.id,
          branchName: br.name,
          productId: prod.id,
          productName: prod.name,
          qty,
          minAlert
        })
      }
    }
  }
  return items.sort((a, b) => a.qty - b.qty)
})

function formatNumber(n) {
  return (Number(n) || 0).toLocaleString('id-ID')
}
</script>
