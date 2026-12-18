<template>
  <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-sm">
    <!-- Backdrop dismiss -->
    <div @click="$emit('close')" class="absolute inset-0"></div>

    <!-- Modal Box Container -->
    <div class="relative w-full sm:max-w-lg md:max-w-3xl bg-white rounded-t-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col max-h-[92vh] font-sans">
      <!-- Header -->
      <div class="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0">
            <Icon name="plus" custom-class="w-5 h-5 text-emerald-700" stroke-width="2.5" />
          </div>
          <div>
            <h2 class="text-base sm:text-lg font-black tracking-tight text-slate-900">Catat Keuangan Cepat</h2>
            <p class="text-xs text-slate-500 mt-0.5">Catat pengeluaran, pemasukan, dan mutasi saldo</p>
          </div>
        </div>

        <button
          @click="$emit('close')"
          type="button"
          class="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="Tutup"
        >
          <Icon name="close" custom-class="w-4 h-4" />
        </button>
      </div>

      <!-- Body -->
      <div class="p-4 sm:p-6 overflow-y-auto flex-1">
        <!-- Success State -->
        <div v-if="successMessage" class="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-4 animate-fade-in text-center max-w-md mx-auto">
          <div class="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-sm">
            <Icon name="check" custom-class="w-6 h-6" />
          </div>
          <div>
            <div class="font-extrabold text-base text-emerald-950">Catatan Berhasil Disimpan!</div>
            <p class="text-xs text-emerald-800 mt-1.5">{{ successMessage }}</p>
          </div>
          <div class="pt-1 flex items-center justify-center gap-2">
            <button
              @click="resetSuccessState"
              type="button"
              class="h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all cursor-pointer"
            >
              Catat Lagi
            </button>
            <button
              @click="$emit('close')"
              type="button"
              class="h-11 px-4 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100 transition-all cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>

        <!-- Responsive 1-col mobile / 2-col desktop -->
        <div v-else class="grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-4 md:gap-6 items-start">
          <!-- LEFT COLUMN: Tabs + Inputs -->
          <div class="space-y-4">
            <!-- Sub-Navigation Tabs -->
            <div class="flex items-stretch gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
              <button
                @click="activeMode = 'expense'; resetSuccessState()"
                type="button"
                :class="[
                  'flex-1 min-w-0 h-11 px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer',
                  activeMode === 'expense'
                    ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                ]"
              >
                <Icon name="expense" custom-class="w-3.5 h-3.5 shrink-0" :class="activeMode === 'expense' ? 'text-slate-900' : 'text-slate-400'" />
                <span class="truncate">Pengeluaran</span>
              </button>

              <button
                @click="activeMode = 'income'; resetSuccessState()"
                type="button"
                :class="[
                  'flex-1 min-w-0 h-11 px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer',
                  activeMode === 'income'
                    ? 'bg-white text-emerald-800 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                ]"
              >
                <Icon name="income" custom-class="w-3.5 h-3.5 shrink-0" :class="activeMode === 'income' ? 'text-emerald-600' : 'text-slate-400'" />
                <span class="truncate">Pemasukan</span>
              </button>

              <button
                @click="activeMode = 'transfer'; resetSuccessState()"
                type="button"
                :class="[
                  'flex-1 min-w-0 h-11 px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer',
                  activeMode === 'transfer'
                    ? 'bg-white text-blue-800 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                ]"
              >
                <Icon name="transfer" custom-class="w-3.5 h-3.5 shrink-0" :class="activeMode === 'transfer' ? 'text-blue-600' : 'text-slate-400'" />
                <span class="truncate">Pindah Saldo</span>
              </button>
            </div>

            <!-- EXPENSE FORM -->
            <div v-if="activeMode === 'expense'" class="space-y-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Nominal Pengeluaran</label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">Rp</span>
                  <input
                    :value="formatNumber(expenseForm.amount)"
                    @input="onAmountInput($event, expenseForm)"
                    type="text"
                    inputmode="numeric"
                    placeholder="0"
                    class="w-full h-11 pl-10 pr-4 rounded-xl border text-sm font-black font-mono text-slate-900 focus:outline-none focus:ring-2"
                    :class="isExpenseInsufficient || expenseForm.amount <= 0 ? 'border-rose-400 focus:ring-rose-200 bg-rose-50/30' : 'border-slate-200 focus:ring-emerald-200 focus:border-emerald-500'"
                  />
                </div>
                <p v-if="expenseForm.amount <= 0" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Nominal harus lebih dari Rp 0
                </p>
                <p v-else-if="isExpenseInsufficient" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Saldo {{ expenseForm.account }} tidak mencukupi (tersedia Rp {{ formatNumber(expenseAccountBalance) }})
                </p>
              </div>

              <!-- Mobile Quick Chips (max 4) -->
              <div class="grid grid-cols-4 gap-2 md:hidden">
                <button
                  v-for="preset in quickPresets"
                  :key="preset.value"
                  @click="expenseForm.amount = preset.value"
                  type="button"
                  class="h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
                  :class="expenseForm.amount === preset.value ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                >
                  {{ preset.label }}
                </button>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Keterangan</label>
                <input
                  v-model="expenseForm.desc"
                  type="text"
                  placeholder="Contoh: Makan siang / Beli bahan"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Kategori</label>
                  <select
                    v-model="expenseForm.category"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                  >
                    <option value="Makan & Minum">Makan & Minum</option>
                    <option value="Transportasi">Transportasi</option>
                    <option value="Belanja Harian">Belanja Harian</option>
                    <option value="Tagihan & Utilitas">Tagihan & Utilitas</option>
                    <option value="Operasional">Operasional</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Sumber Rekening</label>
                  <select
                    v-model="expenseForm.account"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                  >
                    <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">
                      {{ acc.name }}
                    </option>
                  </select>
                  <p class="text-[11px] mt-1 font-medium" :class="isExpenseInsufficient ? 'text-rose-600' : 'text-slate-500'">
                    Saldo: Rp {{ formatNumber(expenseAccountBalance) }}
                  </p>
                </div>
              </div>
            </div>

            <!-- INCOME FORM -->
            <div v-else-if="activeMode === 'income'" class="space-y-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Nominal Pemasukan</label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">Rp</span>
                  <input
                    :value="formatNumber(incomeForm.amount)"
                    @input="onAmountInput($event, incomeForm)"
                    type="text"
                    inputmode="numeric"
                    placeholder="0"
                    class="w-full h-11 pl-10 pr-4 rounded-xl border text-sm font-black font-mono text-slate-900 focus:outline-none focus:ring-2"
                    :class="incomeForm.amount <= 0 ? 'border-rose-400 focus:ring-rose-200 bg-rose-50/30' : 'border-slate-200 focus:ring-emerald-200 focus:border-emerald-500'"
                  />
                </div>
                <p v-if="incomeForm.amount <= 0" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Nominal harus lebih dari Rp 0
                </p>
              </div>

              <!-- Mobile Quick Chips (max 4) -->
              <div class="grid grid-cols-4 gap-2 md:hidden">
                <button
                  v-for="preset in quickPresets"
                  :key="preset.value"
                  @click="incomeForm.amount = preset.value"
                  type="button"
                  class="h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
                  :class="incomeForm.amount === preset.value ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                >
                  {{ preset.label }}
                </button>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Keterangan</label>
                <input
                  v-model="incomeForm.desc"
                  type="text"
                  placeholder="Contoh: Penjualan / Gaji / Bonus"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Kategori</label>
                  <select
                    v-model="incomeForm.category"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                  >
                    <option value="Gaji & Upah">Gaji & Upah</option>
                    <option value="Hasil Penjualan">Hasil Penjualan</option>
                    <option value="Bonus & Komisi">Bonus & Komisi</option>
                    <option value="Investasi">Investasi</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Rekening Tujuan</label>
                  <select
                    v-model="incomeForm.account"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
                  >
                    <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">
                      {{ acc.name }}
                    </option>
                  </select>
                  <p class="text-[11px] text-slate-500 mt-1 font-medium">
                    Saldo: Rp {{ formatNumber(incomeAccountBalance) }}
                  </p>
                </div>
              </div>
            </div>

            <!-- TRANSFER FORM -->
            <div v-else class="space-y-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Nominal Pindah Saldo</label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">Rp</span>
                  <input
                    :value="formatNumber(transferForm.amount)"
                    @input="onAmountInput($event, transferForm)"
                    type="text"
                    inputmode="numeric"
                    placeholder="0"
                    class="w-full h-11 pl-10 pr-4 rounded-xl border text-sm font-black font-mono text-slate-900 focus:outline-none focus:ring-2"
                    :class="isTransferInvalid ? 'border-rose-400 focus:ring-rose-200 bg-rose-50/30' : 'border-slate-200 focus:ring-blue-200 focus:border-blue-500'"
                  />
                </div>
                <p v-if="transferForm.amount <= 0" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Nominal harus lebih dari Rp 0
                </p>
                <p v-else-if="transferForm.fromAccount === transferForm.toAccount" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Rekening asal dan tujuan tidak boleh sama
                </p>
                <p v-else-if="transferForm.amount > transferFromBalance" class="text-[11px] text-rose-600 font-semibold mt-1">
                  Saldo {{ transferForm.fromAccount }} tidak mencukupi
                </p>
              </div>

              <!-- Mobile Quick Chips (max 4) -->
              <div class="grid grid-cols-4 gap-2 md:hidden">
                <button
                  v-for="preset in quickPresets"
                  :key="preset.value"
                  @click="transferForm.amount = preset.value"
                  type="button"
                  class="h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
                  :class="transferForm.amount === preset.value ? 'bg-blue-700 text-white border-blue-700' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                >
                  {{ preset.label }}
                </button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Dari Rekening</label>
                  <select
                    v-model="transferForm.fromAccount"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
                  >
                    <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">
                      {{ acc.name }}
                    </option>
                  </select>
                  <p class="text-[11px] mt-1 font-medium" :class="transferForm.amount > transferFromBalance ? 'text-rose-600' : 'text-slate-500'">
                    Saldo: Rp {{ formatNumber(transferFromBalance) }}
                  </p>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Ke Rekening</label>
                  <select
                    v-model="transferForm.toAccount"
                    class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
                  >
                    <option v-for="acc in financeStore.accounts" :key="acc.id" :value="acc.name">
                      {{ acc.name }}
                    </option>
                  </select>
                  <p class="text-[11px] text-slate-500 mt-1 font-medium">
                    Saldo: Rp {{ formatNumber(transferToBalance) }}
                  </p>
                </div>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Catatan (Opsional)</label>
                <input
                  v-model="transferForm.note"
                  type="text"
                  placeholder="Contoh: Tarik tunai / Top up e-wallet"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN (Desktop >= 768px): Preset Nominal + Preview Dampak Saldo + Simpan -->
          <div class="hidden md:flex flex-col gap-4 bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4">
            <div>
              <div class="text-xs font-bold text-slate-700 mb-1.5">Nominal Cepat</div>
              <div class="grid grid-cols-2 gap-2">
                <button
                  v-for="preset in quickPresets"
                  :key="preset.value"
                  @click="applyPreset(preset.value)"
                  type="button"
                  class="h-11 rounded-xl border text-xs font-bold transition-all cursor-pointer"
                  :class="currentAmount === preset.value ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'"
                >
                  Rp {{ formatNumber(preset.value) }}
                </button>
              </div>
            </div>

            <div class="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2 text-xs">
              <div class="font-bold text-slate-800">Preview Dampak Saldo</div>
              <div class="flex items-center justify-between text-slate-600">
                <span>Saldo Saat Ini</span>
                <span class="font-mono font-bold text-slate-900">Rp {{ formatNumber(previewBeforeBalance) }}</span>
              </div>
              <div class="flex items-center justify-between text-slate-600">
                <span>Perubahan</span>
                <span class="font-mono font-bold" :class="activeMode === 'income' ? 'text-emerald-700' : 'text-slate-900'">
                  {{ activeMode === 'income' ? '+' : '-' }} Rp {{ formatNumber(currentAmount) }}
                </span>
              </div>
              <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span class="font-bold text-slate-700">Saldo Setelahnya</span>
                <span
                  class="font-mono font-black"
                  :class="previewAfterBalance < 0 ? 'text-rose-600' : 'text-slate-900'"
                >
                  Rp {{ formatNumber(Math.max(0, previewAfterBalance)) }}
                </span>
              </div>
            </div>

            <button
              @click="handleSubmit"
              :disabled="!canSubmit"
              type="button"
              class="w-full h-11 rounded-xl text-xs font-black text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              :class="submitBtnClass"
            >
              {{ submitLabel }}
            </button>
          </div>
        </div>
      </div>

      <!-- Sticky Footer (Mobile <= 767px) -->
      <div v-if="!successMessage" class="md:hidden p-4 border-t border-slate-100 bg-white shrink-0">
        <button
          @click="handleSubmit"
          :disabled="!canSubmit"
          type="button"
          class="w-full h-11 rounded-xl text-xs font-black text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          :class="submitBtnClass"
        >
          {{ submitLabel }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useFinanceStore } from '../../stores/financeStore'
