# WealthTrack backup format v1

Use Settings & Data to export selected profiles. Each file is a complete backup of those profiles. Importing defaults to adding copies. You can also update existing profiles or replace all local profiles after review.

## Review and recovery

- **Update existing profiles** matches a versioned backup by profile ID and asset key. Only newer dated balances are preselected. Check undated, older and same-date valuations yourself. You can choose new assets, growth and fees, maturity instructions, contributions, new income months and new snapshots separately. Matching names with different IDs indicate separate assets. Renames, local-only records, existing snapshots, other financial inputs and settings stay unchanged.
- The review shows net worth today using each profile’s assets and outstanding debts. The selected result reflects only the changes you tick. A backup date is not a valuation date.
- **Replace all** removes all local profiles and restores just the selected profiles. Use add or replace for older backups without stable IDs.
- Before an update or replacement, WealthTrack keeps one previous copy of all profiles, the active selection and font in browser storage on this device. This local copy is unencrypted even when the import file has a password. If it cannot be saved the import stops. In **Settings & Data → Import Data**, undo restores the full copy and discards subsequent edits. Removing the recovery point leaves current data alone. Export separately before clearing browser data or resetting the app.

## Validate locally

From the repository root with dependencies installed, run:

```sh
npm run validate:backup -- examples/financial-import.json
```

Replace the example path with a local path to an unencrypted backup. The command checks the [draft-07 schema](../schemas/financial-data-v1.schema.json), unique profile IDs, the active profile and unique asset keys within each profile. It exits with code 1 on failure. It does not upload data, verify balances or assess forecast assumptions. Keep private files outside the repository.

The [example](../examples/financial-import.json) uses synthetic data. Password-protected backups use the same JSON inside the existing encrypted file. Use WealthTrack to open those files. The command accepts plain JSON only.

## Reading the data

- Use the integer `schemaVersion` for compatibility. The application release `appVersion` changes independently. The app still accepts older unversioned backups and rejects unsupported versions.
- `exportedAt` is the UTC time of export. Currency is GBP and amounts are in pounds except for fields named `pence`. Percentage fields use percentage points, so 4 means 4%.
- `activeProfileId` references a selected profile. Match assets by profile ID and `assetKey` (UUID). Renaming an asset preserves its key. Adding a profile as a copy can change its profile ID. Existing internal references based on `dateAdded` still work.
- Set `payoutAtMaturity` to the local payment date (YYYY-MM-DD) for returns paid at maturity. It controls payment timing in Estimated Passive Income independently of the rate guarantee and deposit schedule. A missing field preserves existing settings on update. Explicit `null` offers to remove the date.
- An optional asset `guarantee` such as `{"rate":5,"until":"2028-12-31"}` fixes the annual percentage rate through the specified local calendar date. Use a non-negative number. Set `guarantee.cash` to true to move to cash at expiry or false to use `lowGrowth`, `return` and `highGrowth` afterwards. When updating an existing profile, omitting the field leaves the term alone. Explicit `null` offers to remove it. Rate changes and removals require selection in the review.
- For a dated guarantee, set `cash` to true and optionally set `balanceTo` to another ongoing asset’s key. The forecast transfers proceeds once at the first projection point after expiry. Without a destination, proceeds stay in cash. To reinvest in place, set `cash` to false and choose the post-term growth rates.
- Omit `guarantee.depositTo` to keep the original schedule, use `"stop"` to end contributions at expiry or specify an ongoing asset’s key to redirect deposits. Redirection continues the original amount and frequency beyond the deposit limit. Include both accounts when modelling transfers. These instructions never move money or change recorded balances.
- A liability’s optional `rateEnd` is a local date for reminders only. It leaves the repayment calculation unchanged.
- A profile’s optional `incomeMonths` stores gross estimates and payments in integer pence by calendar month. The first payment saves the estimates and account names for that month. Each payment references a saved estimate by asset key. A month can survive an account deletion. Updating a profile can add missing months and keeps existing months intact.
- For an open-ended guarantee, use `{"rate":4.5,"until":null}`. The rate applies indefinitely across all scenarios. Omit maturity options. Setting the entire `guarantee` to `null` removes it instead.
- Set `guarantee.scheduled` to true to recalculate the end date when editing a finite deposit schedule. The form counts all periods from the original start date and uses the day before the term anniversary. Always include `until` for forecasts. An omitted or false flag keeps the saved date manual.
- New snapshots include asset keys. Older snapshots may lack them. Do not assume two assets with the same name are identical.
- `valuationDate` is the local calendar date when the balance was entered or changed, or a supplied valuation date. It is null when unknown. An edit to a name or growth assumption does not refresh it.
- `dataSource` describes the balance. Manual entry sets `manual`. Legacy file imports default to `imported`. Existing local balances without provenance use `unknown`. Restoring a versioned backup preserves its source.
- Preserve additional fields when exchanging profiles. The schema allows app-specific preferences and historical records. It checks the structure of those collections without validating every nested setting or forecast point.
