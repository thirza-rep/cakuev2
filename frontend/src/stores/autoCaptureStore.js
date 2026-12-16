import { defineStore } from 'pinia'
import { ref } from 'vue'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { apiFetch, getServerUrl } from '../api/client.js'
import { useAuthStore } from './authStore'

const BankNotif = registerPlugin('BankNotif')

export const SUPPORTED_PROVIDERS = [
  'BCA', 'Blu BCA', 'Mandiri', 'BRI', 'BNI', 'BSI', 'SeaBank', 'Bank Jago', 'GoBiz', 'GrabMerchant', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'Flip', 'QRIS'
]

export const useAutoCaptureStore = defineStore('autoCapture', () => {
  const captures = ref([])
  const settings = ref({
    autoPostEnabled: false,
    minConfidence: 0.7,
    providerAccountMap: {},
    webhookToken: ''
  })
  const stats = ref({
    pending_count: 0,
    posted_count: 0,
    auto_income: 0,
    auto_expense: 0
  })
  const loading = ref(false)
  const lastResult = ref(null)
  const nativeStatus = ref({
    isAndroid: Capacitor.isNativePlatform(),
    granted: false,
    enabled: localStorage.getItem('cakue_bank_notif_enabled') === 'true',
    pendingCount: 0,
    androidSdk: 0,
    lastCapturedAt: 0,
    lastPackage: '',
    lastTitle: '',
    lastPostStatus: '',
    lastError: ''
  })

  function getWorkspaceHeaders() {
    const authStore = useAuthStore()
    const email = (authStore.currentUser?.email || authStore.user?.email || '').toLowerCase().trim()
    return email ? { 'X-Workspace-Email': email } : {}
  }

  async function refreshNativeStatus() {
    if (!Capacitor.isNativePlatform()) return
    try {
      const res = await BankNotif.getStatus()
      nativeStatus.value = {
        isAndroid: true,
        granted: Boolean(res?.granted),
        enabled: Boolean(res?.enabled),
        pendingCount: Number(res?.pendingCount || 0),
        androidSdk: Number(res?.androidSdk || 0),
        lastCapturedAt: Number(res?.lastCapturedAt || 0),
        lastPackage: res?.lastPackage || '',
        lastTitle: res?.lastTitle || '',
        lastPostStatus: res?.lastPostStatus || '',
        lastError: res?.lastError || ''
      }
    } catch (e) {}
  }

  async function syncNativeConfig(enabledOverride = null) {
    if (!Capacitor.isNativePlatform()) return
    const authStore = useAuthStore()
    const token = localStorage.getItem('cakue_auth_token') || ''
    const ownerEmail = (authStore.currentUser?.email || authStore.user?.email || '').toLowerCase().trim()
    const enabled = enabledOverride !== null ? Boolean(enabledOverride) : nativeStatus.value.enabled
    localStorage.setItem('cakue_bank_notif_enabled', String(enabled))
    nativeStatus.value.enabled = enabled

    try {
      await BankNotif.configure({
        serverUrl: getServerUrl(),
        authToken: token,
        ownerEmail,
        enabled
      })
      if (enabled && token) {
        await BankNotif.flushPending()
      }
      await refreshNativeStatus()
    } catch (e) {}
  }

  async function initNativeListener() {
    if (!Capacitor.isNativePlatform()) return
    await syncNativeConfig()
    try {
      BankNotif.addListener('bankNotificationCaptured', () => {
        loadCaptures()
        useAuthStore().bootstrapFromServer()
      })
    } catch (e) {}
  }

  async function openAndroidNotifSettings() {
    if (!Capacitor.isNativePlatform()) return
    await BankNotif.openNotificationSettings()
  }

  async function openAndroidAppInfo() {
    if (!Capacitor.isNativePlatform()) return
    await BankNotif.openAppInfoSettings()
  }

  async function triggerNativeTestNotification() {
    if (!Capacitor.isNativePlatform()) {
      return { success: false, message: 'Khusus aplikasi Android APK.' }
    }
    await syncNativeConfig(true)
    const res = await BankNotif.triggerTestNotification({
      amount: '75.000',
      text: 'Pembayaran QRIS GoBiz diterima sebesar Rp 75.000 dari Pelanggan Uji HP'
    })
    if (res?.success) {
      await new Promise(r => setTimeout(r, 1500))
      await Promise.all([loadCaptures(), refreshNativeStatus()])
    }
    return res
  }

  async function loadCaptures() {
    loading.value = true
    try {
      const res = await apiFetch('/api/finance/auto-capture', {
        method: 'GET',
        headers: getWorkspaceHeaders()
      })
      if (res.success) {
        captures.value = res.captures || []
        if (res.settings) settings.value = res.settings
        if (res.stats) stats.value = res.stats
      }
      return res
    } finally {
      loading.value = false
    }
  }

  async function saveSettings(updated) {
    const payload = {
      autoPostEnabled: updated.autoPostEnabled ?? settings.value.autoPostEnabled,
      minConfidence: updated.minConfidence ?? settings.value.minConfidence,
      providerAccountMap: updated.providerAccountMap ?? settings.value.providerAccountMap
    }
    const res = await apiFetch('/api/finance/auto-capture/settings', {
      method: 'PUT',
      headers: getWorkspaceHeaders(),
      body: JSON.stringify(payload)
    })
    if (res.success) {
      settings.value = { ...settings.value, ...payload }
    }
    return res
  }

  async function ingestNotification({ packageName, title, text, source = 'web_simulator', forceIgnoreDuplicate = false }) {
    const res = await apiFetch('/api/finance/auto-capture', {
      method: 'POST',
      headers: getWorkspaceHeaders(),
      body: JSON.stringify({ packageName, title, text, source, forceIgnoreDuplicate })
    })
    lastResult.value = res
    if (res.success) {
      await loadCaptures()
      if (res.status === 'auto_posted') {
        await useAuthStore().bootstrapFromServer()
      }
    }
    return res
  }

  async function approveCapture(id, overrides = {}) {
    const res = await apiFetch(`/api/finance/auto-capture/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: getWorkspaceHeaders(),
      body: JSON.stringify(overrides)
    })
    if (res.success) {
      await Promise.all([loadCaptures(), useAuthStore().bootstrapFromServer()])
    }
    return res
  }

  async function rejectCapture(id) {
    const res = await apiFetch(`/api/finance/auto-capture/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: getWorkspaceHeaders()
    })
    if (res.success) {
      await loadCaptures()
    }
    return res
  }

  async function deleteCapture(id) {
    const res = await apiFetch(`/api/finance/auto-capture/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getWorkspaceHeaders()
    })
    if (res.success) {
      await loadCaptures()
    }
    return res
  }

  return {
    captures,
    settings,
    stats,
    loading,
    lastResult,
    nativeStatus,
    refreshNativeStatus,
    syncNativeConfig,
    initNativeListener,
    openAndroidNotifSettings,
    openAndroidAppInfo,
    triggerNativeTestNotification,
    loadCaptures,
    saveSettings,
    ingestNotification,
    approveCapture,
    rejectCapture,
    deleteCapture
  }
})
