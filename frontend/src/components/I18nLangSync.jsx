import { useEffect } from 'react'
import { LANG_STORAGE_KEY, setAppLanguage, syncI18nWithStorage } from '../i18n.js'

export function I18nLangSync() {
  useEffect(() => {
    void syncI18nWithStorage()
  }, [])

  useEffect(() => {
    function onStorage(e) {
      if (e.key !== LANG_STORAGE_KEY || e.newValue == null) return
      void setAppLanguage(e.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return null
}
