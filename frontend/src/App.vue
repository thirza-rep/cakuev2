<template>
  <div class="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-emerald-600 selection:text-white">
    <!-- View 1: Autentikasi / Onboarding (Jika belum login) -->
    <template v-if="!authStore.isAuthenticated">
      <!-- 1. Onboarding Utama (Landing & Feature Showcase) -->
      <OnboardingView 
        v-if="authView === 'onboarding'" 
        @go-login="authView = 'login'" 
        @go-register="authView = 'register'" 
      />

      <!-- 2. Form Login -->
      <LoginView 
        v-else-if="authView === 'login'" 
        @switch-view="v => authView = v" 
        @go-onboarding="authView = 'onboarding'" 
      />

      <!-- 3. Form Register -->
      <RegisterView 
        v-else-if="authView === 'register'" 
        @switch-view="v => authView = v" 
        @go-onboarding="authView = 'onboarding'" 
      />
    </template>

    <!-- View 2: Aplikasi Utama (Setelah Login - Opsi B: Pemisahan Mutlak) -->
    <template v-else>
      <!-- PORTAL 1: PRIBADI / PERORANGAN (Mobile Banking Style) -->
      <PersonalPortal 
        v-if="authStore.accountType === 'personal'" 
        @toggle-ai="isAiDrawerOpen = !isAiDrawerOpen"
      />

      <!-- PORTAL 2: USAHA / UMKM (Modern SaaS & ERP Suite) -->
      <BusinessPortal 
        v-else 
        @toggle-ai="isAiDrawerOpen = !isAiDrawerOpen"
      />

      <!-- Modals & Drawers -->
      <OnboardingModal />
      <AiCopilotDrawer :is-open="isAiDrawerOpen" @close="isAiDrawerOpen = false" />
    </template>

    <!-- In-App Auto-Updater Notification & Shortcut Engine -->
    <UpdateManager />
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useAuthStore } from './stores/authStore'
import { useSyncStore } from './stores/syncStore'
import { useUpdateStore } from './stores/updateStore'
import { useAutoCaptureStore } from './stores/autoCaptureStore'
import OnboardingView from './components/onboarding/OnboardingView.vue'
import LoginView from './components/auth/LoginView.vue'
import RegisterView from './components/auth/RegisterView.vue'
import OnboardingModal from './components/onboarding/OnboardingModal.vue'
import PersonalPortal from './components/personal/PersonalPortal.vue'
import BusinessPortal from './components/business/BusinessPortal.vue'
import AiCopilotDrawer from './components/ai/AiCopilotDrawer.vue'
import UpdateManager from './components/common/UpdateManager.vue'

const authStore = useAuthStore()
const syncStore = useSyncStore()
const updateStore = useUpdateStore()
const autoCaptureStore = useAutoCaptureStore()
const authView = ref('onboarding')
const isAiDrawerOpen = ref(false)
let updatePollTimer = null

function handleOnline() {
  if (authStore.isAuthenticated) {
    authStore.bootstrapFromServer(authStore.currentUser)
  }
  updateStore.checkForUpdates({ silent: true })
}

function handleWindowFocus() {
  updateStore.checkForUpdates({ silent: true })
}

function handleGlobalShortcut(e) {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'u' || e.key === 'U')) {
    e.preventDefault()
    updateStore.handleShortcutTrigger()
  }
}

onMounted(() => {
  if (authStore.isAuthenticated && localStorage.getItem('cakue_auth_token')) {
    authStore.bootstrapFromServer(authStore.currentUser)
  } else {
    syncStore.checkConnectivity()
  }
  updateStore.initUpdater()
  autoCaptureStore.initNativeListener()
  updatePollTimer = setInterval(() => {
    updateStore.checkForUpdates({ silent: true })
  }, 180000)
  window.addEventListener('online', handleOnline)
  window.addEventListener('focus', handleWindowFocus)
  window.addEventListener('keydown', handleGlobalShortcut)
})

onUnmounted(() => {
  if (updatePollTimer) clearInterval(updatePollTimer)
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('focus', handleWindowFocus)
  window.removeEventListener('keydown', handleGlobalShortcut)
})

// Jika user logout di mana pun, otomatis kembali ke Onboarding Utama
watch(() => authStore.isAuthenticated, (newVal) => {
  if (!newVal) {
    authView.value = 'onboarding'
  }
})
</script>
