# WealthTrack

> **These works are a personal project and in no way associated with my employer.**

## Purpose

WealthTrack is a personal wealth projection and planning tool built as a single-page application. It helps you capture assets and goals, run forecasts, explore portfolio insights, and maintain historical snapshots.

## Features

- **Financial Inputs** – Track assets, liabilities, and savings targets.
- **Forecasts** – Model future balances with configurable growth assumptions, one-off events, and stress tests.
- **Portfolio Insights** – Visualise allocations, income projections, and stress scenarios.
- **Snapshots** – Save checkpoints and review progress over time.
- **Custom Themes** – Switch between dark mode and alternate visual themes.
- **Secure Profiles** – Create multiple profiles with optional password protection.

## Getting Started

From the repository root, use Node.js 26 and npm 11 or newer. Install dependencies and build the app before starting a local HTTP server. The example uses Python 3.

```bash
npm ci
npm run build
python -m http.server 8080
```

Open <http://localhost:8080>. Opening `index.html` directly prevents service worker registration. After editing source files, run `npm run build` again in a second terminal and refresh the browser.

## Development Tooling Requirements

To keep local development and CI behaviour consistent, use the same major tooling versions defined in `package.json`:

- Node.js **24.15+ (24 LTS) or 26+**
- npm **11+**
- Tailwind CSS CLI **4.x** (`tailwindcss` + `@tailwindcss/cli`)
- Jest **30.x** for unit tests
- Playwright **1.x** for E2E tests

Install dependencies before running lint, tests, or CSS builds:

```bash
npm ci
```

## Progressive Web App

WealthTrack is installable as a Progressive Web App (PWA):

1. The `manifest.webmanifest` file describes the app metadata and reuses the sidebar logo for install icons.
2. `service-worker.js` caches the core assets so the app can load offline after the first visit.
3. The `index.html` file registers the service worker and includes the manifest and icon references.

To install the app, open it in a supporting browser (Chrome, Edge, or mobile equivalents) and use the “Install”/“Add to Home Screen” option.

## Backup format

See the [versioned backup guide](docs/data-interchange.md) for the JSON schema, synthetic example and local validator.

## Development Notes

- Styles are built with Tailwind CSS (CLI, v4). The source stylesheet is `src/styles.css` and the compiled output is `assets/styles.css`, which the build generates locally and on GitHub Actions.
- Chart.js powers the data visualisations; Hammer.js and the Chart.js Zoom plugin enable gesture controls.
- All application state is stored in `localStorage`. Clearing the browser storage resets the app to defaults.

### Where to make changes

Edit TypeScript in `src/ts` and `src/worker`. Use `npm run build:js` for TypeScript-only changes or `npm run build` for the full site. Git ignores the generated files in `src/js/`, `service-worker.js` and `assets/styles.css`. Commit the sources and lockfile changes only.

The browser uses three classic scripts in the existing load order. The compiler writes intermediate files to `dist/`. The build joins the application files in the order listed in `scripts/app-order.json` because they share browser state and some initialise immediately. Add new application files there once. The build rejects missing or duplicate entries.

Run `npm run typecheck` to check all sources. Forecast calculations, shared utilities and the service worker have strict checks. The UI still allows implicit types for dynamic DOM and library callbacks. `npm test` and `npm run test:e2e` rebuild the site automatically. Run `npm run build` first if invoking Jest or Playwright directly.

| File | Responsibility |
| --- | --- |
| `index.html` | Page structure, forms and script loading |
| `src/ts/utilities.ts` | Formatting, tax settings and shared helpers |
| `src/ts/forecast.ts` | Interest conversion, investment growth, loan schedules and compound calculator maths, independent of the DOM |
| `src/ts/models.d.ts` | Shared records and financial types |
| `src/ts/calculations/`, `src/ts/snapshots/` | Portfolio projections, deposits, tax and saved comparisons |
| `src/ts/services/` | Storage, profile switching, import review and updates |
| `src/ts/services/profiles/` | Defaults, normalisation, local migrations and active profile state |
| `src/ts/services/backup/` | Backup validation, parsing, serialisation, review plans and recovery |
| `src/ts/forecast/` | Forecast inputs, results, goal calculations and refresh coordination |
| `src/ts/charts/forecast.ts`, `src/ts/charts/forecast/` | Chart rendering, controls and goal markers |
| `src/ts/ui/forecast/` | Point details, milestones and inflation cards |
| `src/ts/ui/`, `src/ts/charts/` | Navigation, tables and charts |
| `src/ts/ui/forms.ts`, `src/ts/ui/forms/` | Form ID registry and feature-specific submit handlers |
| `src/ts/actions/refresh.ts` | Save financial changes and refresh affected views. Sorting and filtering call table renderers directly. |
| `src/ts/snapshots/matching.ts` | Capture balances at a single instant and match holdings across snapshots using stable IDs and legacy names. |
| `src/ts/actions/dispatch.ts`, `src/ts/actions/` | Delegated button actions and feature-specific event listeners |
| `src/ts/state.ts`, `src/ts/bootstrap.ts` | Shared state and application startup |
| `src/worker/service-worker.ts` | Offline cache and update messages. The build reads the release version from `assets/version.json`. |
| `src/styles.css` | Editable Tailwind styles |
| `assets/` | Generated CSS, icons and release data |
| `tests/unit/forecast.test.js` | Independent checks against financial formulas |

