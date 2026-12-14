# Chit â€” restaurant bill splitter

Split a restaurant bill by the items and portions each person had. **[Use Chit](https://andrew-chan-24.github.io/bill-splitter/)** â€” no account or installation required.

Chit gives you an editable receipt, per-item portion assignments, a live unassigned balance, and a per-person total to share with your group. Amounts are shown in USD.

## Use the app

The first screen contains an example dinner, clearly labeled as sample data. Select **New split** to start with a blank bill.

1. Add everyone who will share the bill.
2. Upload a receipt image or add receipt items manually. Check the item names, quantities, and amounts; you can edit or remove any line.
3. Assign each item's portions to one person, split them equally, or enter custom fractional portions. The balance shows what remains unassigned.
4. Optionally enter a shared discount and service charge as a dollar amount or percentage. Both are divided evenly among the diners.
5. Once every portion is assigned, use **Share split** to open your device's share sheet, or **Copy results** to copy the breakdown.

## Receipt recognition and privacy

Receipt photos are processed in your browser and are not uploaded to an OCR service. Chit uses English-language OCR and tries to crop the paper and improve contrast before reading it. The OCR worker and English language data may need to download the first time you recognize a receipt, so an internet connection may be needed.

Recognition is best-effort and can misread or miss lines, quantities, prices, or service charges. Review and correct every result before sharing; you can always enter the receipt manually. Image uploads are limited to 12 MiB. The current split is held in the page and is not saved between visits, so copy or share your results before closing or refreshing the app.

## Run locally

Requires Node.js and npm.

```sh
npm ci
npm run dev
```

Run the unit tests with `npm test`. Create a type-checked production build with `npm run build`; the output is written to `dist/`.

## Deployment

GitHub Pages deploys through the **Deploy to GitHub Pages** Actions workflow. It runs on pushes to `main` or `andrew-chan-24-restaurant-bill-splitter`, and can also be started manually from the Actions tab. The workflow installs dependencies, runs the tests, builds the site, and deploys `dist/`. The build is configured for the repository path `/bill-splitter/`.

For Pages deployment, set the repository's Pages source to **GitHub Actions**. The published site is <https://andrew-chan-24.github.io/bill-splitter/>.
