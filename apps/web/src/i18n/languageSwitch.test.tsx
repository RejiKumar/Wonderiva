import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import './index'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'
import { languageInfo } from './languages'
import ar from './locales/ar/common.json'
import en from './locales/en/common.json'
import hi from './locales/hi/common.json'
import ml from './locales/ml/common.json'
import ta from './locales/ta/common.json'

// I18N-9: the most recent language request wins; address, selector, document and text agree.
const strings = { ar, en, hi, ml, ta } as const
type Code = keyof typeof strings
let bundles: ReturnType<typeof holdBundles>

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="location">{location.pathname}</span>
      <button onClick={() => navigate(-1)}>probe-back</button>
      <button onClick={() => navigate(1)}>probe-forward</button>
      <button onClick={() => navigate('/parent')}>probe-account</button>
    </>
  )
}

function open(
  path = '/en/parents',
  items = [item({ slug: 'one', featured: true })],
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <AppStateProvider>
          <DataProvider value={dataValue(items)}>
            <App />
            <Probe />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

const user = userEvent.setup()
const selector = () => screen.getByTestId('ui-language') as HTMLSelectElement
const choose = (code: Code) => user.selectOptions(selector(), code)
const press = (name: string) => user.click(screen.getByRole('button', { name }))
const homeLink = () =>
  screen.getByRole('navigation').querySelector('a')!.textContent
const notice = () => screen.queryByTestId('language-load-error')
const path = () => screen.getByTestId('location').textContent

/** Everything the reader can see agrees on one language. */
function expectShown(code: Code) {
  expect(document.documentElement.lang).toBe(code)
  expect(document.documentElement.dir || 'ltr').toBe(
    code === 'ar' ? 'rtl' : 'ltr',
  )
  expect(document.documentElement.style.getPropertyValue('--font-ui')).toBe(
    languageInfo(code).font,
  )
  expect(homeLink()).toBe(strings[code].nav.home)
  expect(selector().value).toBe(code)
}

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  bundles = holdBundles()
})
afterEach(async () => {
  await bundles.drain()
  vi.restoreAllMocks()
})

describe('latest request wins (A-1, A-2)', () => {
  it('Malayalam then English, with Malayalam arriving last', async () => {
    open()
    await choose('ml')
    await choose('en')
    await bundles.arrive('ml')
    expect(path()).toBe('/en/parents')
    expectShown('en')
  })

  it('English then Malayalam shows Malayalam once it arrives', async () => {
    open('/ta/parents')
    await bundles.arrive('ta')
    await choose('en')
    expectShown('en')
    await choose('ml')
    await bundles.arrive('ml')
    expectShown('ml')
  })

  it('Malayalam then Tamil, with Malayalam arriving last', async () => {
    open()
    await choose('ml')
    await choose('ta')
    await bundles.arrive('ta')
    await bundles.arrive('ml')
    expect(path()).toBe('/ta/parents')
    expectShown('ta')
  })

  it('four rapid choices arriving in a scrambled order end in the last, right to left', async () => {
    open()
    for (const code of ['ml', 'ta', 'hi', 'ar'] as const) await choose(code)
    await bundles.arrive('hi')
    await bundles.arrive('ar')
    expectShown('ar')
    await bundles.arrive('ml')
    await bundles.arrive('ta')
    expectShown('ar')
  })

  it('a superseded download that fails changes nothing and reports nothing', async () => {
    open()
    await choose('ml')
    await choose('ta')
    await bundles.arrive('ta')
    await bundles.fail('ml')
    expectShown('ta')
    expect(notice()).not.toBeInTheDocument()
  })

  // I18N-9 A-5: the first download may never end, so choosing again must be able to get round it.
  it.each([
    ['the earlier attempt', 0],
    ['the further attempt', 1],
  ])(
    'choosing a language again while it is downloading starts one further attempt, and %s can serve',
    async (_name, index) => {
      open()
      await choose('ml')
      await choose('en')
      await choose('ml')
      expect(bundles.spy).toHaveBeenCalledTimes(2)
      await bundles.arrive('ml', index)
      expectShown('ml')
      expect(notice()).not.toBeInTheDocument()
      expect(bundles.spy).toHaveBeenCalledTimes(2)
    },
  )
})

describe('while downloading (A-3)', () => {
  it('keeps the previous language whole and marks the selector busy', async () => {
    open()
    await choose('ar')
    expect(selector().value).toBe('ar')
    expect(selector()).toHaveAttribute('aria-busy', 'true')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.style.getPropertyValue('--font-ui')).toBe(
      languageInfo('en').font,
    )
    expect(homeLink()).toBe(en.nav.home)
    await bundles.arrive('ar')
    expect(selector()).toHaveAttribute('aria-busy', 'false')
    expectShown('ar')
  })
})

