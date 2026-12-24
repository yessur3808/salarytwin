# TakeHomeMatch

[Compare international salaries](https://yessur3808.github.io/takehomematch/) or start with [US states](https://yessur3808.github.io/takehomematch/us-salary-comparison-by-state/), [Canadian provinces](https://yessur3808.github.io/takehomematch/canada-salary-comparison-by-province/) or [UK nations](https://yessur3808.github.io/takehomematch/uk-take-home-pay-comparison/).

Enter a gross salary and find out what you would need to earn elsewhere for the same take-home pay. The 2025 estimates assume a single employee without children. Living costs are excluded.

For a standalone calculator, run the build and open `TakeHomeMatch.html`. It includes the tax tables, exchange-rate snapshot, flags, font and map. It can run without a connection. Open a result to see both currencies, the deductions and a remove button.

## Regional comparisons

Choose **Country or region** for your starting location. Use **Add location** to search directly for a state, province or nation. Selecting the United States, Canada or United Kingdom opens the regional list and lets you add all remaining options. You can compare two locations in the same country. Open a result to change its region or see the tax breakdown.

Regional links store identifiers like `US-CA`, `US-TX`, `CA-ON` and `GB-SCT`. Older country-only links open with California, Ontario and England as clearly labeled examples. Review those choices before relying on an old link.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. No API keys or backend are required.

- `npm test` checks the forward and inverse tax calculations, source observations, exchange rates and manual-rate locations.
- `npm run build` checks types and generates the static site in `dist/` plus the single-file build in the project root.
- `npm run test:ui` runs Chromium checks against both builds. It uses the local Chrome installation, a browser path provided by `CHROME_PATH`, or Playwright Chromium. Install the latter with `npx playwright install chromium` if needed.

- `npm run test:site` checks the generated HTML, social preview, page metadata, sitemap and links.

## Hosting and search

GitHub Actions builds, tests and publishes `dist/` to GitHub Pages on pushes to `main`. Pull requests run the checks without deploying. For another deployment, update `site.json` with the final public URL including its trailing slash. Run `npm run build`, then `node scripts/share.mjs` and build again to refresh the preview.

The four pages in `src/pages.ts` have different comparison presets and examples. The build renders each as HTML for crawlers and then React adds interactive controls. The [sitemap](https://yessur3808.github.io/takehomematch/sitemap.xml) contains only public presets. Use the project URL prefix and sitemap in Search Console to check discovery and indexing.

The hosted version shares comparisons through URL fragments. The standalone version copies a text summary. Both contain the gross salary. Sharing is opt-in. The app requests the complete EUR rate table without transmitting the salary or country choices.

## Calculation

The input is annual gross salary, or monthly gross salary multiplied by 12. The app converts estimated net pay to the destination currency and solves for the lowest gross salary giving that net amount. Salary differences use the original currency. Rates are effective deductions as a share of gross salary. Amounts are rounded for display only.

The assumptions are a single resident employee with no children, using 2025 earnings. Local costs, investment income, exchange fees and individual deductions are outside the model. Estimates are for comparison, not individual tax guidance.

- For 35 countries, [OECD Taxing Wages](https://data-explorer.oecd.org/vis?df[ag]=OECD.CTP.TPS&df[id]=DSD_TAX_WAGES_DECOMP%40DF_TW_DECOMP&df[ds]=dsDisseminateFinalDMZ) via [DBnomics](https://db.nomics.world/OECD/DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP) provides gross and net annual pay for a single employee without children. The model uses 201 points from 50% to 250% of the national average wage. It interpolates between observations and handles downward steps when inverting. Outside the range, it projects from zero to the first point or uses the slope of the last 10 intervals. These projections are marked * and can be inaccurate, especially at high earnings. OECD employee contributions may omit compulsory payments to private schemes.
- All 50 US states and DC use [IRS federal brackets](https://www.irs.gov/filing/federal-income-tax-rates-and-brackets), a [$15,750 standard deduction](https://www.irs.gov/irb/2025-45_IRB), [Social Security and Medicare](https://www.ssa.gov/news/en/cola/factsheets/2025.html), and [PolicyEngine US](https://www.policyengine.org/us/research/state-income-tax-2025-update) state income tax before refundable credits and employee state payroll contributions. The model assumes one 35-year-old employee, wages only, working where they live. It excludes city and county taxes, itemization and refundable credits. State estimates interpolate sampled wages and can smooth abrupt tax changes. Above $30 million, they extend the final slope.
- All 13 Canadian provinces and territories use [2025 annual brackets](https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/last-year.html) and [CRA payroll parameters](https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jul-121st-edition-effective-july-1-2025/t4127-jul-payroll-deductions-formulas.html). These include basic credits, CPP or QPP, employment insurance, Québec parental insurance and abatement, the Ontario health premium and surtax, and Northwest Territories and Nunavut payroll tax. [Québec rates](https://www.revenuquebec.ca/en/citizens/income-tax-return/completing-your-income-tax-return/income-tax-rates/) and its worker deduction apply separately. Estimates omit some personal and lower-income reductions and benefits.
- The UK replaces the OECD curve with [2025/26 income tax and employee National Insurance](https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026) for England, Wales and Northern Ireland. [Scotland](https://www.gov.uk/scottish-income-tax/2025-to-2026-tax-year) has separate income tax bands and the same employee National Insurance.
- Singapore uses [resident rates](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-residency-and-tax-rates/individual-income-tax-rates) for 2025 earnings, with [earned income relief](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/earned-income-relief) for a foreign employee under 55 without CPF.
- Hong Kong uses [2025/26 salaries tax](https://www.ird.gov.hk/eng/pdf/pam61e.pdf), the annual reduction and regular [MPF contributions](https://www.mpfa.org.hk/en/mpf-system/mandatory-contributions/employees) for equal monthly pay.
- The [United Arab Emirates](https://u.ae/en/information-and-services/finance-and-investment/taxation/other-taxes) assumes a non-GCC expatriate with no payroll deductions.
- A further 157 locations use a user-supplied fixed effective tax rate. This rate is applied to the entire salary and does not model tax bands.
- [Frankfurter](https://frankfurter.dev/) supplies reference exchange rates. Each currency has a dated snapshot in the app if the refresh fails.

## Where regional estimates still differ

The [OECD country notes and methodology](https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/04/taxing-wages-2026_d1f39986/3a5169ef-en.pdf) describe how subnational taxes are represented. Switzerland uses Zürich, Italy uses Rome in Lazio, and Belgium uses Brussels-Capital. Spain uses a weighted regional schedule. Denmark, Finland, Iceland and Sweden use municipal averages. Japan uses a standard local schedule. The French reference excludes some local taxes. Norway’s standard estimate does not model special northern relief, and Portugal’s mainland estimate does not cover separate island rates. Each of these 12 countries offers a named location with a user-entered rate alongside the reference. Enter the total effective deduction percentage, including national tax and employee contributions. It replaces the whole calculation for that place.

## Data maintenance

The state and provincial models are in `src/regions.ts`. To regenerate `src/data/us.json`, use a separate Python 3.12 environment with `policyengine-us==2.247.2`, `policyengine-core==3.49.49` and `us==4.0.0`. Run `python scripts/state_taxes.py`. It samples synthetic wage amounts across 51 jurisdictions without using any user salary. The Python packages are unnecessary at runtime.


The TypeScript model is in `src/finance.ts`. Run `python3 scripts/data.py` to rebuild the 2025 snapshot from DBnomics and Frankfurter. Review year, household, country coverage and the wage ranges before changing datasets. Update the separate formulas and labels when changing the tax year. Rebuild and retest after a data refresh.

Run `node scripts/assets.mjs` to regenerate local flag files from country-flag-icons and a dotted land map from Natural Earth through world-atlas. Inter is bundled via Fontsource. Third-party software licenses are included in the standalone build.
