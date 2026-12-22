import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PLANS, majorUnits, planById, type PlanId } from '../lib/billing'
import {
  cancelAtPeriodEnd,
  resumeSubscription,
  startTestSubscription,
  useAccess,
} from '../state/subscription'
import { getSupabase } from '../lib/supabase'
import {
  fetchPrices,
  openPortal,
  startCheckout,
  syncSubscription,
  type Address,
  type Quote,
} from '../lib/stripeBilling'
import { useUiLang } from '../state/useCatalogue'
import Button from './Button'
import ParentPanel from './ParentPanel'

/**
 * Wonder Plus for the grown-up (SUB-3..SUB-5). Shown only where billing is on; with billing off the product has no
 * paywall and so nothing to manage. The test checkout takes no money (D-081) and says so. With Stripe billing (D-082)
 * the same panel sends the grown-up to Stripe's own pages to pay and to manage, and shows what their account holds.
 */
export default function SubscriptionPanel() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { mode, subscription, entitlement } = useAccess()
  const [failed, setFailed] = useState(false)
  // with real billing the price is the one Stripe holds for this grown-up's region (D-083): none is shown before it is known
  const [quotes, setQuotes] = useState<Quote[] | null>(null)
  const real = mode === 'stripe'

  // The account is the record of a real subscription: read it when the panel opens, and a few times after a return
  // from Stripe, because the news of a payment can reach the account a moment after the grown-up does.
  useEffect(() => {
    if (!real) return
    let stop = false
    const back = new URLSearchParams(window.location.search).get('plus')
    const read = async (left: number) => {
      let client
      try {
        client = getSupabase()
      } catch {
        return
      }
      const result = await syncSubscription(client)
      if (!stop && back === 'success' && result !== 'saved' && left > 0)
        window.setTimeout(() => void read(left - 1), 3000)
    }
    void read(back === 'success' ? 5 : 0)
    try {
      void fetchPrices(getSupabase()).then((q) => {
        if (!stop) setQuotes(q)
      })
    } catch {
      // no project to ask: no price is shown, and no plan can be started
    }
    return () => {
      stop = true
    }
  }, [real])

  if (mode === 'off') return null

  async function go(
    ask: (c: ReturnType<typeof getSupabase>) => Promise<Address>,
  ) {
    setFailed(false)
    let result: Address = { ok: false }
    try {
      result = await ask(getSupabase())
    } catch {
      // the client could not be made: the same answer as a refusal
    }
    if (result.ok) window.location.assign(result.url)
    else setFailed(true)
  }

  const money = (value: number, currency: string) =>
    new Intl.NumberFormat(ui, { style: 'currency', currency }).format(value)
  const date = (d: Date | null) =>
    d ? new Intl.DateTimeFormat(ui, { dateStyle: 'long' }).format(d) : ''
  const planName = (id: PlanId) =>
    t(id === 'plus_monthly' ? 'plus.planMonthly' : 'plus.planYearly')
  const state = entitlement.state
  const status =
    state === 'active'
      ? t('plus.statusActive', { date: date(entitlement.until) })
      : state === 'canceling'
        ? t('plus.statusCanceling', { date: date(entitlement.until) })
        : state === 'expired'
          ? t('plus.statusExpired', { date: date(entitlement.until) })
          : t('plus.statusNone')

  return (
    <ParentPanel title={t('plus.name')} className="md:col-span-2">
      <div data-testid="plus-panel">
        {real ? null : (
          <p
            role="note"
            data-testid="test-billing"
            className="rounded-[var(--radius-sm)] border border-[var(--color-hairline)] p-3 font-semibold"
          >
            {t('plus.testBanner')}
          </p>
        )}
        <ul className="mt-3 list-disc ps-6">
          <li>{t('plus.feature1')}</li>
          <li>{t('plus.feature2')}</li>
          <li>{t('plus.feature3')}</li>
        </ul>
        <p
          className="mt-3"
          role="status"
          data-testid="plus-status"
          data-state={state}
        >
          {status}
          {subscription && state !== 'none' ? (
            <>
              {' '}
              <span data-testid="plus-plan">{planName(subscription.plan)}</span>
            </>
          ) : null}
        </p>

        {real && subscription ? (
          <Button
            data-testid="plus-manage"
            variant="parent"
            onClick={() => void go(openPortal)}
          >
            {t('plus.manageBilling')}
          </Button>
        ) : null}
        {failed ? (
          <p
            role="alert"
            data-testid="plus-error"
            className="mt-3 font-semibold"
          >
            {t('plus.checkoutError')}
          </p>
        ) : null}

        {!real && state === 'active' ? (
          <Button
            data-testid="plus-cancel"
            variant="parent"
            onClick={cancelAtPeriodEnd}
          >
            {t('plus.cancel')}
          </Button>
        ) : null}
        {!real && state === 'canceling' ? (
          <Button
            data-testid="plus-resume"
            variant="parent"
            onClick={resumeSubscription}
          >
            {t('plus.resume')}
          </Button>
        ) : null}

        {state === 'none' || state === 'expired' ? (
          <div
            className="mt-3 grid gap-3 sm:grid-cols-2"
            role="group"
            aria-label={t('plus.plans')}
          >
            {PLANS.map((plan) => {
              const quote = quotes?.find((q) => q.id === plan.id)
              const price = real
                ? quote && {
                    text: money(
                      majorUnits(quote.amount, quote.currency),
                      quote.currency,
                    ),
                  }
                : { text: money(plan.price, plan.currency) }
              return (
                <div
                  key={plan.id}
                  data-testid={`plan-${plan.id}`}
                  className="rounded-[var(--radius-sm)] border border-[var(--color-hairline)] p-3"
                >
                  <h3 className="font-semibold">{planName(plan.id)}</h3>
                  {price ? (
                    <p data-testid={`price-${plan.id}`}>
                      {t(plan.months === 1 ? 'plus.perMonth' : 'plus.perYear', {
                        price: price.text,
                      })}
                    </p>
                  ) : null}
                  <Button
                    data-testid={`start-${plan.id}`}
                    variant="parent"
                    className="mt-2"
                    aria-label={`${t('plus.start')}: ${planById(plan.id) ? planName(plan.id) : ''}`}
                    disabled={real && !price}
                    onClick={() =>
                      real
                        ? void go((c) => startCheckout(c, plan.id))
                        : startTestSubscription(plan.id)
                    }
                  >
                    {t('plus.start')}
                  </Button>
                </div>
              )
            })}
          </div>
        ) : null}
        <p className="mt-3 text-[length:var(--text-sm)]">
          {t('plus.childNote')}
        </p>
      </div>
    </ParentPanel>
  )
}
