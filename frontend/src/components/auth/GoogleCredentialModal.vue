<template>
  <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
    <div class="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5 my-auto max-h-[94vh] overflow-y-auto">
      <!-- Header with CAKUE Logo & Google Account Badge -->
      <div class="text-center space-y-2">
        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span>Google OAuth Terhubung</span>
        </div>

        <div class="flex items-center justify-center gap-3 pt-1">
          <img
            v-if="googleData?.avatar_url"
            :src="googleData.avatar_url"
            alt="Google Avatar"
            class="w-11 h-11 rounded-xl border border-slate-200 shadow-xs object-cover"
          />
          <div v-else class="w-11 h-11 rounded-xl bg-emerald-700 text-white font-black text-base flex items-center justify-center">
            {{ (googleData?.name || googleData?.email || 'U').charAt(0).toUpperCase() }}
          </div>
          <div class="text-left min-w-0">
            <h3 class="text-sm font-bold text-slate-900 leading-tight truncate">{{ googleData?.name || 'Pengguna Baru' }}</h3>
            <p class="text-xs text-slate-500 font-medium truncate">{{ googleData?.email || 'email@gmail.com' }}</p>
          </div>
        </div>

        <div>
          <h2 class="text-lg font-black text-slate-900 tracking-tight">Lengkapi Jenis Akun & Keamanan</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Pilih apakah akun ini untuk pencatatan Pribadi atau operasional Usaha/UMKM.
          </p>
        </div>
      </div>

      <!-- Error Banner -->
      <div v-if="errorMessage" class="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start gap-2">
        <Icon name="alert-circle" custom-class="w-4 h-4 shrink-0 mt-0.5" />
        <span>{{ errorMessage }}</span>
      </div>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <!-- Step 1: Pilih Jenis Akun secara eksplisit -->
        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-slate-700">1. Pilih Jenis Akun CAKUE</label>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              @click="selectedAccountType = 'personal'"
              :class="[
                'p-3 rounded-xl border text-left transition-all cursor-pointer',
                selectedAccountType === 'personal'
                  ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              ]"
            >
              <div class="flex items-center justify-between mb-1">
                <Icon name="wallet" custom-class="w-4 h-4 text-emerald-700" />
                <span v-if="selectedAccountType === 'personal'" class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-700 text-white">DIPILIH</span>
              </div>
              <div class="text-xs font-extrabold text-slate-900">Akun Pribadi</div>
              <div class="text-[10px] text-slate-500 mt-0.5 leading-snug">Dompet pribadi, mutasi harian, utang & auto-rekap.</div>
            </button>

            <button
              type="button"
              @click="selectedAccountType = 'business'"
              :class="[
                'p-3 rounded-xl border text-left transition-all cursor-pointer',
                selectedAccountType === 'business'
                  ? 'bg-teal-50 border-teal-600 ring-2 ring-teal-500/20'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              ]"
            >
              <div class="flex items-center justify-between mb-1">
                <Icon name="store" custom-class="w-4 h-4 text-teal-700" />
                <span v-if="selectedAccountType === 'business'" class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-teal-700 text-white">DIPILIH</span>
              </div>
              <div class="text-xs font-extrabold text-slate-900">Akun Usaha</div>
              <div class="text-[10px] text-slate-500 mt-0.5 leading-snug">Kasir POS, cabang, stok produk, jurnal usaha & aset.</div>
            </button>
          </div>
          <p v-if="!selectedAccountType" class="text-[11px] font-semibold text-amber-700">
            Silakan pilih Akun Pribadi atau Akun Usaha terlebih dahulu.
          </p>
        </div>

        <!-- Conditional Nama Usaha & Outlet jika memilih Akun Usaha -->
        <div v-if="selectedAccountType === 'business'" class="p-3 bg-teal-50/60 border border-teal-200 rounded-2xl space-y-2.5">
          <div>
            <label class="block text-xs font-bold text-teal-950 mb-1">Nama Usaha / Toko</label>
            <input
              v-model="companyName"
              type="text"
              required
              maxlength="80"
              placeholder="Contoh: Kopi Kenangan Senja / Toko Berkah"
              class="w-full px-3 py-2 text-xs bg-white border border-teal-200 rounded-xl text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-teal-900 mb-1">Nama Outlet Pertama (Opsional)</label>
            <input
              v-model="branchName"
              type="text"
              maxlength="80"
              :placeholder="companyName ? `Outlet Utama - ${companyName}` : 'Outlet Utama'"
              class="w-full px-3 py-1.5 text-xs bg-white border border-teal-200 rounded-xl text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <!-- Username Field -->
        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-xs font-bold text-slate-700">2. Username Akun</label>
            <span class="text-[10px] text-slate-400">Huruf, angka & underscore</span>
          </div>
          <div class="relative">
            <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 font-bold text-xs">@</span>
            <input
              v-model="username"
              type="text"
              required
              maxlength="30"
              placeholder="contoh: budi_santoso"
              class="w-full pl-7 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all"
              @input="cleanUsernameInput"
            />
          </div>
          <p v-if="username && username.length < 3" class="text-[11px] text-amber-600 mt-1 font-medium">
            Username minimal 3 karakter.
          </p>
        </div>

        <!-- Password Field -->
        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-xs font-bold text-slate-700">3. Kata Sandi Cadangan</label>
            <button
              type="button"
              @click="showPassword = !showPassword"
              class="text-[11px] text-emerald-700 font-semibold hover:underline"
            >
              {{ showPassword ? 'Sembunyikan' : 'Lihat' }}
            </button>
          </div>
          <input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            required
            placeholder="Minimal 6 karakter kombinasi huruf & angka"
            class="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all"
          />
        </div>

        <!-- Confirm Password Field -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Konfirmasi Kata Sandi</label>
          <input
            v-model="confirmPassword"
            :type="showPassword ? 'text' : 'password'"
            required
            placeholder="Ketik ulang kata sandi"
            class="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all"
          />
        </div>

        <!-- Password Requirement Checklist -->
        <div class="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 gap-1.5 text-[11px]">
          <div class="flex items-center gap-1.5" :class="isLengthValid ? 'text-emerald-700 font-semibold' : 'text-slate-400'">
            <Icon :name="isLengthValid ? 'check' : 'circle'" custom-class="w-3.5 h-3.5 shrink-0" />
            <span>Min. 6 karakter</span>
          </div>
          <div class="flex items-center gap-1.5" :class="hasLetter ? 'text-emerald-700 font-semibold' : 'text-slate-400'">
            <Icon :name="hasLetter ? 'check' : 'circle'" custom-class="w-3.5 h-3.5 shrink-0" />
            <span>Mengandung huruf</span>
          </div>
          <div class="flex items-center gap-1.5" :class="hasNumber ? 'text-emerald-700 font-semibold' : 'text-slate-400'">
            <Icon :name="hasNumber ? 'check' : 'circle'" custom-class="w-3.5 h-3.5 shrink-0" />
            <span>Mengandung angka</span>
          </div>
          <div class="flex items-center gap-1.5" :class="isMatched ? 'text-emerald-700 font-semibold' : 'text-slate-400'">
            <Icon :name="isMatched ? 'check' : 'circle'" custom-class="w-3.5 h-3.5 shrink-0" />
            <span>Sandi cocok</span>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="space-y-2 pt-1">
          <button
            type="submit"
            :disabled="!isFormValid || isLoading"
            class="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <svg v-if="isLoading" class="animate-spin w-4 h-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span v-if="isLoading">Mendaftarkan Akun ke PostgreSQL...</span>
            <span v-else>
              Buat {{ selectedAccountType === 'personal' ? 'Akun Pribadi' : (selectedAccountType === 'business' ? 'Akun Usaha' : 'Akun CAKUE') }} & Masuk
            </span>
          </button>

          <button
            type="button"
            @click="handleCancel"
            class="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          >
            Batal & Gunakan Akun Lain
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useAuthStore } from '../../stores/authStore'
import Icon from '../common/Icon.vue'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  googleData: {
    type: Object,
    default: () => null
  },
  accountType: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['close', 'success'])