import Icon from '../common/Icon.vue'

defineEmits(['close'])

const financeStore = useFinanceStore()

const quickPresets = [
  { label: '10k', value: 10000 },
  { label: '25k', value: 25000 },
  { label: '50k', value: 50000 },
  { label: '100k', value: 100000 }
]

const defaultPrimaryAccount = computed(() => {
  return financeStore.bankAccounts[0]?.name || financeStore.accounts[0]?.name || 'Bank Operasional'
})
const defaultCashAccount = computed(() => {
  return financeStore.cashAccounts[0]?.name || financeStore.accounts[1]?.name || financeStore.accounts[0]?.name || 'Dompet Tunai (Kas Utama)'
})

const activeMode = ref('expense')
const successMessage = ref('')

const expenseForm = ref({
  amount: 25000,
  desc: 'Makan Siang',
  category: 'Makan & Minum',
  account: defaultPrimaryAccount.value
})

const incomeForm = ref({
  amount: 500000,
  desc: 'Hasil Penjualan',
  category: 'Hasil Penjualan',
  account: defaultPrimaryAccount.value
})

const transferForm = ref({
  fromAccount: defaultPrimaryAccount.value,
  toAccount: defaultCashAccount.value,
  amount: 100000,
  note: 'Tarik Tunai'
})

