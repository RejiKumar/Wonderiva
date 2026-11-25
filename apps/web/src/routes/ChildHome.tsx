import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { uiConfig } from '../config/ui.config'
import { toI18nKey } from '../i18n/translateKey'
import { listChildren } from '../lib/children'
import type { ChildProfile } from '../lib/types'
import { getSceneArt } from '../scene/artRegistry'
import { getSceneManifest } from '../scene/getSceneManifest'
import type { SceneObject } from '../scene/sceneSchema'
import VillageScene from '../scene/VillageScene'
import ObjectTile from '../components/ObjectTile'
import Toast from '../components/Toast'

interface ActiveNote {
  object: SceneObject
  count: number
}

export default function ChildHome({
  objects = getSceneManifest(),
}: {
  objects?: SceneObject[]
}) {
  const { t } = useTranslation()
  const { status, client, user } = useAuth()
  const [profiles, setProfiles] = useState<ChildProfile[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [activeNote, setActiveNote] = useState<ActiveNote | null>(null)
  const lastActivation = useRef(0)

  useEffect(() => {
    if (status !== 'signedIn' || !client || !user) return
    let cancelled = false
    listChildren(client, user.id)
      .then((rows) => {
        if (!cancelled) setProfiles(rows)
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [status, client, user])

  /** Local reaction only: play the animation, show one note. Activations
   *  inside the throttle window are ignored; a later one replaces the note.
   *  `target` stays null for now — the content change fills it with routes. */
  const activate = useCallback((object: SceneObject) => {
    const now = Date.now()
    if (now - lastActivation.current < uiConfig.throttleWindowMs) return
    lastActivation.current = now
    setActiveNote((previous) => ({ object, count: (previous?.count ?? 0) + 1 }))
  }, [])

  function dismissNote() {
    setActiveNote(null)
  }

  return (
    <main
      data-testid="child-home"
      className="font-child mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-[var(--color-surface)] p-4 text-center"
    >
      <h1 className="text-[length:var(--text-3xl)] font-bold text-[var(--color-text-warm)]">
        {t('app.title')}
      </h1>

      <section
        aria-label={t('childHome.sceneLabel')}
        className="relative h-[52vh] overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface)] shadow-[var(--shadow-1)] md:h-[46vh]"
      >
        <VillageScene>
          <div className="absolute inset-0">
            {objects.map((object) => {
              const art = getSceneArt(object.art)
              return (
                <ObjectTile
                  key={object.id}
                  id={object.id}
                  labelKey={object.labelKey}
                  animation={object.animation}
                  position={object.position}
                  size={object.size}
                  art={
                    art ? (
                      <span
                        className="block h-full w-full [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: art }}
                      />
                    ) : null
                  }
                  onActivate={() => activate(object)}
                />
              )
            })}
            {activeNote ? (
              <div
                data-note-for={activeNote.object.id}
                className="pointer-events-none absolute z-10 flex w-full -translate-y-full justify-center px-2 pb-1"
                style={{
                  left: `${activeNote.object.position.x}%`,
                  top: `${activeNote.object.position.y}%`,
                  width: `${activeNote.object.size.w}%`,
                }}
              >
                <Toast
                  key={activeNote.count}
                  message={t(toI18nKey(activeNote.object.noteKey))}
                  anchor={activeNote.object.id}
                  onDismiss={dismissNote}
                />
              </div>
            ) : null}
          </div>
        </VillageScene>
      </section>

      <p className="text-[length:var(--text-lg)] text-[var(--color-text-warm)]">
        {t('childHome.tagline')}
      </p>

      {status === 'signedOut' ? (
        <p data-testid="need-parent" className="text-[length:var(--text-base)]">
          {t('childHome.needParent')}
        </p>
      ) : null}

      {status === 'signedIn' ? (
        <div className="flex flex-col gap-3">
          <p
            data-testid="choose-profile"
            className="text-[length:var(--text-lg)] text-[var(--color-text)]"
          >
            {t('childHome.chooseProfile')}
          </p>
          {loadFailed ? (
            <p data-testid="profiles-unavailable">
              {t('childHome.profilesUnavailable')}
            </p>
          ) : null}
          {!loadFailed && profiles === null ? (
            <p data-testid="profiles-loading">{t('childHome.loading')}</p>
          ) : null}
          {!loadFailed && profiles !== null && profiles.length === 0 ? (
            <p data-testid="no-profiles">{t('childHome.noProfiles')}</p>
          ) : null}
          {!loadFailed && profiles !== null && profiles.length > 0 ? (
            <ul className="flex flex-wrap justify-center gap-3">
              {profiles.map((profile) => (
                <li key={profile.id}>
                  <button
                    data-testid="profile-pick"
                    type="button"
                    className="min-h-[var(--hit-min-child)] min-w-[var(--hit-min-child)] rounded-[var(--radius-organic)] bg-[var(--color-paper)] px-6 py-3 text-[length:var(--text-lg)] text-[var(--color-text)] shadow-[var(--shadow-1)]"
                  >
                    {profile.nickname}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Link
        to="/parent"
        className="mx-auto inline-flex min-h-[var(--hit-min-child)] items-center px-4 text-[length:var(--text-base)] text-[var(--color-text)] underline"
      >
        {t('nav.parentArea')}
      </Link>
    </main>
  )
}
