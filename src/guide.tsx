import { ArrowUpRight } from 'lucide-react'
import { pages, example, type Page } from './pages.ts'
import { MethodContent } from './components.tsx'

export function Guide({ page, base }: { page: Page; base: string }) {
  return (
    <section className="guide">
      <div className="explanation">
        <h2>{page.topic}</h2>
        <p>{page.explanation}</p>
        <p>{example(page)}</p>
        <details>
          <summary>{page.question}</summary>
          <p>{page.answer}</p>
        </details>
        <details>
          <summary>How does SalaryTwin choose my location?</summary>
          <p>
            The international calculator can suggest a location from your device’s time zone. With
            permission, it uses your browser’s position for a more specific match. SalaryTwin does not
            store your coordinates or send them to a lookup service. Select “Locate me” to try again, or
            choose a location manually. If you’re travelling or near a border, check that the selected
            location matches where you pay tax.
          </p>
        </details>
        <details>
          <summary>What happens to my salary data?</summary>
          <p>
            Your browser calculates your salary locally. It requests exchange rates without sending your
            pay or locations. If you share a comparison, anyone who receives it can see all entered
            salaries, locations and tax settings.
          </p>
        </details>
        <details>
          <summary>Calculation method and tax sources</summary>
          <MethodContent />
        </details>
      </div>
      <aside>
        <h2>More salary calculators</h2>
        {pages
          .filter((p) => p.slug !== page.slug)
          .map((p) => (
            <a key={p.slug} href={base + p.slug}>
              {p.label}
              <ArrowUpRight size={16} />
            </a>
          ))}
      </aside>
    </section>
  )
}