watch(
  () => financeStore.accounts,
  (accs) => {
    if (!accs || accs.length === 0) return
    const names = accs.map(a => a.name)
    if (!names.includes(expenseForm.value.account)) expenseForm.value.account = defaultPrimaryAccount.value
    if (!names.includes(incomeForm.value.account)) incomeForm.value.account = defaultPrimaryAccount.value
    if (!names.includes(transferForm.value.fromAccount)) transferForm.value.fromAccount = defaultPrimaryAccount.value
    if (!names.includes(transferForm.value.toAccount)) transferForm.value.toAccount = defaultCashAccount.value
  },
  { immediate: true, deep: true }
)

const expenseAccountBalance = computed(() => {
  return financeStore.accounts.find(a => a.name === expenseForm.value.account)?.balance || 0
})
const incomeAccountBalance = computed(() => {
  return financeStore.accounts.find(a => a.name === incomeForm.value.account)?.balance || 0
})
const transferFromBalance = computed(() => {
  return financeStore.accounts.find(a => a.name === transferForm.value.fromAccount)?.balance || 0
})
const transferToBalance = computed(() => {
  return financeStore.accounts.find(a => a.name === transferForm.value.toAccount)?.balance || 0
})

const isExpenseInsufficient = computed(() => expenseForm.value.amount > expenseAccountBalance.value)
const isTransferInvalid = computed(() => {
  return (
    transferForm.value.amount <= 0 ||
    transferForm.value.fromAccount === transferForm.value.toAccount ||
    transferForm.value.amount > transferFromBalance.value
  )
})

