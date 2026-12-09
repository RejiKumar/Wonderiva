import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import type { AdminRepository, MetaPatch, NewItemInput } from '../content/admin'
import type { ContentItem, ContentRepository } from '../content/types'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { dataValue, fakeRepo, item } from '../test/fakeRepo'
import { asClient, fakeClient } from '../test/fakes'

// CMS-1: staff set the category and country and edit the age range and thumbnail after creation.

const repo = (items: ContentItem[]): ContentRepository => ({
  ...fakeRepo(items),
  countries: async () => [
    { code: 'IN', name: 'India', region: 'asia' },
    { code: 'JP', name: 'Japan', region: 'asia' },
  ],
  categories: async () => [
    { slug: 'fairy-tales', contentType: 'story', name: 'Fairy tales' },
    { slug: 'animal-tales', contentType: 'story', name: 'Animal tales' },
    { slug: 'puzzle-games', contentType: 'game', name: 'Puzzle games' },
  ],
})

/** A stand-in for the staff API: a real list that changes, and a record of every request. */
function fakeAdmin(initial: ContentItem[], opts: { failUpdate?: string } = {}) {
  const store = initial.map((i) => ({ ...i }))
  const updates: Array<{ id: string; patch: MetaPatch }> = []
  const created: NewItemInput[] = []
  const admin: AdminRepository = {
    list: async () => store.map((i) => ({ ...i })),
    create: async (input) => {
      created.push(input)
      const made = item({
        slug: input.slug,
        status: 'draft',
        contentType: input.contentType,
        categorySlug: input.categorySlug,
        countryCode: input.countryCode,
        ageMin: input.ageMin,
        ageMax: input.ageMax,
        thumbnailUrl: input.thumbnailUrl || null,
      })
      store.push(made)
      return made
    },
    updateMeta: async (id, patch) => {
      updates.push({ id, patch })
      if (opts.failUpdate) throw new Error(opts.failUpdate)
      const row = store.find((i) => i.id === id)!
      if (patch.ageMin !== undefined) row.ageMin = patch.ageMin
      if (patch.ageMax !== undefined) row.ageMax = patch.ageMax
      if (patch.thumbnailUrl !== undefined)
        row.thumbnailUrl = patch.thumbnailUrl || null
      if (patch.categorySlug !== undefined)
        row.categorySlug = patch.categorySlug
      if (patch.countryCode !== undefined) row.countryCode = patch.countryCode
    },
    upsertTranslation: async () => {},
    addMedia: async () => {},
    removeMedia: async () => {},
    setStatus: async () => {},
    setFeatured: async () => {},
  }
  return { admin, store, updates, created }
}

const draft = item({
  slug: 'draft-tale',
  status: 'draft',
  categorySlug: 'fairy-tales',
  countryCode: 'IN',
  ageMin: 3,
  ageMax: 8,
  thumbnailUrl: '/thumbs/a.svg',
})
const published = item({
  slug: 'published-tale',
  status: 'published',
  ageMin: 4,
  ageMax: 9,
  thumbnailUrl: '/thumbs/b.svg',
})