describe('a failed download (A-4, A-5, A-10)', () => {
  it('keeps the address, shows the language in use and says what failed', async () => {
    open()
    await choose('ml')
    await bundles.fail('ml')
    expect(path()).toBe('/ml/parents')
    expectShown('en')
    expect(notice()).toHaveAttribute('role', 'alert')
    expect(notice()).toHaveTextContent(
      en.common.languageFailed.replace('{{language}}', 'മലയാളം'),
    )
    expect(screen.getByTestId('language-reload')).toHaveTextContent(
      en.common.reload,
    )
  })

  it('words the notice in the language in use', async () => {
    open('/ta/parents')
    await bundles.arrive('ta')
    await choose('ml')
    await bundles.fail('ml')
    expectShown('ta')
    expect(notice()).toHaveTextContent(
      ta.common.languageFailed.replace('{{language}}', 'മലയാളം'),
    )
  })

  it('Try again shows the language without a reload', async () => {
    open()
    await choose('ml')
    await bundles.fail('ml')
    await user.click(screen.getByTestId('language-retry'))
    await bundles.arrive('ml')
    expectShown('ml')
    expect(notice()).not.toBeInTheDocument()
  })

  it('choosing the same language again also retries', async () => {
    open()
    await choose('ml')
    await bundles.fail('ml')
    await choose('ml')
    await bundles.arrive('ml')
    expectShown('ml')
  })

  it('choosing another language removes the notice', async () => {
    open()
    await choose('ml')
    await bundles.fail('ml')
    await choose('ta')
    expect(notice()).not.toBeInTheDocument()
    await bundles.arrive('ta')
    expectShown('ta')
  })

  it('on a first visit shows English with the notice', async () => {
    open('/ml/parents')
    await bundles.fail('ml')
    expect(path()).toBe('/ml/parents')
    expectShown('en')
    expect(notice()).toBeInTheDocument()
  })
})

describe('navigation during a download (A-6, A-7)', () => {
  it('Back wins over the download it leaves, and Forward returns', async () => {
    open()
    await choose('ml')
    await press('probe-back')
    expect(path()).toBe('/en/parents')
    await bundles.arrive('ml')
    expectShown('en')
    await press('probe-forward')
    expect(path()).toBe('/ml/parents')
    expectShown('ml')
  })

  it('Forward during a download ends in the destination language', async () => {
    open()
    await choose('ml')
    await bundles.arrive('ml')
    await choose('ta')
    await bundles.arrive('ta')
    await press('probe-back')
    await press('probe-back')
    expectShown('en')
    await press('probe-forward')
    await press('probe-forward')
    expectShown('ta')
  })

  it('leaving for the account area keeps its language', async () => {
    open()
    await choose('ml')
    await press('probe-account')
    await bundles.arrive('ml')
    expect(path()).toBe('/parent')
    expect(document.documentElement.lang).toBe('en')
  })

  it('removing the app during a download raises no error', async () => {
    const app = open()
    await choose('ml')
    app.unmount()
    await expect(bundles.arrive('ml')).resolves.toBeUndefined()
  })
})

describe('independence from content language (A-9)', () => {
  // There is no control for audio or subtitle language: the audio shown follows the content language. This
  // checks only that an interface change leaves that alone when a content language is set.
  it('switching the interface leaves the chosen content language and its audio alone', async () => {
    const stored = { contentLang: 'ta', maxAge: null }
    window.localStorage.setItem('wonderiva.prefs', JSON.stringify(stored))
    const translation = (language: string) => ({
      language,
      title: `Title ${language}`,
      description: 'Desc',
      body: { pages: [{ text: 'Page one' }] },
      status: 'complete' as const,
    })
    const audio = (language: string) => ({
      mime: 'audio/mpeg',
      id: language,
      kind: 'audio' as const,
      language,
      url: `/audio/${language}.mp3`,
      label: null,
    })
    const story = item({
      slug: 'one',
      translations: ['en', 'ta', 'ml', 'hi'].map(translation),
      media: ['en', 'ta', 'ml', 'hi'].map(audio),
    })
    open('/en/stories/one', [story])
    const source = async () => {
      await screen.findByTestId('story-reader')
      return document.querySelector('audio')!.getAttribute('src')
    }
    expect(await source()).toBe('/audio/ta.mp3')
    await choose('ml')
    await bundles.arrive('ml')
    expectShown('ml')
    expect(await source()).toBe('/audio/ta.mp3')
    await choose('hi')
    await bundles.fail('hi')
    expect(await source()).toBe('/audio/ta.mp3')
    expect(JSON.parse(window.localStorage.getItem('wonderiva.prefs')!)).toEqual(
      stored,
    )
  })

  it('a failed interface switch leaves the content filter alone', async () => {
    window.localStorage.setItem(
      'wonderiva.prefs',
      JSON.stringify({ contentLang: 'en', maxAge: null }),
    )
    open('/en/stories')
    await screen.findByTestId('filter-content-language')
    await choose('ml')
    await bundles.fail('ml')
    expect(screen.getByTestId('filter-content-language')).toHaveValue('en')
    expect(JSON.parse(window.localStorage.getItem('wonderiva.prefs')!)).toEqual(
      { contentLang: 'en', maxAge: null },
    )
  })
})
