import { useAppStore } from '../store/useAppStore.js'

export function useLanguage() {
  return useAppStore((state) => state.settings.language || 'en')
}
