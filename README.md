# Software Value Plan

A 100-day plan for the software spend of a company a private equity fund has just bought. It ties last year's spend to the ledger, splits each saving into eliminate, right-size and reprice, times each one to its notice date, values only signed savings at the fund's multiple, and checks invoices until each saving shows up in the P&L. It ends in a one-page brief for the CFO and the operating partner.

Live: https://connorfray.github.io/software-value-plan/

![The one-page brief](docs/brief.png)

Invented demo data: Larkfield Group, Corrowind Capital Partners and every figure are fictional. Nothing you type leaves your browser. Dates move with today; add ?asof=2026-12-21 to the address to match the screenshots.

Specified and directed by Connor Fray. Code written by Claude Code.

## Savings that survive a quality-of-earnings review

1. The baseline is the twelve months before close, booked by service period and tied to AP to the cent.
2. Changes already in effect at close are bridged per contract, each with a reason.
3. Each saving is split in a fixed order: eliminate, then right-size at today's price, then reprice.
4. Only contracted and realized savings carry the multiple.
5. One-time credits, negotiation performance and cost avoidance sit below the line and are never multiplied.
6. Each saving is timed from its notice date, with in-year value kept apart from run-rate.
7. A saving counts as realized only when invoices show the new price.

## What you see

- **Brief:** the one page for the CFO and the operating partner: spend, run-rate, savings and their value, what to act on next, what is committed through exit, and up to three flags. It prints on one US Letter or A4 page.
- **Plan:** every saving by stage, with the bridge for each case, the math behind each row and the list of issues.
- **Negotiations:** the top three vendors to negotiate, each with its own page: the price ladder, walk-away, leverage, the checks on the quote, what to give and get, and the timeline back from the notice date.
- **Spend:** the AP tie to the cent, the change from LTM to run-rate at close, spend by vendor and the AP lines behind each vendor, with the AP export and the contracts as CSV files.
- **Renewals:** what is committed through exit, every renewal decision before exit, and what can change when.
- **Method:** the twenty rules behind every figure, each with a worked example and its test, a glossary and the fund inputs.

<img src="docs/phone.png" alt="The brief on a phone" width="375">

![The Tessaly negotiation page](docs/tessaly.png)

## How it works

- **The engine** in src/engine is plain TypeScript. Pure functions take the AP export, the contracts and the plan items, and return every figure. Each page renders a pure view model with createElement and textContent only.
- **The demo data** in src/demo is invented and generated when the page loads, from dates written relative to today, so the plan always reads as current. Card spend comes from a seeded generator, so every load shows the same figures.
- **The tests** pin every figure. Vitest checks the golden values at Thu, Dec 17, 2026, each rule of the method in its own file, the brief's exact sentences, CSV round trips, and a sweep of 162 dates where LTM, the savings and every check row hold to the cent. A hygiene test keeps markup writes, network calls and banned words out of the code.
- **The contract math** (notice deadlines, the stay test, discount against list price, true-up exposure) is copied with its tests from an earlier project, function bodies unchanged.
- **No network.** The page loads its own files and nothing else. The built page carries a content security policy with connect-src 'none', and a check after each build confirms it.
- **No server.** GitHub Actions runs the tests on Windows and Ubuntu, then publishes the built files to GitHub Pages.

## Run it locally

```
npm ci
npm run dev
npm test
npm run build
```

The dev server runs at http://localhost:5185/. Add ?asof=2026-12-17 to the address to see the values the tests pin.

## What version 1 does not do

- No price data beyond the labelled input on each negotiation page, which you type yourself.
- No savings rules of thumb: every saving comes from a contract's own terms and the evidence on file.
- No AI-made numbers: every figure is computed by plain code with tests.
- One company only, with no roll-up across a fund's companies.
- Companies valued on EBITDA only. A company valued on revenue (ARR) needs a margin view, which version 1 does not build.
- No file import: the AP export and the contracts are invented demo data.
- The AP export stands in for the general ledger.
- Notice dates move back over weekends but not over holidays.

## Authorship

Specified and directed by Connor Fray, who set the requirements, chose the method and reviewed the result. The code was written by Claude Code, an AI coding tool from Anthropic. No figure on the page comes from an AI model: every number is computed by plain code with tests.

## Credits

- Contract math (src/lib/contract-math): src/math.ts, src/rules.ts and src/deals.ts from github.com/connorfray/sam-ask at commit 7577b07f777f7c6717d387ab520f4d0fa2f1ce28.
- UI helpers (src/lib/ui): h, table and stat from src/main.ts, money from src/format.ts, and svg and niceStep from src/chart.ts, from github.com/connorfray/sam-seat-calculator at commit 3ddb9e0be6cb6b1d21351206681b7feacfa7dd18.
- The company (src/demo/company.ts): a subset of company.json from github.com/connorfray/sam-demo-company at commit 7c5dcdfe5946c4e5d80759ec0b1a150d873fc2b0.

## Disclaimer

A management view for planning, not accounting, legal, investment or quality-of-earnings advice.

## License

MIT, Connor Fray.