### Profiles and projections

Add profile settings to the shared Profile type, defaults and normaliser. Keep local legacy conversions in migrations and backup-specific conversions in the backup service. The profile store applies and saves the active fields. Test both a profile switch and a backup round trip.

Use `buildForecastScenarios` for independent calculations. Only the forecast controller publishes the full goal projection. Fixed chart ranges, snapshot calculations and passive-income forecasts have different horizons or inputs and must not replace that result.

### Adding a form or action

Register a form ID in `formHandlers` or a button's `data-action` in `setupActionDispatch`. Put the handler with its feature and keep reusable maths in `src/ts/calculations/`. Bootstrap calls each setup function once. Delegated actions also work for buttons rendered after startup.

### Forecast assumptions

- **Investments.** Enter an effective annual return. For annual growth `R` in decimal form after estimated tax and fees, the monthly factor is `(1 + R)^(1/12)`. A £10,000 investment at 12% grows to £11,200 after 12 months without payments. The estimate holds the opening effective tax rate constant. It allocates annual allowances to current holdings first, then shares any unused amount among future holdings in start-date order. Holdings starting together share it proportionally. A zero opening balance uses the marginal rate if no allowance remains. The model does not recalculate tax bands or allowances as balances change.
- **Platform fees.** Percentage fees reduce the annual return even on accounts that start empty. The cash cap limits the reduction in year-end value. At a constant 12% return before fees, £10,000 with a 2% fee capped at £50 grows to £11,150 after one year and £12,438 after two. Each month uses the cheaper of the percentage fee and an equivalent fixed charge. With annual pre-fee growth `r`, monthly growth `i` and cap `C`, this charge is `C × i / r`, or `C / 12` at zero growth. This models the effect on the balance, not a provider’s billing dates.
- **Future Portfolio.** The table and chart use the last forecast point on or before the selected date. Net worth includes debt, cumulative cash and one-off events. The doughnut and allocation percentages use only positive balances.
- **Snapshots.** History and allocation comparisons use assets. Each snapshot rebuilds the forecast at capture. Forecast Progress Check starts from captured net worth and estimates only the investment growth between points in proportion to calendar days. Deposits, repayments, interest on loans and one-off events enter at their saved forecast points. Older snapshots use the most recent saved point because their totals do not separate growth from cash movements. After the final forecast day the app shows the closing date and amount without calculating a current shortfall.
- **Timing.** Month zero represents the opening of the current month using the supplied current balances. The chart models whole months without prorating the first month. Growth precedes deposits. A quarterly saving plan starting in January pays at the end of March, June, September and December. Events apply at the first chart point on or after their date. Asset events participate in later growth. Portfolio events are cash adjustments based on the portfolio at the event.
- **Cash.** With income entered, uninvested cash accumulates without interest after expenses, included deposits and debt payments. Mark contributions from outside take-home pay as excluded. Remove duplicate expenses for loan payments or savings. Without income, deposits and repayments are assumed to be funded externally. The cash-flow card shows monthly averages, while the forecast uses scheduled payments. The stress test projects the selected investments only.
- **Loans.** Nominal annual interest is divided by 12. Interest accrues before each scheduled repayment, capped at the outstanding debt. This is a monthly model and excludes daily lender calculations.
- **Compound calculator.** The nominal rate and chosen compounding interval determine the equivalent monthly rate `i = (1 + r/m)^(m/12) - 1`, where `m` is the number of interest periods per year. Payments stay monthly. After `n` months, principal `P` and month-end payments `C` give `P(1+i)^n + C((1+i)^n - 1)/i`, or `P + nC` at zero interest.

