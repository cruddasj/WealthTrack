# WealthTrack backup format v1

Use Settings & Data to export selected profiles. Each file is a complete backup of those profiles. Importing adds copies or replaces all local profiles after review. A partial file will not update individual balances in place.

## Validate locally

From the repository root with dependencies installed, run:

```sh
npm run validate:backup -- examples/financial-import.json
```

Replace the example path with a local path to an unencrypted backup. The command checks the [draft-07 schema](../schemas/financial-data-v1.schema.json), unique profile IDs, the active profile and unique asset keys within each profile. It exits with code 1 on failure. It does not upload data, verify balances or assess forecast assumptions. Keep private files outside the repository.

The [example](../examples/financial-import.json) uses synthetic data. Password-protected backups use the same JSON inside the existing encrypted file. Use WealthTrack to open those files. The command accepts plain JSON only.

## Reading the data

- Use the integer `schemaVersion` for compatibility. The application release `appVersion` changes independently. The app still accepts older unversioned backups and rejects unsupported versions.
- `exportedAt` is the UTC time of export. Currency is GBP and amounts are in pounds. Percentage fields use percentage points, so 4 means 4%.
- `activeProfileId` references a selected profile. Match assets by profile ID and `assetKey` (UUID). Renaming an asset preserves its key. Adding a profile as a copy can change its profile ID. Existing internal references based on `dateAdded` still work.
- New snapshots include asset keys. Older snapshots may lack them. Do not assume two assets with the same name are identical.
- `valuationDate` is the local calendar date when the balance was entered or changed, or a supplied valuation date. It is null when unknown. An edit to a name or growth assumption does not refresh it.
- `dataSource` describes the balance. Manual entry sets `manual`. Legacy file imports default to `imported`. Existing local balances without provenance use `unknown`. Restoring a versioned backup preserves its source.
- Preserve additional fields when exchanging profiles. The schema allows app-specific preferences and historical records. It checks the structure of those collections without validating every nested setting or forecast point.
