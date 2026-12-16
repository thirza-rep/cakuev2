<template>
  <div class="min-h-screen flex items-center justify-center p-4 bg-slate-50 relative overflow-hidden">
    <!-- Background Subtle Dots -->
    <div class="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] opacity-40"></div>

    <div class="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-8 space-y-6">
      <!-- Brand Header -->
      <div class="text-center space-y-2">
        <button 
          @click="$emit('go-onboarding')" 
          type="button" 
          class="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-emerald-700 transition-colors cursor-pointer mb-1"
        >
          <Icon name="chevron-left" custom-class="w-3.5 h-3.5" />
          <span>Kembali ke Beranda Utama</span>
        </button>
        <div class="relative w-12 h-12 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center p-2 mx-auto mb-1">
          <img src="/logo.png" alt="CAKUE Logo" class="w-full h-full object-contain" />
        </div>
        <h2 class="text-2xl font-bold tracking-tight text-slate-900">Masuk ke CAKUE</h2>
        <p class="text-xs text-slate-500">Catatan Keuangan Gue — Terpercaya, Modern & Aman</p>
      </div>

      <!-- Google One-Click Login -->
      <div class="space-y-4">
        <button 
          @click="handleGoogleLogin"
          type="button"
          :disabled="isLoading || isGoogleLoading"
          class="w-full flex items-center justify-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 transition-all shadow-xs cursor-pointer disabled:opacity-50"
        >
          <svg v-if="!isGoogleLoading" class="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <svg v-else class="animate-spin w-4 h-4 text-emerald-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span v-if="isGoogleLoading">Menghubungkan ke Google...</span>
          <span v-else>Lanjutkan dengan Akun Google</span>
        </button>

        <div class="relative flex items-center justify-center py-1">
          <div class="border-t border-slate-200 w-full"></div>
          <span class="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider absolute">atau email</span>
        </div>

        <!-- Error Message Banner -->
        <div v-if="errorMessage" class="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs space-y-2">
          <div class="flex items-start gap-2">
            <Icon name="alert-circle" custom-class="w-4 h-4 shrink-0 mt-0.5" />
            <span>{{ errorMessage }}</span>
          </div>
          <button
            v-if="isNativeWebViewError"
            type="button"
            @click="openInSystemBrowser"
            class="w-full py-2 px-3 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-100/60 font-bold text-[11px] cursor-pointer transition-colors"
          >
            Buka cakue.codevits.site di Browser Chrome
          </button>
        </div>

        <!-- Form Email & Password -->
        <form @submit.prevent="handleSubmit" class="space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Email atau Username</label>
            <input 
              v-model="email" 
              type="text" 
              required
              placeholder="nama@email.com atau username" 
              class="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:bg-white transition-all shadow-2xs placeholder:text-slate-400"
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-xs font-bold text-slate-700">Kata Sandi</label>
              <div class="flex items-center gap-2">
                <button 
                  type="button" 
                  @click="showPassword = !showPassword" 
                  class="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer flex items-center gap-1"
                  :title="showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'"
                >
                  <Icon :name="showPassword ? 'eye-off' : 'eye'" custom-class="w-3.5 h-3.5" />
                  <span>{{ showPassword ? 'Tutup' : 'Lihat' }}</span>
                </button>
                <span class="text-slate-300">•</span>
                <button 
                  type="button" 
                  @click="showForgotModal = true" 
                  class="text-[11px] text-emerald-700 hover:underline font-medium cursor-pointer"
                >
                  Lupa kata sandi?
                </button>
              </div>
            </div>
            <div class="relative">
              <input 
                v-model="password" 
                :type="showPassword ? 'text' : 'password'" 
                required
                placeholder="••••••••" 
                class="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:bg-white transition-all shadow-2xs placeholder:text-slate-400"
              />
            </div>
          </div>

          <button 
            type="submit" 
            :disabled="isLoading || !email || !password"
            class="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <svg v-if="isLoading" class="animate-spin w-4 h-4 text-white" viewBox="0 0 24 24" fill="none">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span v-if="isLoading">Menghubungkan ke Server...</span>
            <span v-else>Masuk ke Aplikasi</span>
          </button>
        </form>

        <!-- Switch to Register -->
        <div class="text-center pt-2 text-xs text-slate-500">
          Belum memiliki akun? 
          <button @click="$emit('switch-view', 'register')" class="text-emerald-700 font-bold hover:underline">
            Daftar Akun Baru
          </button>
        </div>

        <!-- Server IP Indicator & Settings -->
        <div class="pt-3 border-t border-slate-100 text-center">
          <button 
            type="button"
            @click="showServerConfig = !showServerConfig"
            class="text-[11px] text-slate-400 hover:text-slate-600 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span class="w-2 h-2 rounded-full" :class="isServerOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'"></span>
            <span>Server: {{ currentServerUrl }}</span>
            <Icon name="settings" custom-class="w-3 h-3" />
          </button>

          <!-- Drawer Mini Konfigurasi Server -->
          <div v-if="showServerConfig" class="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2">
            <div class="text-[11px] font-bold text-slate-700">Endpoint Server Backend:</div>
            <div class="flex gap-1.5">
              <input 
                v-model="customServerUrl" 
                type="text" 
                placeholder="http://192.168.1.13:3001" 
                class="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
              />
              <button 
                type="button" 
                @click="saveServerUrl"
                class="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Origin Whitelist Helper (Google Cloud Console) -->
    <div v-if="showOriginModal" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div class="relative w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Icon name="shield-check" custom-class="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 class="text-base font-bold text-slate-900">Konfigurasi Origin Google OAuth</h3>
              <p class="text-xs text-slate-500">Daftarkan domain/IP aplikasi ini agar login Google diizinkan.</p>
            </div>
          </div>
          <button 
            @click="showOriginModal = false" 
            type="button" 
            class="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Icon name="x" custom-class="w-5 h-5" />
          </button>
        </div>

        <div class="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2 text-xs text-amber-900">
          <div class="font-bold flex items-center gap-1.5">
            <Icon name="alert-circle" custom-class="w-4 h-4 text-amber-700 shrink-0" />
            <span>Origin Web Belum Masuk Whitelist Google:</span>
          </div>
          <p class="text-[11px] leading-relaxed text-amber-800">
            Google Identity Services menolak inisialisasi login jika domain / IP browser saat ini belum didaftarkan di <strong>Authorized JavaScript origins</strong> pada Google Cloud Console.
          </p>
        </div>

        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-slate-700">Origin Aplikasi Saat Ini:</label>
          <div class="flex items-center gap-2">
            <code class="flex-1 px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 select-all truncate">
              {{ detectedOrigin }}
            </code>
            <button 
              type="button"
              @click="copyOrigin(detectedOrigin)"
              class="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Icon :name="copiedOrigin ? 'check' : 'copy'" custom-class="w-3.5 h-3.5" />
              <span>{{ copiedOrigin ? 'Tersalin!' : 'Salin Origin' }}</span>
            </button>
          </div>
        </div>

        <div class="space-y-2 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div class="font-bold text-slate-800">Langkah Pendaftaran Cepat:</div>
          <ol class="list-decimal list-inside space-y-1 text-[11px] text-slate-600">
            <li>Buka menu <strong>APIs & Services &gt; Credentials</strong> di Google Cloud Console.</li>
            <li>Pilih Web Client ID Anda (Project: <code>kelompok-464603</code>).</li>
            <li>Tambahkan URL di atas ke kolom <strong>Authorized JavaScript origins</strong>.</li>
            <li>Pastikan juga menambahkan origin lokal: <code>http://localhost:5173</code> dan <code>http://192.168.1.13:5173</code>.</li>
            <li>Klik <strong>Save</strong> (biasanya berlaku dalam 1-2 menit), lalu refresh halaman ini.</li>
          </ol>
        </div>

        <div class="pt-2 flex items-center justify-end gap-2">
          <button 
            type="button" 
            @click="showOriginModal = false"
            class="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Tutup
          </button>
          <button 
            type="button" 
            @click="handleGoogleLogin"
            class="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>Coba Login Lagi</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Forgot Password Modal -->
    <ForgotPasswordModal :show="showForgotModal" @close="showForgotModal = false" />

    <!-- Google Credential Setup Modal (User Explicitly Chooses Personal vs Business) -->
    <GoogleCredentialModal 
      :is-open="showCredentialModal"
      :google-data="pendingGoogleData"
      account-type=""
      @close="showCredentialModal = false"
      @success="showCredentialModal = false"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Capacitor } from '@capacitor/core'