const currentAmount = computed(() => {
  if (activeMode.value === 'expense') return expenseForm.value.amount || 0
  if (activeMode.value === 'income') return incomeForm.value.amount || 0
  return transferForm.value.amount || 0
})

const previewBeforeBalance = computed(() => {
  if (activeMode.value === 'expense') return expenseAccountBalance.value
  if (activeMode.value === 'income') return incomeAccountBalance.value
  return transferFromBalance.value
})

const previewAfterBalance = computed(() => {
  if (activeMode.value === 'income') return previewBeforeBalance.value + currentAmount.value
  return previewBeforeBalance.value - currentAmount.value
})

const canSubmit = computed(() => {
  if (activeMode.value === 'expense') {
    return expenseForm.value.amount > 0 && !!expenseForm.value.desc?.trim() && !isExpenseInsufficient.value
  }
  if (activeMode.value === 'income') {
    return incomeForm.value.amount > 0 && !!incomeForm.value.desc?.trim()
  }
  return !isTransferInvalid.value
})

const submitLabel = computed(() => {
  if (activeMode.value === 'expense') return 'Simpan Pengeluaran'
  if (activeMode.value === 'income') return 'Simpan Pemasukan'
  return 'Simpan Pindah Saldo'
})

const submitBtnClass = computed(() => {
  if (activeMode.value === 'income') return 'bg-emerald-700 hover:bg-emerald-800'
  if (activeMode.value === 'transfer') return 'bg-blue-700 hover:bg-blue-800'
  return 'bg-slate-900 hover:bg-slate-800'
})

