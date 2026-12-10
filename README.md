# Chit

Chit helps a dinner group split a restaurant receipt by the items and portions each person had.

## Run locally

```sh
npm install
npm run dev
```

Run the unit tests with `npm test` and create a production build with `npm run build`.

## Receipt recognition

Choose a receipt photo to run English OCR in the browser. The image is not uploaded to an OCR service. The app attempts to crop the paper from its background and improve contrast before recognition. It can also prefill a clearly printed service charge. The OCR worker and language data may be downloaded the first time recognition runs. Results are best-effort: review and edit every name, quantity, amount, and detected charge. If recognition fails, add the receipt lines manually.

## Splitting a bill

Add everyone at the table first, then upload or enter the receipt. Each item shows assigned portions against its receipt quantity; assign it to one person, split it equally among the group, or adjust each person's portion manually. The live balance tracks the value and portions left unassigned. Optional discount and service-charge amounts or percentages are divided evenly among diners. Sharing opens the device's share sheet when available; otherwise use the copy button to send the breakdown to a group chat.

The starter receipt is labeled sample data. Amounts are shown in USD.

## GitHub Pages

The Pages workflow deploys the site on pushes to `main` or the current feature branch, and can also be started manually from the Actions tab. The production build uses the repository path `/bill-splitter/`.

Once GitHub Pages is enabled with **GitHub Actions** as its source, the site is available at <https://andrew-chan-24.github.io/bill-splitter/>.