import { useAuthStore } from '../../stores/authStore'
import { getServerUrl, setServerUrl, checkServerHealth } from '../../api/client.js'
import Icon from '../common/Icon.vue'
import ForgotPasswordModal from './ForgotPasswordModal.vue'
import GoogleCredentialModal from './GoogleCredentialModal.vue'

const emit = defineEmits(['switch-view', 'go-onboarding'])
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const errorMessage = ref('')
const isLoading = ref(false)
const isGoogleLoading = ref(false)
const showForgotModal = ref(false)
const showCredentialModal = ref(false)
const pendingGoogleData = ref(null)
const isNativeWebViewError = ref(false)
const showOriginModal = ref(false)
const showServerConfig = ref(false)
const currentServerUrl = ref('')
const customServerUrl = ref('')
const isServerOnline = ref(false)
const detectedOrigin = ref(typeof window !== 'undefined' ? (Capacitor.isNativePlatform() ? 'https://cakue.codevits.site' : window.location.origin) : 'https://cakue.codevits.site')
const copiedOrigin = ref(false)

onMounted(async () => {
  currentServerUrl.value = getServerUrl()
  customServerUrl.value = currentServerUrl.value
  const health = await checkServerHealth()
  isServerOnline.value = health.ok
  if (typeof window !== 'undefined') {
    detectedOrigin.value = Capacitor.isNativePlatform() ? 'https://cakue.codevits.site' : window.location.origin
  }
})

