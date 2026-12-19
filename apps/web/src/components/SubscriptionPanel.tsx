import { useTranslation } from 'react-i18next'
import { PLANS, planById, type PlanId } from '../lib/billing'
import {
  cancelAtPeriodEnd,
  resumeSubscription,
  startTestSubscription,
  useAccess,
} from '../state/subscription'
import { useUiLang } from '../state/useCatalogue'
import Button from './Button'
import ParentPanel from './ParentPanel'

/**
 * Wonder Plus for the grown-up (SUB-3..SUB-5). Shown only where billing is on; with billing off the product has no
 * paywall and so nothing to manage. The test checkout takes no money (D-081) and says so.
 */
export default function SubscriptionPanel() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { mode, subscription, entitlement } = useAccess()
  if (mode === 'off') return null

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
        <p
          role="note"
          data-testid="test-billing"
          className="rounded-[var(--radius-sm)] border border-[var(--color-hairline)] p-3 font-semibold"
        >
          {t('plus.testBanner')}
        </p>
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

        {state === 'active' ? (
          <Button
            data-testid="plus-cancel"
            variant="parent"
            onClick={cancelAtPeriodEnd}
          >
            {t('plus.cancel')}
          </Button>
        ) : null}
        {state === 'canceling' ? (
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
            {PLANS.map((plan) => (
              <div
                key={plan.id}
                data-testid={`plan-${plan.id}`}
                className="rounded-[var(--radius-sm)] border border-[var(--color-hairline)] p-3"
              >
                <h3 className="font-semibold">{planName(plan.id)}</h3>
                <p>
                  {t(plan.months === 1 ? 'plus.perMonth' : 'plus.perYear', {
                    price: money(plan.price, plan.currency),
                  })}
                </p>
                <Button
                  data-testid={`start-${plan.id}`}
                  variant="parent"
                  className="mt-2"
                  aria-label={`${t('plus.start')}: ${planById(plan.id) ? planName(plan.id) : ''}`}
                  onClick={() => startTestSubscription(plan.id)}
                >
                  {t('plus.start')}
                </Button>
              </div>
            ))}
          </div>
        ) : null}
        <p className="mt-3 text-[length:var(--text-sm)]">
          {t('plus.childNote')}
        </p>
      </div>
    </ParentPanel>
  )
}
