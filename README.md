# MoneyTrail UK

MoneyTrail UK is a local-first organiser for UK source-of-funds and compliance packs. It turns messy bank CSV exports and scattered PDFs into a dated money trail, with personal funds, company or agent funds, loans, and internal transfers kept apart, then exports a zip a bank, broker, conveyancer, or accountant can read.

Copyright (C) Bestprice4u247 Ltd. SPDX-License-Identifier: AGPL-3.0-only.

## Why it stays on your device

Source-of-funds files are sensitive. MoneyTrail UK runs entirely in your browser. Statements, screenshots, and notes are not uploaded, and there is no account, database, or paid API behind the app. The working pack is saved in this browser, on this device. Export a zip when you want a copy you can file or send yourself.

## Quick start

```bash
npm install
npm run dev
```

Open the address Vite prints. For a production build:

```bash
npm run build
npm run preview
```

Run the tests with `npm test`.

## Features

- Generic CSV column mapper, plus one-click presets for Starling, Monzo, Barclays, Lloyds, NatWest, HSBC, Revolut, and Wise.
- UK dates (`DD/MM/YYYY` and `YYYY-MM-DD`), pound signs, thousands separators, and separate money-in / money-out columns.
- A chronological money trail with Personal funds, Company / agent funds, Loan, Internal transfer, and Unassigned, plus notes, source labels, filters, and running totals.
- Evidence files in numbered categories: `01-bank-statements`, `02-invoices`, `03-loans`, `04-correspondence`, and `05-other`, linked to individual entries.
- Automatic flags for large credits or transfers with no evidence, unassigned entries, statement gaps inside each source account, and transfer-like entries with no note and no file. Thresholds are adjustable. Pack readiness shows open flags against resolved ones.
- A client-side zip (`jszip`) with numbered evidence folders, `reconciled-ledger.csv`, and a print-ready `cover-summary.md` / `cover-summary.html`. The app also has **Print / Save PDF Summary**.

## Fictional example

**Load fictional example** opens the Oakbridge Widgets Ltd demonstration. Every person, firm, and figure in it is made up. Use it to try import, flags, and export. Do not send it to a bank. Clear the pack before you import real statements.

## Licence

MoneyTrail UK is free software under the GNU Affero General Public License, version 3 only. The full text is in [LICENSE](LICENSE). Copyright (C) Bestprice4u247 Ltd.

## Guided packs

Want guided templates, cover letters and step-by-step UK bank-closure or account-freeze help without self-hosting? See the £39 DIY packs at [money4u247.co.uk](https://money4u247.co.uk).