async function handleGoogleLogin() {
  errorMessage.value = ''
  isNativeWebViewError.value = false
  isGoogleLoading.value = true
  try {
    const res = await authStore.loginWithGoogle(null, { 
      accountTypeTarget: null,
      roleTarget: 'owner',
      branchIdTarget: null
    })
    if (res.success) {
      if (res.is_new) {
        pendingGoogleData.value = res.google_data
        showCredentialModal.value = true
      }
    } else {
      if (res.isNativeWebView) {
        isNativeWebViewError.value = true
        errorMessage.value = res.message
      } else if (res.needsOriginWhitelist) {
        showOriginModal.value = true
      } else {
        errorMessage.value = res.message || 'Login dengan Google dibatalkan atau gagal.'
      }
    }
  } catch (err) {
    errorMessage.value = `Terjadi kesalahan login Google: ${err.message}`
  } finally {
    isGoogleLoading.value = false
  }
}

function openInSystemBrowser() {
  window.open('https://cakue.codevits.site', '_blank', 'noopener,noreferrer')
}

async function copyOrigin(text) {
  try {
    await navigator.clipboard.writeText(text)
    copiedOrigin.value = true
    setTimeout(() => {
      copiedOrigin.value = false
    }, 2500)
  } catch (err) {
    console.error('Failed to copy origin:', err)
  }
}

async function handleSubmit() {
  errorMessage.value = ''
  isLoading.value = true
  try {
    const res = await authStore.login(email.value, password.value)
    if (!res.success) {
      errorMessage.value = res.message || 'Gagal masuk. Periksa kembali email dan kata sandi.'
    }
  } catch (err) {
    errorMessage.value = `Terjadi kesalahan: ${err.message}`
  } finally {
    isLoading.value = false
  }
}

function saveServerUrl() {
  setServerUrl(customServerUrl.value)
  currentServerUrl.value = getServerUrl()
  showServerConfig.value = false
  checkServerHealth().then(h => {
    isServerOnline.value = h.ok
  })
}
</script>
