# SalaryTwin

[Compare international salaries](https://yessur3808.github.io/salarytwin/) or start with [US states](https://yessur3808.github.io/salarytwin/us-salary-comparison-by-state/), [Canadian provinces](https://yessur3808.github.io/salarytwin/canada-salary-comparison-by-province/) or [UK nations](https://yessur3808.github.io/salarytwin/uk-take-home-pay-comparison/).

Enter a gross salary and find out what you would need to earn elsewhere for the same take-home pay. The default is a single employee without children. Use **Tax settings** to adjust the US household or add deductions by location. Equivalent salaries exclude living costs. You can enter expenses separately in Disposable income.

The appearance controls use the device theme by default. Select Light or Dark to override it. The browser stores only the appearance preference. Select the take-home amount’s label or a result to see its tax year and sources.

For a standalone calculator, run the build and open `SalaryTwin.html`. It includes the tax tables, exchange-rate snapshot, flags, font and map. It can run without a connection. Open a result to see both currencies, the deductions and a remove button.

## Starting location

On a fresh visit, SalaryTwin asks the browser for a single position. If you grant access, it matches the position to a country, state, province, territory, UK nation or supported US city. **Locate me** retries the lookup. You can choose a location manually at any time. Check the result against your tax residence, especially when travelling or near a border.

A shared link opens with its saved locations and skips automatic detection. Country-specific calculators automatically select only locations within that country. Manual-rate countries still need your effective rate. The international calculator can suggest a country from the device’s named time zone when that country uses one automatic model. It labels the suggestion **From time zone**. A successful position match takes priority. If these disagree, you can switch to the time-zone suggestion. When neither is available, the page keeps a labelled example. Editing the calculator cancels a pending match.

The app processes coordinates on the device and does not save or transmit them. The hosted site downloads the same public boundary file for all visitors who grant access. The standalone build includes that file. A shared comparison includes the selected place, never the coordinates.

## Compare salaries and convert currency

The international calculator starts the Hong Kong example in monthly pay. Other examples start in yearly pay. The field label shows the input period, and the amount below shows the equivalent in the other period. Switching periods preserves annual pay. If a yearly entry produces a US comparison with only payroll deductions, you can apply the same number as monthly pay in one click. US results show the income tax share separately from total deductions. Both percentages use gross pay as the denominator.

Select **Add salary** to compare up to five salaries including your current one. Each additional salary starts in your current location. You can change it independently, including to another state or city. The calculator applies each location’s deductions and shows the take-home difference in your current currency. **Yearly** and **Monthly** apply to all salaries. **Make current** swaps that salary with the first one and recalculates the destination table.

**Both currencies** is the default for equivalent salaries. Each result shows the gross pay needed in the destination currency and its approximate value in your starting currency. When both currencies match, the amount appears once. Use the currency menu to show only local amounts or only your starting currency. Sorting by gross pay always compares amounts in your starting currency.

**Convert currency** shows current gross and take-home pay at the selected reference rate. Shared links include all entered salaries, locations and their tax settings, the currency display and the pay period. Rates can change between visits.

## Tax settings

- For US estimates, select single, married filing jointly (zero to two qualifying children) or head of household (one or two qualifying children). The model assumes one earner aged 35. A spouse is 34 and has no income. The first child is 8 and the second is 10. These choices apply across all built-in US comparisons. The other automatic models retain their single-employee assumptions.
- A traditional 401(k) contribution of 0–50% uses the [2026 employee limit](https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-401k-and-profit-sharing-plan-contribution-limits) of $24,500. We subtract the contribution from cash and federal taxable wages. [Social Security and Medicare](https://www.irs.gov/retirement-plans/plan-participant-employee/401k-resource-guide-plan-participants-401k-plan-overview) and state payroll estimates use gross pay. We approximate state and city income taxes with reduced wages except in [Pennsylvania](https://www.pa.gov/content/dam/copapwp-pagov/en/revenue/documents/formsandpublications/formsforbusinesses/employerwithholding/documents/rev-415.pdf) and [Philadelphia](https://www.phila.gov/media/20190808134623/Employee-Earnings-Tax-account-application-2019-August-update.pdf). Employer matching is excluded.
- For a US state, add a flat city or county tax of up to 10% of gross wages. A supported city already includes its own resident tax. Custom effective rates replace the whole tax calculation.
- For any location you can enter fixed monthly after-tax deductions in local currency. They apply to every salary there, including offers and matching salaries. Deductions cannot exceed available cash. For the reverse calculation we add the fixed costs to the desired take-home before solving for gross salary.
- Settings are optional. Shared URLs include the chosen household and deductions for active locations. Anyone with the link can read those details.

## Regional comparisons

Choose **Location** for your starting location. Use **Add location** to search directly for a state, supported city, province or nation. Selecting the United States, Canada or United Kingdom opens the regional list and lets you add all remaining options. You can compare two locations in the same country. Open a result to change its region or see the tax breakdown.

Regional links store identifiers like `US-CA`, `US-TX`, `CA-ON` and `GB-SCT`. Older country-only links open with California, Ontario and England as clearly labeled examples. Review those choices before relying on an old link.

## Explore a salary

- **World map** colors each supported area by the percentage change in gross salary needed to match the current take-home pay. Choose a region to zoom, or select a location to focus on it. Pinch, use the mouse wheel or press + and − to zoom. A vertical swipe on the world overview scrolls the page. Drag the enlarged map or use the arrow keys to pan. The crosshair centers the selected place, the globe or Home resets the view, and Expand map opens a full-screen view with a salary summary. Select a gray area to add a country with your own effective tax rate. These countries also appear in the budget selector and leaderboard search. **Surprise me** draws an eligible economy and then a location, excluding custom rates, the current home, the previous pick and projections outside the OECD range.
- **Leaderboard** ranks take-home on the same gross salary or the gross needed to match your net. It ranks in the home currency and excludes OECD projections unless you opt in.
- **Where am I rich?** compares annual gross salary at market exchange rates with national income percentile thresholds. The [World Inequality Database](https://wid.world/codes-dictionary/) series `tptinc992j` measures pre-tax national income among adults aged 20 and over, with couples’ income split equally. It includes capital income. The table shows all covered economies by default. Both your gross pay and the selected income cutoff follow your pay period and show your home currency first, followed by the local equivalent. Reaching the 90th percentile places you in the top 10%. A salary below the first percentile falls in the bottom 1%. These estimates do not adjust for inflation, wealth, local prices or household circumstances.
- **Disposable income** subtracts editable monthly expenses from estimated cash after payroll deductions. The optional example allocates 30%, 12%, 7%, 6% and 10% of net pay to housing, groceries, transport, bills and other costs. It is illustrative. Budgets are held in memory by tax location and excluded from links and summaries.
- **City showdown** compares two to five cities at equal gross pay. Each shows its tax area. Only the five separately modeled US cities use explicit city schedules. After all cities have a budget, rankings use the remaining balance converted to home currency.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. No API keys or backend are required.

- `npm test` checks the forward and inverse tax calculations, source observations, exchange rates and manual-rate locations.
- `npm run build` checks types and generates the static site in `dist/` plus the single-file build in the project root.
- `npm run test:ui` runs Chromium checks against both builds. It uses the local Chrome installation, a browser path provided by `CHROME_PATH`, or Playwright Chromium. Install the latter with `npx playwright install chromium` if needed.

- `npm run test:site` checks the generated HTML, social preview, page metadata, sitemap and links.

## Hosting and search

GitHub Actions builds, tests and publishes `dist/` to GitHub Pages on pushes to `main`. Pull requests run the checks without deploying. For another deployment, update `site.json` with the final public URL including its trailing slash. Run `npm run build`, then `node scripts/share.mjs` and build again to refresh the preview.

The four pages in `src/pages.ts` have different comparison presets and examples. The build renders each as HTML for crawlers and then React adds interactive controls. The [sitemap](https://yessur3808.github.io/salarytwin/sitemap.xml) contains only public presets. Use the project URL prefix and sitemap in Search Console to check discovery and indexing.

The hosted version shares comparisons through URL fragments. The standalone version copies a text summary. Both include all entered salaries. Sharing is opt-in. The app requests the complete EUR rate table without transmitting the salary or country choices.

## Calculation

The input is annual gross salary, or monthly gross salary multiplied by 12. The app converts estimated net pay to the destination currency and solves for the lowest gross salary giving that net amount. Salary differences use the original currency. Rates are effective deductions as a share of gross salary. Amounts are rounded for display only.

The estimates assume a full-year resident employee using the tax year shown in the breakdown. Local costs, investment income, exchange fees and unentered personal deductions are outside the model. Estimates are for comparison, not individual tax guidance.

- For 35 countries, [OECD Taxing Wages](https://data-explorer.oecd.org/vis?df[ag]=OECD.CTP.TPS&df[id]=DSD_TAX_WAGES_DECOMP%40DF_TW_DECOMP&df[ds]=dsDisseminateFinalDMZ) via [DBnomics](https://db.nomics.world/OECD/DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP) provides gross and net annual pay for a single employee without children. The model uses 201 points from 50% to 250% of the national average wage. It interpolates between observations and handles downward steps when inverting. Outside the range, it projects from zero to the first point or uses the slope of the last 10 intervals. These projections are marked * and can be inaccurate, especially at high earnings. OECD employee contributions may omit compulsory payments to private schemes.
- All 50 US states and DC use [IRS federal brackets](https://www.irs.gov/publications/p505), the [2026 standard deduction](https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers) for the selected filing status, the nonrefundable [child tax credit](https://www.irs.gov/credits-deductions/individuals/child-tax-credit-and-credit-for-other-dependents) including phaseout, [Social Security and Medicare](https://www.ssa.gov/faqs/en/questions/KA-02387.html), and [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us) state income tax before refundable credits and employee state payroll contributions. The model assumes one 35-year-old employee, wages only, working where they live. State entries exclude city and county taxes unless added. The calculation uses annual liability including [Additional Medicare Tax](https://www.irs.gov/taxtopics/tc560) and excludes itemization and refundable credits. State estimates interpolate sampled wages and can smooth abrupt tax changes. Above $30 million, they extend the final slope.
- Separate resident estimates cover [New York City](https://www.tax.ny.gov/forms/html-instructions/2026/it/it201i-2026.htm), [Philadelphia](https://www.phila.gov/services/business-self-employment/business-taxes/wage-tax-employers/), [Detroit](https://detroitmi.gov/departments/office-chief-financial-officer/ocfo-divisions/office-treasury/income-tax/income-tax-information), [Kansas City, Missouri](https://www.kcmo.gov/city-hall/departments/finance/tax-home/tax-faqs) and [St. Louis](https://www.stlouis-mo.gov/government/departments/collector/earnings-tax/individual-earnings-tax-info.cfm). These add resident city tax before local credits and refunds. Philadelphia uses six months at each 2026 rate. New York City uses the selected filing schedule, standard deduction and dependent exemptions. Detroit uses one exemption per household member.
- All 13 Canadian provinces and territories use [2026 annual brackets](https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html) and [CRA payroll parameters](https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jul-123rd-edition-effective-july-1-2026/t4127-jul-payroll-deductions-formulas.html). These include basic credits, CPP or QPP, employment insurance, Québec parental insurance and abatement, the Ontario health premium and surtax, and Northwest Territories and Nunavut payroll tax. [Québec rates](https://www.revenuquebec.ca/en/citizens/income-tax-return/completing-your-income-tax-return/income-tax-rates/) and its worker deduction apply separately. Estimates omit some personal and lower-income reductions and benefits.
- The UK replaces the OECD curve with [2026/27 income tax and employee National Insurance](https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027) for England, Wales and Northern Ireland. [Scotland](https://www.gov.uk/scottish-income-tax/2026-to-2027-tax-year) has separate income tax bands and the same employee National Insurance.
- Singapore uses [resident rates](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-residency-and-tax-rates/individual-income-tax-rates) for 2026 earnings, with [earned income relief](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/earned-income-relief) for a foreign employee under 55 without CPF.
- Hong Kong uses [2026/27 salaries tax](https://www.ird.gov.hk/eng/pdf/pam61e.pdf), the basic allowance and regular [MPF contributions](https://www.mpfa.org.hk/en/mpf-system/mandatory-contributions/employees) for equal monthly pay.
- The [United Arab Emirates](https://u.ae/en/information-and-services/finance-and-investment/taxation/other-taxes) assumes a non-GCC expatriate with no payroll deductions.
- Egypt and Cairo use [Egypt’s income tax law](https://www.alamiria.com/Sec/TashTxt?id=ZCysHHpa8gI%3D) including lower-band withdrawals, the EGP 20,000 annual exemption and taxable income rounded down to EGP 10. For level monthly pay the [2026 employee deductions](https://taxsummaries.pwc.com/egypt/individual/other-taxes) include 11% insurance on the full salary bounded by EGP 2,700 and 16,700 per month, plus 0.05% of gross for the Martyrs Fund. Additional governorate health insurance and special reliefs are excluded. Older shared links specifying a fixed rate retain it.
- A further 156 locations use a user-supplied fixed effective tax rate. This rate is applied to the entire salary and does not model tax bands.
- [Frankfurter](https://frankfurter.dev/) supplies reference exchange rates. Each currency has a dated snapshot in the app if the refresh fails.

## Where regional estimates still differ

The [OECD country notes and methodology](https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/04/taxing-wages-2026_d1f39986/3a5169ef-en.pdf) describe how subnational taxes are represented. Switzerland uses Zürich, Italy uses Rome in Lazio, and Belgium uses Brussels-Capital. Spain uses a weighted regional schedule. Denmark, Finland, Iceland and Sweden use municipal averages. Japan uses a standard local schedule. The French reference excludes some local taxes. Norway’s standard estimate does not model special northern relief, and Portugal’s mainland estimate does not cover separate island rates. For any listed country, select **Enter a local rate** to name another city or region. Enter the total effective deduction percentage, including national tax and employee contributions. It replaces the whole calculation for that place.

## Data maintenance

The state and provincial models are in `src/regions.ts`. To regenerate `src/data/us.json`, use a separate Python 3.12 environment with `policyengine-us==2.247.2`, `policyengine-core==3.49.49` and `us==4.0.0`. Run `python scripts/state_taxes.py`. It samples synthetic wages across 51 jurisdictions and six household profiles in bounded batches without using any user salary. The generator checks household roles and compares each profile with the last published curves. The Python packages are unnecessary at runtime.


GitHub Actions runs a weekly refresh on Tuesdays at 05:17 UTC. You can also select **Refresh validated tax and exchange-rate snapshots** in the Pages workflow. The refresh runs in a read-only build job. A separate job commits the five tested JSON files to main before Pages publishes the same build. A failed build leaves the previous site in place.

- Run `python3 scripts/percentiles.py` to refresh WID thresholds. Pass a cache directory for local development and omit it for fresh [bulk files](https://wid.world/bulk_download/). The first scheduled Tuesday each month and manual refreshes check for new observations. The importer checks local currency, all 99 thresholds, year progression and median changes before replacing the snapshot. A failed import warns and keeps the previous snapshot.
- Run `python3 scripts/data.py` with Python 3.12 to refresh OECD observations via DBnomics and Frankfurter rates. Each OECD country uses its newest complete 201-point year. The script checks for missing data, large changes and regressions. The app checks currencies on load and hourly while visible. It keeps earlier rates when a quote is invalid, older or missing.
- Scheduled state refreshes use the latest compatible PolicyEngine-US 2.x release for the year in `src/data/rules.json`. The generator records versions in `src/data/state-model.json` and checks changes against the last snapshot. Review any flagged changes against official schedules before accepting them.
- The separate `review` job runs `python3 scripts/check_rules.py` and reports expired models without blocking unrelated data refreshes. The UI also flags prior tax years and exchange rates older than seven days. Monitor Actions for failed jobs. OECD publication can lag current law.
- Review federal, city, Canadian, Egyptian, UK, Hong Kong, Singapore and UAE rules against official sources each tax year and when legislation changes. Update formulas in `src/finance.ts` and `src/regions.ts`, the dates in `src/data/rules.json`, sources, page descriptions and test cases together. Regenerate state data when the US year changes. Review regional reference assumptions against each new OECD edition. Downloaded offline copies require a new build to receive tax updates.

Run `node scripts/assets.mjs` to regenerate local flag files from country-flag-icons and a dotted land map from Natural Earth through world-atlas. Inter is bundled via Fontsource. Third-party software licenses are included in the standalone build.

## Location data

The simplified boundaries come from [Natural Earth map units](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-details/), [Natural Earth states and provinces](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) and the [US Census Bureau’s 2024 cartographic boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html) for states and places. These boundaries are approximate. The lookup rejects very coarse positions, conflicting regions and unsupported areas.

Hong Kong uses a simplified union of all 18 [district boundaries from DATA.GOV.HK](https://data.gov.hk/en-data/dataset/hk-had-json1-hong-kong-administrative-boundaries), © Government of the Hong Kong SAR, Home Affairs Department. This covers harbour waters, islands and reclaimed land. The named zones in `src/data/time-zones.json` come from the public-domain IANA time zone database, filtered to countries with one automatic model.

To rebuild `public/regions.json`, use Python 3.12 with `pyshp==3.2.0` and `shapely==2.2.0`, then run `python scripts/boundaries.py /tmp/salarytwin-boundaries`. The directory caches source files. Run `npm test` after rebuilding to check coverage and sample positions.
