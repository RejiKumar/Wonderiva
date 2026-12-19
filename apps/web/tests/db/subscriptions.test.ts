import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb, type DefaultPrivileges } from './harness'

// SUB-1, SUB-6: which items are premium, and who may read or write a subscription. Real migrations, in PGlite.
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const EDITOR = '00000000-0000-0000-0000-0000000000e1'

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'subscriptions (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    beforeAll(async () => {
      db = await createDb({ defaultPrivileges, storage: true })
      await db.exec(`insert into auth.users(id) values ('${A}'),('${B}'),('${EDITOR}');
        insert into public.user_roles values ('${EDITOR}','editor');
        insert into public.subscriptions(parent_id, plan, status, current_period_end, provider)
        values ('${A}','plus_monthly','active', now() + interval '1 month','stripe'),
               ('${B}','plus_yearly','canceled', now() + interval '2 months','stripe');`)
    })
    afterAll(async () => {
      await db.close()
    })
    const rows = (
      role: 'anon' | 'authenticated' | 'service_role',
      uid: string | null,
      sql: string,
    ) =>
      as(
        db,
        role,
        uid,
        async () => (await db.query<Record<string, unknown>>(sql)).rows,
      )
    const denied = (
      role: 'anon' | 'authenticated' | 'service_role',
      uid: string | null,
      sql: string,
    ) =>
      expect(rows(role, uid, sql), sql).rejects.toThrow(
        /permission denied|row-level security/,
      )

    describe('content access', () => {
      it('defaults every item to free, and the seed marks exactly six premium', async () => {
        const r = await rows(
          'anon',
          null,
          `select access, count(*)::int n from public.content_items group by 1 order by 1`,
        )
        expect(r.find((x) => x.access === 'premium')?.n).toBe(6)
        expect(
          r.every((x) => ['free', 'premium'].includes(x.access as string)),
        ).toBe(true)
      })
      it('rejects a value other than free or premium', async () => {
        await expect(
          db.exec(
            `update public.content_items set access = 'gold' where slug = (select slug from public.content_items limit 1)`,
          ),
        ).rejects.toThrow(/content_items_access_check/)
      })
      it('lets staff set it, and nobody else', async () => {
        const slug = (
          await rows(
            'anon',
            null,
            `select slug from public.content_items where access = 'free' limit 1`,
          )
        )[0]!.slug
        await rows(
          'authenticated',
          EDITOR,
          `update public.content_items set access = 'premium' where slug = '${slug}' returning slug`,
        )
        expect(
          (
            await rows(
              'anon',
              null,
              `select access from public.content_items where slug = '${slug}'`,
            )
          )[0],
        ).toEqual({ access: 'premium' })
        // a parent's update changes no row (row-level security) and anon holds no privilege
        expect(
          await rows(
            'authenticated',
            A,
            `update public.content_items set access = 'free' where slug = '${slug}' returning slug`,
          ),
        ).toEqual([])
        await denied(
          'anon',
          null,
          `update public.content_items set access = 'free'`,
        )
        await db.exec(
          `update public.content_items set access = 'free' where slug = '${slug}'`,
        )
      })
    })

    describe('subscriptions', () => {
      it('shows a grown-up only their own row', async () => {
        expect(
          await rows(
            'authenticated',
            A,
            'select parent_id, plan from public.subscriptions',
          ),
        ).toEqual([{ parent_id: A, plan: 'plus_monthly' }])
        expect(
          await rows(
            'authenticated',
            B,
            'select parent_id from public.subscriptions',
          ),
        ).toEqual([{ parent_id: B }])
      })
      it('shows staff nobody else’s row either', async () => {
        expect(
          await rows(
            'authenticated',
            EDITOR,
            'select * from public.subscriptions',
          ),
        ).toEqual([])
      })
      it('shows an anonymous visitor nothing, and refuses the read', async () => {
        await denied('anon', null, 'select * from public.subscriptions')
      })
      it.each([
        `insert into public.subscriptions(parent_id, plan, status, current_period_end, provider) values ('${A}','plus_yearly','active', now(),'stripe')`,
        `update public.subscriptions set status = 'active', current_period_end = now() + interval '10 years'`,
        'delete from public.subscriptions',
        'truncate public.subscriptions',
      ])('refuses a signed-in grown-up this write: %s', async (sql) => {
        await denied('authenticated', A, sql)
        await denied('authenticated', EDITOR, sql)
        await denied('anon', null, sql)
      })
      it('lets only the service role insert and update, and not delete', async () => {
        const U = '00000000-0000-0000-0000-0000000000c1'
        await db.exec(`insert into auth.users(id) values ('${U}')`)
        await rows(
          'service_role',
          null,
          `insert into public.subscriptions(parent_id, plan, status, current_period_end, provider) values ('${U}','plus_monthly','trialing', now() + interval '7 days','stripe')`,
        )
        await rows(
          'service_role',
          null,
          `update public.subscriptions set status = 'active' where parent_id = '${U}'`,
        )
        await denied(
          'service_role',
          null,
          `delete from public.subscriptions where parent_id = '${U}'`,
        )
      })
      it('checks the plan, the status and the provider', async () => {
        const U = '00000000-0000-0000-0000-0000000000c2'
        await db.exec(`insert into auth.users(id) values ('${U}')`)
        for (const [plan, status, provider] of [
          ['gold', 'active', 'stripe'],
          ['plus_monthly', 'paused', 'stripe'],
          ['plus_monthly', 'active', 'paypal'],
        ])
          await expect(
            db.exec(
              `insert into public.subscriptions(parent_id, plan, status, current_period_end, provider) values ('${U}','${plan}','${status}', now(),'${provider}')`,
            ),
            `${plan}/${status}/${provider}`,
          ).rejects.toThrow(/check constraint/)
      })
      it('allows one row for each grown-up', async () => {
        await expect(
          db.exec(
            `insert into public.subscriptions(parent_id, plan, status, current_period_end, provider) values ('${A}','plus_yearly','active', now(),'stripe')`,
          ),
        ).rejects.toThrow(/duplicate key/)
      })
      it('goes when the grown-up’s account goes', async () => {
        const U = '00000000-0000-0000-0000-0000000000c3'
        await db.exec(`insert into auth.users(id) values ('${U}');
          insert into public.subscriptions(parent_id, plan, status, current_period_end, provider) values ('${U}','plus_monthly','active', now(),'stripe');
          delete from auth.users where id = '${U}'`)
        expect(
          (
            await db.query(
              `select 1 from public.subscriptions where parent_id = '${U}'`,
            )
          ).rows,
        ).toEqual([])
      })
    })
  },
)
