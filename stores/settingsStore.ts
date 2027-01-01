import { defineStore } from 'pinia'
import { ref } from 'vue'

const ELDER_MODE_KEY = 'elderMode'

function syncDomElderClass(enabled: boolean) {
  // #ifdef H5
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle('elder-mode', enabled)
  }
  // #endif
}

export const useSettingsStore = defineStore('settings', () => {
  const elderMode = ref<boolean>(uni.getStorageSync(ELDER_MODE_KEY) === '1')

  const initSettings = () => {
    const stored = uni.getStorageSync(ELDER_MODE_KEY) === '1'
    elderMode.value = stored
    syncDomElderClass(stored)
  }

  const setElderMode = (enabled: boolean) => {
    elderMode.value = !!enabled
    uni.setStorageSync(ELDER_MODE_KEY, enabled ? '1' : '0')
    syncDomElderClass(!!enabled)
  }

  const toggleElderMode = () => {
    setElderMode(!elderMode.value)
    return elderMode.value
  }

  // 初始化时即刻同步 H5 根样式
  syncDomElderClass(elderMode.value)

  return {
    elderMode,
    initSettings,
    setElderMode,
    toggleElderMode
  }
})