const authStore = useAuthStore()

const selectedAccountType = ref('')
const companyName = ref('')
const branchName = ref('')
const username = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const isLoading = ref(false)
const errorMessage = ref('')

watch(
  [() => props.isOpen, () => props.googleData, () => props.accountType],
  ([open, val, accType]) => {
    if (!open) return
    errorMessage.value = ''
    selectedAccountType.value = accType === 'personal' || accType === 'business'
      ? accType
      : (val?.account_type === 'personal' || val?.account_type === 'business' ? val.account_type : '')
    if (val?.company_name) {
      companyName.value = val.company_name
    } else if (!companyName.value && val?.name) {
      companyName.value = `Usaha ${val.name}`
    }
    if (val?.email && !username.value) {
      username.value = val.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase()
    }
  },
  { immediate: true }
)

function cleanUsernameInput() {
  username.value = username.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
}

const isLengthValid = computed(() => password.value.length >= 6)
const hasLetter = computed(() => /[A-Za-z]/.test(password.value))
const hasNumber = computed(() => /\d/.test(password.value))
const isMatched = computed(() => password.value.length > 0 && password.value === confirmPassword.value)

const isFormValid = computed(() => {
  const accountChosen = selectedAccountType.value === 'personal' || selectedAccountType.value === 'business'
  const businessValid = selectedAccountType.value !== 'business' || companyName.value.trim().length >= 2
  return (
    accountChosen &&
    businessValid &&
    username.value.length >= 3 &&
    isLengthValid.value &&
    hasLetter.value &&
    hasNumber.value &&
    isMatched.value
  )
})

async function handleSubmit() {
  if (!isFormValid.value) return
  errorMessage.value = ''
  isLoading.value = true

  try {
    const res = await authStore.registerWithGoogle({
      username: username.value,
      password: password.value,
      accountType: selectedAccountType.value,
      companyName: selectedAccountType.value === 'business' ? companyName.value.trim() : null,
      branchName: selectedAccountType.value === 'business' ? branchName.value.trim() : null
    })

    if (res.success) {
      emit('success', res.user)
      emit('close')
    } else {
      errorMessage.value = res.message || 'Gagal mendaftar akun. Silakan periksa kembali data Anda.'
    }
  } catch (err) {
    errorMessage.value = `Terjadi kesalahan: ${err.message}`
  } finally {
    isLoading.value = false
  }
}

function handleCancel() {
  emit('close')
}
</script>