async function open(items: ContentItem[], opts?: { failUpdate?: string }) {
  const fake = fakeAdmin(items, opts)
  render(
    <MemoryRouter initialEntries={['/en/admin']}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <AppStateProvider>
          <DataProvider
            value={{
              ...dataValue(items),
              repo: repo(items),
              admin: fake.admin,
            }}
          >
            <App />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
  await screen.findByTestId('admin-list')
  return fake
}

async function pick(slug: string) {
  const rows = await screen.findAllByTestId('admin-row')
  await userEvent.click(rows.find((r) => r.dataset.slug === slug)!)
  return screen.findByTestId('details-form')
}

const field = (id: string) => screen.getByTestId(id) as HTMLInputElement
/** Sets a field to a value in one step, as pasting would (typing it key by key made these tests slow). */
const clearAndType = async (id: string, text: string) => {
  fireEvent.change(field(id), { target: { value: text } })
}

beforeEach(() => window.localStorage.clear())

describe('staff details: what the form starts from', () => {
  it('loads the stored category, country, age range and thumbnail', async () => {
    await open([draft])
    await pick('draft-tale')
    await waitFor(() => expect(field('details-category')).toBeEnabled())
    expect(field('details-category').value).toBe('fairy-tales')
    expect(field('details-country').value).toBe('IN')
    expect(field('details-age-min').value).toBe('3')
    expect(field('details-age-max').value).toBe('8')
    expect(field('details-thumb').value).toBe('/thumbs/a.svg')
    const current = within(screen.getByTestId('thumb-current'))
    expect(current.getByText('Current thumbnail')).toBeInTheDocument()
    expect(
      screen.getByTestId('thumb-current').querySelector('img'),
    ).toHaveAttribute('src', '/thumbs/a.svg')
    expect(screen.queryByTestId('thumb-new')).not.toBeInTheDocument()
  })

  it('offers only the categories of the item type', async () => {
    await open([draft])
    await pick('draft-tale')
    await waitFor(() => expect(field('details-category')).toBeEnabled())
    const values = [
      ...field('details-category').querySelectorAll('option'),
    ].map((o) => o.getAttribute('value'))
    expect(values).toEqual(['', 'fairy-tales', 'animal-tales'])
  })

  it('shows a stored category the list does not offer, instead of dropping it', async () => {
    const odd = item({
      slug: 'odd-tale',
      status: 'draft',
      categorySlug: 'old-cat',
    })
    await open([odd])
    await pick('odd-tale')
    await waitFor(() => expect(field('details-category')).toBeEnabled())
    expect(field('details-category').value).toBe('old-cat')
  })
})

describe('staff details: saving', () => {
  it('sends only what changed, in one request, and shows what was read back', async () => {
    const fake = await open([draft])
    await pick('draft-tale')
    await waitFor(() => expect(field('details-country')).toBeEnabled())
    await clearAndType('details-age-max', '9')
    await userEvent.selectOptions(field('details-country'), 'JP')
    await userEvent.click(screen.getByTestId('details-save'))
    expect(await screen.findByTestId('admin-msg')).toHaveTextContent('Saved.')
    expect(fake.updates).toEqual([
      { id: 'draft-tale', patch: { ageMax: 9, countryCode: 'JP' } },
    ])
    // the form was rebuilt from the reloaded item
    await waitFor(() => expect(field('details-age-max').value).toBe('9'))
    expect(field('details-country').value).toBe('JP')
    expect(field('details-category').value).toBe('fairy-tales')
    expect(fake.store[0]!.categorySlug).toBe('fairy-tales')
    expect(fake.store[0]!.thumbnailUrl).toBe('/thumbs/a.svg')
  })

  it('can clear the category and country, and replace the thumbnail', async () => {
    const fake = await open([draft])
    await pick('draft-tale')
    await waitFor(() => expect(field('details-country')).toBeEnabled())
    await userEvent.selectOptions(field('details-category'), '')
    await userEvent.selectOptions(field('details-country'), '')
    await clearAndType('details-thumb', '/thumbs/new.png')
    await userEvent.click(screen.getByTestId('details-save'))
    await screen.findByText('Saved.')
    expect(fake.updates[0]!.patch).toEqual({
      categorySlug: null,
      countryCode: null,
      thumbnailUrl: '/thumbs/new.png',
    })
  })

  it('sends nothing when nothing changed', async () => {
    const fake = await open([draft])
    await pick('draft-tale')
    await userEvent.click(screen.getByTestId('details-save'))
    expect(await screen.findByTestId('admin-msg')).toHaveTextContent(
      'Nothing was changed.',
    )
    expect(fake.updates).toEqual([])
  })

  it('shows the current thumbnail and the new one side by side, marked as not saved', async () => {
    await open([draft])
    await pick('draft-tale')
    await clearAndType('details-thumb', '/thumbs/new.png')
    const fresh = await screen.findByTestId('thumb-new')
    expect(
      within(fresh).getByText('New thumbnail (not saved yet)'),
    ).toBeInTheDocument()
    expect(fresh.querySelector('img')).toHaveAttribute('src', '/thumbs/new.png')
    expect(
      screen.getByTestId('thumb-current').querySelector('img'),
    ).toHaveAttribute('src', '/thumbs/a.svg')
  })
})

describe('staff details: validation', () => {
  it.each([
    ['a minimum above the maximum', '9', '3'],
    ['an age above 18', '3', '19'],
    ['a fraction', '1.5', '8'],
    ['an empty field', '', '8'],
  ])('refuses %s and says why, with nothing sent', async (_, min, max) => {
    const fake = await open([draft])
    await pick('draft-tale')
    await clearAndType('details-age-min', min)
    await clearAndType('details-age-max', max)
    await userEvent.click(screen.getByTestId('details-save'))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.map((a) => a.textContent).join(' ')).toContain(
      'Ages must be whole numbers from 0 to 18',
    )
    expect(field('details-age-min')).toHaveAttribute('aria-invalid', 'true')
    expect(fake.updates).toEqual([])
  })

  it.each([
    'https://other.example/a.png',
    'javascript:alert(1)',
    '//other.example/a.png',
    '/thumbs/readme.txt',
    'thumbs/a.png',
  ])('refuses the thumbnail %s', async (url) => {
    const fake = await open([draft])
    await pick('draft-tale')
    await clearAndType('details-thumb', url)
    await userEvent.click(screen.getByTestId('details-save'))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.map((a) => a.textContent).join(' ')).toContain(
      'Use an image from this site (an address starting with /; png, jpg, webp or svg) or from the media bucket (png, jpg or webp).',
    )
    expect(fake.updates).toEqual([])
  })

  it('accepts an image in the project media bucket', async () => {
    const fake = await open([draft])
    await pick('draft-tale')
    const url =
      'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/thumbs/a.webp'
    await clearAndType('details-thumb', url)
    await userEvent.click(screen.getByTestId('details-save'))
    await screen.findByText('Saved.')
    expect(fake.updates[0]!.patch).toEqual({ thumbnailUrl: url })
  })

  it('does not let a published item lose its thumbnail, but lets a draft', async () => {
    const fake = await open([published, draft])
    await pick('published-tale')
    await clearAndType('details-thumb', '')
    await userEvent.click(screen.getByTestId('details-save'))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.map((a) => a.textContent).join(' ')).toContain(
      'A published item needs a thumbnail.',
    )
    expect(fake.updates).toEqual([])
    await pick('draft-tale')
    await clearAndType('details-thumb', '')
    await userEvent.click(screen.getByTestId('details-save'))
    await screen.findByText('Saved.')
    expect(fake.updates[0]).toEqual({
      id: 'draft-tale',
      patch: { thumbnailUrl: '' },
    })
  })
})

