<template>
  <transition
    enter-active-class="transition duration-300 ease-out"
    enter-from-class="translate-y-4 opacity-0 scale-95"
    enter-to-class="translate-y-0 opacity-100 scale-100"
    leave-active-class="transition duration-200 ease-in"
    leave-from-class="translate-y-0 opacity-100 scale-100"
    leave-to-class="translate-y-4 opacity-0 scale-95"
  >
    <div
      v-if="updateStore.showBanner"
      class="fixed bottom-4 right-4 z-[60] max-w-sm w-[calc(100%-2rem)] bg-slate-900/95 backdrop-blur-md text-white border border-emerald-500/40 rounded-2xl shadow-2xl p-4 space-y-3"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0 text-emerald-300">
            <Icon name="sparkles" custom-class="w-5 h-5" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xs font-extrabold tracking-tight text-white">
                Update CAKUE v{{ updateStore.remoteInfo?.version || 'Baru' }}
              </span>
              <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                {{ updateStore.platformName }}
              </span>
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed mt-0.5">
              {{ updateStore.remoteInfo?.releaseNotes || 'Patch pembaruan sistem tersedia. Pasang otomatis langsung tanpa download manual.' }}
            </p>
          </div>
        </div>

        <button
          @click="updateStore.dismissBanner()"
          type="button"
          class="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          title="Sembunyikan sementara"
        >
          <Icon name="close" custom-class="w-4 h-4" />
        </button>
      </div>

      <!-- Progress bar saat mengunduh patch/installer -->
      <div v-if="updateStore.status === 'downloading'" class="space-y-1">
        <div class="flex justify-between text-[10px] font-mono text-emerald-300">
          <span>Mengunduh patch otomatis...</span>
          <span>{{ updateStore.progress }}%</span>
        </div>
        <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div class="h-full bg-emerald-500 transition-all duration-300" :style="{ width: updateStore.progress + '%' }"></div>
        </div>
      </div>

      <!-- Error notice if any -->
      <div v-if="updateStore.errorMessage" class="text-[10px] text-amber-300 bg-amber-950/60 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
        {{ updateStore.errorMessage }}
      </div>

      <div class="flex items-center justify-between gap-2 pt-0.5">
        <span class="text-[10px] font-mono text-slate-400">
          Shortcut: <kbd class="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-slate-200">Ctrl/⌘+Shift+U</kbd>
        </span>

        <button
          @click="updateStore.installUpdateNow()"
          :disabled="updateStore.status === 'downloading' || updateStore.status === 'installing'"
          type="button"
          class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer active:scale-95"
        >
          <span v-if="updateStore.status === 'installing'">Memasang & Restart...</span>
          <span v-else-if="updateStore.status === 'downloading'">Mengunduh {{ updateStore.progress }}%</span>
          <span v-else-if="updateStore.status === 'ready'">Pasang & Restart Otomatis</span>
          <span v-else>Update Otomatis</span>
        </button>
      </div>
    </div>
  </transition>
</template>

<script setup>
import { useUpdateStore } from '../../stores/updateStore'
import Icon from './Icon.vue'

const updateStore = useUpdateStore()
</script>
