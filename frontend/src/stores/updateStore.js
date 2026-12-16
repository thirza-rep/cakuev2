import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import localMeta from '../appVersion.json'
import { getServerUrl } from '../api/client.js'

const ApkInstaller = registerPlugin('ApkInstaller')

function compareVersions(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0)
  const pb = String(b).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

export const useUpdateStore = defineStore('update', () => {
  const currentVersion = ref(localMeta.version || '1.2.0')
  const currentBuildId = ref(localMeta.buildId || '')
  const currentNativeCode = ref(Number(localMeta.nativeVersionCode) || 1)

  const remoteInfo = ref(null)
  const status = ref('idle') // 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'installing' | 'up-to-date' | 'error'
  const progress = ref(0)
  const errorMessage = ref('')
  const isDismissed = ref(false)
  const autoInstallPatch = ref(localStorage.getItem('cakue_auto_install_patch') !== 'false')

  const isElectron = Boolean(typeof window !== 'undefined' && window.cakueDesktop?.isElectron)
  const isAndroidNative = Capacitor.isNativePlatform()

  const platformName = computed(() => {
    if (isElectron) return 'Windows Desktop'
    if (isAndroidNative) return 'Android App'
    return 'Web App'
  })

  const hasUpdate = computed(() => {
    return status.value === 'available' || status.value === 'downloading' || status.value === 'ready' || status.value === 'installing'
  })

  const showBanner = computed(() => hasUpdate.value && !isDismissed.value)

  function setAutoInstallPatch(val) {
    autoInstallPatch.value = Boolean(val)
    localStorage.setItem('cakue_auto_install_patch', String(autoInstallPatch.value))
  }

  async function initUpdater() {
    // Wajib dipanggil pada Capacitor Android agar Capgo menandai bundle aktif sehat
    if (isAndroidNative) {
      try {
        await CapacitorUpdater.notifyAppReady()
        CapacitorUpdater.addListener('download', (state) => {
          progress.value = Math.round(state?.percent || 0)
        })
      } catch (e) {
        console.warn('[UPDATER] notifyAppReady warning:', e)
      }
      try {
        ApkInstaller.addListener('apkDownloadProgress', (data) => {
          progress.value = Math.round(data?.percent || 0)
        })
      } catch (e) {}
    }

    // Electron Desktop native updater events
    if (isElectron) {
      try {
        const ver = await window.cakueDesktop.getVersion()
        if (ver) currentVersion.value = ver
      } catch (e) {}

      window.cakueDesktop.onUpdateEvent((evt) => {
        if (!evt) return
        if (evt.type === 'checking') status.value = 'checking'
        else if (evt.type === 'available') {
          status.value = 'downloading'
          isDismissed.value = false
          remoteInfo.value = {
            ...(remoteInfo.value || {}),
            version: evt.version || remoteInfo.value?.version,
            releaseNotes: evt.releaseNotes || remoteInfo.value?.releaseNotes
          }
        } else if (evt.type === 'progress') {
          status.value = 'downloading'
          progress.value = evt.percent || 0
        } else if (evt.type === 'downloaded') {
          status.value = 'ready'
          progress.value = 100
          isDismissed.value = false
        } else if (evt.type === 'shortcut-triggered') {
          handleShortcutTrigger()
        } else if (evt.type === 'error') {
          errorMessage.value = evt.message || 'Gagal cek pembaruan desktop'
        }
      })
    }

    // Cek versi server saat awal buka
    await checkForUpdates({ silent: true })
  }

  async function checkForUpdates({ silent = false } = {}) {
    if (!silent) {
      status.value = 'checking'
      errorMessage.value = ''
    }

    if (isElectron) {
      window.cakueDesktop.checkForUpdates().catch(() => {})
    }

    try {
      const base = getServerUrl()
      const url = base.endsWith('/api') ? `${base}/app/version` : `${base}/api/app/version`
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      remoteInfo.value = data

      const newerVersion = compareVersions(data.version, currentVersion.value) > 0
      const newerBuild = Boolean(data.buildId && currentBuildId.value && data.buildId !== currentBuildId.value)

      if (newerVersion || newerBuild) {
        isDismissed.value = false
        if (status.value !== 'downloading' && status.value !== 'ready') {
          status.value = 'available'
        }
        // Jika auto-install patch aktif pada Android OTA atau Web, langsung unduh di background
        if (autoInstallPatch.value && isAndroidNative && Number(data.nativeVersionCode || 1) <= currentNativeCode.value) {
          installUpdateNow()
        }
        return { updateAvailable: true, data }
      }

      if (!silent || status.value === 'checking') {
        status.value = 'up-to-date'
      }
      return { updateAvailable: false, data }
    } catch (err) {
      if (!silent) {
        status.value = 'error'
        errorMessage.value = err.message
      }
      return { updateAvailable: false, error: err.message }
    }
  }

  async function installUpdateNow() {
    if (status.value === 'installing') return
    errorMessage.value = ''

    // 1. Windows Desktop (Electron autoUpdater)
    if (isElectron) {
      status.value = 'installing'
      const res = await window.cakueDesktop.downloadAndInstallUpdate()
      if (!res?.ok) {
        status.value = 'error'
        errorMessage.value = res?.message || 'Gagal menginstal pembaruan desktop'
      }
      return
    }

    // 2. Android Native (Capacitor Opsi A: OTA Bundle otomatis + APK fallback)
    if (isAndroidNative && remoteInfo.value) {
      const targetNativeCode = Number(remoteInfo.value.nativeVersionCode || 1)
      if (targetNativeCode > currentNativeCode.value && remoteInfo.value.androidApkUrl) {
        status.value = 'downloading'
        progress.value = 5
        try {
          const res = await ApkInstaller.downloadAndInstall({ url: remoteInfo.value.androidApkUrl })
          if (res?.needsPermission) {
            status.value = 'available'
            errorMessage.value = 'Izinkan instalasi aplikasi dari sumber ini di Pengaturan Android, lalu tekan Update lagi.'
          } else {
            status.value = 'installing'
          }
        } catch (err) {
          status.value = 'error'
          errorMessage.value = err?.message || 'Gagal memasang pembaruan APK'
        }
        return
      }

      if (remoteInfo.value.otaBundleUrl) {
        status.value = 'downloading'
        progress.value = 10
        try {
          const bundle = await CapacitorUpdater.download({
            url: remoteInfo.value.otaBundleUrl,
            version: `${remoteInfo.value.version}-${remoteInfo.value.buildId || Date.now()}`
          })
          status.value = 'installing'
          progress.value = 100
          await CapacitorUpdater.set({ id: bundle.id })
        } catch (err) {
          status.value = 'error'
          errorMessage.value = err?.message || 'Gagal memasang OTA patch Android'
        }
        return
      }
    }

    // 3. Web App / Browser: bersihkan CacheStorage + reload otomatis ke patch terbaru
    status.value = 'installing'
    progress.value = 100
    try {
      if ('caches' in window) {
        const names = await caches.keys()
        await Promise.all(names.map(name => caches.delete(name)))
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map(r => r.unregister()))
      }
    } catch (e) {}
    window.location.reload()
  }

  async function handleShortcutTrigger() {
    if (hasUpdate.value) {
      isDismissed.value = false
      await installUpdateNow()
    } else {
      const res = await checkForUpdates({ silent: false })
      if (res.updateAvailable) {
        await installUpdateNow()
      }
    }
  }

  function dismissBanner() {
    isDismissed.value = true
  }

  return {
    currentVersion,
    currentBuildId,
    remoteInfo,
    status,
    progress,
    errorMessage,
    isDismissed,
    autoInstallPatch,
    platformName,
    hasUpdate,
    showBanner,
    setAutoInstallPatch,
    initUpdater,
    checkForUpdates,
    installUpdateNow,
    handleShortcutTrigger,
    dismissBanner
  }
})