describe('staff details: a refused save', () => {
  it('says so, keeps what was typed and leaves the stored item alone', async () => {
    const fake = await open([draft], { failUpdate: 'Nothing was updated' })
    await pick('draft-tale')
    await clearAndType('details-age-max', '9')
    await userEvent.click(screen.getByTestId('details-save'))
    const alert = await screen.findByTestId('admin-msg')
    expect(alert).toHaveAttribute('role', 'alert')
    expect(alert).toHaveTextContent('Nothing was updated')
    expect(field('details-age-max').value).toBe('9')
    expect(fake.store[0]!.ageMax).toBe(8)
    expect(screen.getByTestId('details-save')).toBeEnabled()
  })
})

describe('staff create form: category and country', () => {
  it('sends the chosen category and country with the new item', async () => {
    const fake = await open([draft])
    await waitFor(() => expect(field('new-category')).toBeEnabled())
    await userEvent.type(screen.getByTestId('new-slug'), 'brand-new')
    await userEvent.selectOptions(field('new-category'), 'animal-tales')
    await userEvent.selectOptions(field('new-country'), 'JP')
    await userEvent.click(screen.getByTestId('new-create'))
    await screen.findByTestId('details-form')
    expect(fake.created[0]).toMatchObject({
      slug: 'brand-new',
      categorySlug: 'animal-tales',
      countryCode: 'JP',
    })
    await waitFor(() => expect(field('details-country').value).toBe('JP'))
    expect(field('details-category').value).toBe('animal-tales')
  })

  it('drops the category when the type changes to one it does not belong to', async () => {
    await open([draft])
    await waitFor(() => expect(field('new-category')).toBeEnabled())
    await userEvent.selectOptions(field('new-category'), 'fairy-tales')
    const create = screen.getByRole('form', { name: 'New item' })
    await userEvent.selectOptions(within(create).getByLabelText('Type'), 'game')
    expect(field('new-category').value).toBe('')
    const values = [...field('new-category').querySelectorAll('option')].map(
      (o) => o.getAttribute('value'),
    )
    expect(values).toEqual(['', 'puzzle-games'])
  })

  it('reports a categories and countries list that failed to load, with Retry', async () => {
    const fake = fakeAdmin([draft])
    let fail = true
    const failing: ContentRepository = {
      ...repo([draft]),
      countries: async () => {
        if (fail) throw new Error('down')
        return [{ code: 'IN', name: 'India', region: 'asia' }]
      },
    }
    render(
      <MemoryRouter initialEntries={['/en/admin']}>
        <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
          <AppStateProvider>
            <DataProvider
              value={{ source: 'local', repo: failing, admin: fake.admin }}
            >
              <App />
            </DataProvider>
          </AppStateProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    const notice = await screen.findByTestId('lists-failed')
    expect(notice).toHaveTextContent(
      'The categories and countries could not be loaded.',
    )
    fail = false
    await userEvent.click(
      within(notice).getByRole('button', { name: 'Try again' }),
    )
    await waitFor(() => expect(field('new-country')).toBeEnabled())
    expect(screen.queryByTestId('lists-failed')).not.toBeInTheDocument()
  })
})