For a spreadsheet cross-check, compare the investment example with `FV((1+12%)^(1/12)-1,12,0,-10000,0)`. See [effective annual rates](https://support.microsoft.com/en-us/excel/functions/effect-function) and [future value with end-of-period payments](https://support.microsoft.com/en-us/excel/functions/fv-function).

### Calculator assumptions and checks

- **Take-home pay.** The model estimates annual income tax for employees paid monthly in England, Wales and Northern Ireland. It uses the taxable bands after deducting the allowance. For example, £110,000 with standard code 1257L, no pension and no other income gives a £7,570 allowance. Tax is £37,700 at 20% plus £64,730 at 40%, totalling £33,432.
- **Pensions.** Enter the gross yearly contribution. Salary sacrifice reduces pay before deductions. Relief at source reduces adjusted net income and extends the taxable bands. The estimate assumes any extra relief is claimed. Bespoke numeric tax codes use their stated allowance. Avoid including the same relief in both a tax code and a contribution. Pension limits and eligibility are outside the model.
- **Pay periods.** Class 1 category A National Insurance and one selected student loan plan use monthly thresholds. A bonus affects one month's deductions. The annual income tax difference is shown in that month for comparison. Actual cumulative PAYE can differ. 2027/28 onwards are scenarios using 2026/27 parameters.
- **Investment income.** The selected band supplies a single marginal rate for the 2026/27 estimate. It does not test band crossings, the savings starting rate or disposal timing. Existing `income` assets still use the savings allowance. Reclassify taxable rental profit as `rental-profit` after deducting applicable expenses and allowances.
- **Stress tests.** Each selected asset has a 30% chance of one shock per twelve forecast months, scaled for shorter periods. The median is taken over successful runs. These are illustrative scenarios, not calibrated predictions of market probabilities.

Reference figures come from HMRC's [2025/26](https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026) and [2026/27](https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027) employer tables, [tax codes](https://www.gov.uk/tax-codes/what-your-tax-code-means), [adjusted net income](https://www.gov.uk/guidance/adjusted-net-income), [pension relief](https://www.gov.uk/tax-on-your-private-pension/pension-tax-relief), [student loan rounding](https://www.gov.uk/hmrc-internal-manuals/collection-of-student-loans-manual/cslm10112), [dividends](https://www.gov.uk/tax-on-dividends), [capital gains](https://www.gov.uk/capital-gains-tax/rates) and [rental profits](https://www.gov.uk/renting-out-a-property/paying-tax).

### App Versioning

- The Settings page shows the current app version so users can reference it when sharing feedback.
- To avoid merge conflicts when multiple pull requests are open, version numbers and dates in `CHANGELOG.md` and `assets/changelog.json` should be represented with `[NEXT_VERSION]` and `[NEXT_DATE]` placeholders in PRs.
- The Pages deployment workflow (`.github/workflows/static.yml`) runs on pushes to `main`. It automatically computes the next version, replaces placeholders in changelogs, updates the version metadata and creates the corresponding release tag. It then builds the icons, compiles the app and runs Jest before uploading the site. The worker gets its version from `assets/version.json` during compilation. It also prunes older releases to keep only the five most recent.
- The service worker cache is stamped with the release version so clients automatically pick up the newest assets without needing to clear site data.

### Testing

Both suites live under `tests/`.

- `tests/unit/` contains Jest tests and the compile-only TypeScript checks in `contracts.ts`, which run during `npm run typecheck`.
- `tests/e2e/` contains Playwright browser tests and their shared helpers.

**Run unit tests (Jest):**

```bash
npm run test
```

**Run E2E tests (Playwright):**

```bash
# First-time setup (or after Playwright upgrades): install browser binaries
npx playwright install

# Optional on fresh Linux machines when system deps are missing
# npx playwright install --with-deps

# This will start a local server and run the Playwright test suite
npm run test:e2e

# This will launch the Playwright UI so you can visually inspect the outcomes of your tests
npx playwright test --ui
```

If you see `NO_COLOR`/`FORCE_COLOR` warnings in test output, run tests with color forcing disabled:

```bash
FORCE_COLOR=0 npm run test:e2e
```

### Rebuilding CSS

Prerequisite: Node.js 24.15+ (24 LTS) or 26+, with npm 11+.

Install dependencies (first time only):

```bash
npm ci
```

Build once:

```bash
npm run build:css
```

Watch for changes during development:

```bash
npm run watch:css
```

Notes:

- Edit styles in `src/styles.css` (uses Tailwind v4 directives such as `@import`, `@config`, `@layer`, and `@apply`).
- Do not edit `assets/styles.css` by hand; it is generated.
- If you add new HTML/JS files that include Tailwind classes, update `tailwind.config.js` `content` globs so the classes are included in the build.
