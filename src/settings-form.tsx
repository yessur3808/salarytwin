import { useState } from 'react'
import { Modal } from './components.tsx'
import { fullName, type Country } from './finance.ts'
import {
  canAddLocal,
  defaults,
  households,
  noAdjustment,
  type Household,
  type TaxSettings,
} from './tax-settings.ts'

export function SettingsForm({
  settings,
  places,
  apply,
  close,
}: {
  settings: TaxSettings
  places: Country[]
  apply: (value: TaxSettings) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(settings)
  const [reset, setReset] = useState(0)
  const [place, setPlace] = useState(places[0])
  const hasUS = places.some((c) => c.model === 'USA')
  const values = draft.byPlace[place.id] ?? noAdjustment
  function update(key: 'monthly' | 'local', value: number) {
    const byPlace = { ...draft.byPlace, [place.id]: { ...values, [key]: value } }
    setDraft({ ...draft, byPlace })
  }
  return (
    <Modal title="Tax settings" close={close}>
      <form
        className="settings"
        onSubmit={(event) => {
          event.preventDefault()
          apply(draft)
        }}
      >
        {hasUS && (
          <>
            <h3>All US estimates</h3>
            <label>
              <span className="label">US filing status and qualifying children</span>
              <select
                className="field"
                value={draft.household}
                onChange={(e) => setDraft({ ...draft, household: e.target.value as Household })}
              >
                {Object.entries(households).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p>
              One earner, age 35, using the standard deduction. Joint returns assume zero spouse income.
              Children are ages 8 and 10. Refundable credits are excluded.
            </p>
            <label>
              <span className="label">Traditional 401(k) · % of gross salary</span>
              <input
                className="field"
                type="number"
                min="0"
                max="50"
                step="0.01"
                placeholder="0"
                key={reset}
                defaultValue={draft.retirement || ''}
                onChange={(e) => setDraft({ ...draft, retirement: Number(e.target.value) })}
              />
            </label>
            <p>Up to $24,500 per year. Other countries keep their default household assumptions.</p>
          </>
        )}
        <h3>By location</h3>
        <label>
          <span className="label">Apply to salaries in</span>
          <select
            className="field"
            value={place.id}
            onChange={(e) => {
              if (e.target.form?.reportValidity()) setPlace(places.find((c) => c.id === e.target.value)!)
            }}
          >
            {places.map((c) => (
              <option key={c.id} value={c.id}>
                {fullName(c)}
                {draft.byPlace[c.id]?.local || draft.byPlace[c.id]?.monthly ? ' · Adjusted' : ''}
              </option>
            ))}
          </select>
        </label>
        {canAddLocal(place) && (
          <label>
            <span className="label">Extra city or county tax · % of gross salary</span>
            <input
              className="field"
              type="number"
              min="0"
              max="10"
              step="0.01"
              placeholder="0"
              key={place.id + reset + 'local'}
              defaultValue={values.local || ''}
              onChange={(e) => update('local', Number(e.target.value))}
            />
          </label>
        )}
        <label>
          <span className="label">After-tax deductions per month · {place.currency}</span>
          <input
            className="field"
            type="number"
            min="0"
            max="1000000000"
            step="0.01"
            placeholder="0"
            key={place.id + reset + 'monthly'}
            defaultValue={values.monthly || ''}
            onChange={(e) => update('monthly', Number(e.target.value))}
          />
        </label>
        <p>
          Include only costs taken from net pay, such as after-tax insurance. Skip anything already
          included. Switch locations to edit more than one.
        </p>
        <div className="line">
          <button
            type="button"
            className="outline"
            onClick={() => {
              setDraft(defaults)
              setReset(reset + 1)
            }}
          >
            Reset all
          </button>
          <button type="submit" className="primary">
            Apply settings
          </button>
        </div>
      </form>
    </Modal>
  )
}