function formatNumber(num) {
  return (num || 0).toLocaleString('id-ID')
}

function onAmountInput(event, targetForm) {
  const digits = String(event.target.value || '').replace(/\D/g, '')
  targetForm.amount = digits ? Number(digits) : 0
}

function applyPreset(val) {
  if (activeMode.value === 'expense') expenseForm.value.amount = val
  else if (activeMode.value === 'income') incomeForm.value.amount = val
  else transferForm.value.amount = val
}

function resetSuccessState() {
  successMessage.value = ''
}

function handleSubmit() {
  if (!canSubmit.value) return
  if (activeMode.value === 'expense') {
    financeStore.addTransaction({
      desc: expenseForm.value.desc.trim(),
      category: expenseForm.value.category,
      type: 'expense',
      amount: expenseForm.value.amount,
      account: expenseForm.value.account,
      tag: 'Catat Cepat',
      updateBalance: true
    })
    successMessage.value = `Pengeluaran Rp ${formatNumber(expenseForm.value.amount)} ("${expenseForm.value.desc}") dicatat dari ${expenseForm.value.account}.`
  } else if (activeMode.value === 'income') {
    financeStore.addTransaction({
      desc: incomeForm.value.desc.trim(),
      category: incomeForm.value.category,
      type: 'income',
      amount: incomeForm.value.amount,
      account: incomeForm.value.account,
      tag: 'Catat Cepat',
      updateBalance: true
    })
    successMessage.value = `Pemasukan Rp ${formatNumber(incomeForm.value.amount)} ("${incomeForm.value.desc}") ditambahkan ke ${incomeForm.value.account}.`
  } else {
    const ok = financeStore.transferFunds({
      fromAccount: transferForm.value.fromAccount,
      toAccount: transferForm.value.toAccount,
      amount: transferForm.value.amount,
      note: transferForm.value.note
    })
    if (ok) {
      successMessage.value = `Pindah dana Rp ${formatNumber(transferForm.value.amount)} dari ${transferForm.value.fromAccount} ke ${transferForm.value.toAccount} berhasil.`
    }
  }
}
</script>

<style scoped>
@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
.animate-fade-in {
  animation: fadeIn 0.25s ease-out;
}
</style>
