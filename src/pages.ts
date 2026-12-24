import { byId, locations, net, grossFor } from './finance.ts'
import { money } from './format.ts'

const regionIds = (id: string) =>
  locations.filter((place) => place.id.startsWith(id + '-')).map((place) => place.id)

export const pages = [
  {
    slug: '',
    label: 'International salaries',
    title: 'International Salary Calculator After Tax',
    heading: 'Compare salaries worldwide',
    intro: 'See what you’d need to earn abroad to keep the same take-home pay.',
    description:
      'Compare take-home pay across countries and US states. Enter your gross salary to find an equivalent salary after taxes and currency conversion.',
    from: 'GB-ENG',
    gross: 65000,
    to: ['US-CA', 'US-TX', 'DE', 'CA-ON', 'AU', 'NL', 'SG'],
    topic: 'How much should I earn in another country?',
    explanation:
      'Start with the pay that reaches your bank account. Convert that amount into the destination currency, then work backwards through local income taxes and employee contributions. The result is the gross salary to look for in a job offer.',
    question: 'Will the same take-home pay buy the same lifestyle?',
    answer:
      'Housing, health insurance, transport and other costs can change when you move. Use the equivalent salary as a starting point, then compare your monthly budget in both places.',
  },
  {
    slug: 'us-salary-comparison-by-state/',
    label: 'US states',
    title: 'Take-Home Pay Calculator by US State',
    heading: 'Compare pay by US state',
    intro: 'Find the salary you’d need in another state after taxes and payroll deductions.',
    description:
      'Compare after-tax salaries across all 50 US states and Washington, DC. Estimate the gross pay needed to match your paycheck using 2026 tax rules.',
    from: 'US-CA',
    gross: 100000,
    to: ['US-TX', 'US-NY', 'US-NY-NYC', 'US-WA', 'US-FL', 'US-IL', 'US-MA'],
    topic: 'What does a California salary equal in Texas?',
    explanation:
      'Federal income tax, Social Security and Medicare apply in both places. California adds state income tax and a disability insurance deduction. Texas has no state tax on wages. Open a result to see the federal, state and payroll amounts separately.',
    question: 'Does this include city or county income tax?',
    answer:
      'Select New York City, Philadelphia, Detroit, Kansas City (Missouri) or St. Louis to include resident city tax. For other cities or counties, select the state and use Tax settings to add a local percentage of gross wages.',
  },
  {
    slug: 'canada-salary-comparison-by-province/',
    label: 'Canadian provinces',
    title: 'Canadian Take-Home Pay Calculator by Province',
    heading: 'Compare pay across Canada',
    intro: 'Match your net salary across Canada’s provinces and territories.',
    description:
      'Compare 2026 take-home pay in all Canadian provinces and territories. Find the equivalent gross salary with federal tax, provincial tax and payroll deductions.',
    from: 'CA-ON',
    gross: 100000,
    to: ['CA-QC', ...regionIds('CA').filter((id) => id !== 'CA-QC' && id !== 'CA-ON')],
    topic: 'What does an Ontario salary equal in Québec?',
    explanation:
      'Even when your new job pays in Canadian dollars, your take-home pay can change. Ontario has a health premium and surtax. Québec has its own pension and parental insurance contributions and a federal tax abatement.',
    question: 'Which province should I select?',
    answer:
      'Choose the place where you expect to live and work for the full year. A move partway through the year or employment in a different province can change how your payroll deductions compare with the tax you owe.',
  },
  {
    slug: 'uk-take-home-pay-comparison/',
    label: 'UK nations',
    title: 'UK Take-Home Pay Calculator, Scotland vs England',
    heading: 'Compare pay across the UK',
    intro: 'Compare salaries after Income Tax and National Insurance in all four UK nations.',
    description:
      'Compare take-home pay in England, Scotland, Wales and Northern Ireland. Find the salary that matches your net earnings under the 2026/27 tax bands.',
    from: 'GB-ENG',
    gross: 65000,
    to: ['GB-SCT', 'GB-WLS', 'GB-NIR'],
    topic: 'How does Scottish income tax change take-home pay?',
    explanation:
      'For 2026/27, Scotland has separate tax bands on employment earnings. The calculator applies the same employee National Insurance rules across the UK. England, Wales and Northern Ireland give the same estimate under these assumptions.',
    question: 'Are student loans and workplace pensions included?',
    answer:
      'The calculation excludes student loan repayments and workplace pension contributions. Compare those amounts separately, particularly when the new role offers a different employer pension contribution.',
  },
]

export type Page = (typeof pages)[number]

export function example(page: Page) {
  const home = byId.get(page.from)!
  const dest = byId.get(page.slug ? page.to[0] : 'GB-SCT')!
  const take = net(home, page.gross)
  if (!page.slug)
    return (
      'For example, a gross salary of ' +
      money(home, page.gross) +
      ' in England gives an estimated ' +
      money(home, take) +
      ' a year after tax and National Insurance. The calculator uses that net amount as your target in every destination.'
    )
  return (
    'Using the default settings, ' +
    money(home, page.gross) +
    ' a year in ' +
    home.region +
    ' leaves about ' +
    money(home, take) +
    ' after deductions. In ' +
    dest.region +
    ', you’d need about ' +
    money(dest, grossFor(dest, take)) +
    ' gross to take home the same amount.'
  )
}
