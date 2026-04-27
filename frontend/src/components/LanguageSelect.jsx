import { useTranslation } from 'react-i18next'
import { normalizeAppLang, setAppLanguage } from '../i18n.js'

const baseSelectClass = 'input !w-auto !py-2 !text-sm'

export function LanguageSelect({ className = '' }) {
  const { t, i18n } = useTranslation()
  const merged = [baseSelectClass, className].filter(Boolean).join(' ')
  return (
    <label className="block">
      <span className="sr-only">{t('language.label')}</span>
      <select
        className={merged}
        value={normalizeAppLang(i18n.language)}
        onChange={(e) => void setAppLanguage(e.target.value)}
      >
        <option value="en">{t('language.en')}</option>
        <option value="ar">{t('language.ar')}</option>
      </select>
    </label>
  )
}
