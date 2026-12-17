import { useTranslation } from 'react-i18next'
import { NARRATORS, type Narrator } from '../lib/voiceClips'

/** Woman or man: whose recording is heard. Offered only where there is a recording in both voices. */
export function VoiceChoice({
  voices,
  voice,
  onChoose,
}: {
  voices: Narrator[]
  voice: Narrator | null
  onChoose: (n: Narrator) => void
}) {
  const { t } = useTranslation()
  if (voices.length < 2) return null
  return (
    <div
      className="wv-controls"
      role="group"
      aria-label={t('voice.label')}
      data-testid="voice-choice"
    >
      <span className="wv-lead">{t('voice.label')}</span>
      {NARRATORS.map((n) => (
        <button
          key={n}
          type="button"
          className="wv-btn wv-btn--ghost wv-btn--small"
          aria-pressed={voice === n}
          data-testid={`voice-${n}`}
          onClick={() => onChoose(n)}
        >
          {t(`voice.${n}`)}
        </button>
      ))}
    </div>
  )
}
