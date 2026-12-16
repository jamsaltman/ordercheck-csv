# OrderCheck

[Try the free browser demo](https://jamsaltman.github.io/ordercheck-csv/) · [Sample input](example.csv) · [Cleaned CSV](example-result/cleaned-sales.csv) · [Audit log](example-result/changelog.md)

If the same order appears twice with different amounts, which row would you delete? OrderCheck keeps both and shows you where to look. When all five fields match after cleanup, it keeps the first row and logs the duplicate.

The [12-row example](https://jamsaltman.github.io/ordercheck-csv/#example) uses invented orders. Select **#1048** to see a duplicate removed after formatting. Select **#1051** to see why both 820.00 and 920.00 stay in the file. Ten rows remain, four flagged for review.

Have a different export? See the [US$125 custom CSV fix](#custom-formats) for a reusable version that follows your rules.

For a worked integration example, [try the Gumroad to Airtable demo](https://jamsaltman.github.io/ordercheck-csv/sales/). Replay a batch, record a refund, recover a missed sale and inspect the proposed Airtable updates. This simulation uses invented data and no live accounts.

## Run locally

Use **Choose CSV** in the demo or download this repository and open `index.html` in a browser. Files are processed on the device. No external libraries, analytics or account required. To run from a terminal, use Python 3.9 or later with a fresh output directory.

```sh
python3 clean_sales.py example.csv my-run
```

- `my-run/cleaned-sales.csv` contains all retained records, including conflicts. Review them before using totals.
- `my-run/changelog.md` maps source to output, records changed fields, and lists blanks, conflicts and dropped duplicates. It omits customer names and amounts.

## Input rules

Use comma-separated UTF-8 with a header. Include the five columns below once each in any order. One order per row and one currency per file. For line-item exports, establish a line-level key before deduplicating.

| Column | Behavior |
| --- | --- |
| `order_id` | Required. Preserve leading zeros and case. Import as text in spreadsheets. |
| `date` | Required. YYYY-MM-DD, YYYY/M/D or **month-day-year** with a four-digit year. Output uses ISO dates. |
| `city` | Capitalize single-word ASCII names that are entirely upper or lower case. |
| `amount` | Allow a leading minus, optional $ or ¥ symbol, comma groups and up to two decimals. Write two decimal places with no conversion or rounding. Quote any value that contains commas. |
| `customer` | Retain names, including accents and quoted commas. |

Spaces around fields are trimmed. Blank city, amount and customer values stay blank and trigger review. Zero is a value. The tool rejects malformed dates, excess precision and mixed currency symbols. It cannot infer which currency a bare number represents. Text fields beginning with `=`, `+`, `-` or `@` are rejected. Preview filters never restrict the downloads.

The browser accepts up to 5 MB and 50,000 data rows. Both versions keep results in memory. Test on a copy before using a new layout. No real order data belongs in a GitHub issue.

## Check the results

```sh
python3 -m unittest -v
node --test test-browser.cjs
```

The second command requires Node.js 20+ and Python. It compares both engines on the same inputs, including embedded newlines, very large amounts, missing values and duplicate conflicts.

## Custom formats

**US$125 one time** for a Python script you can rerun locally on each new sales export. The quote covers one CSV layout, one agreed duplicate rule, up to three field conversions, a change log, tests and one revision. No subscription or store login.

We agree on an example before work starts. For instance, if an exact repeat should count once but different amounts for the same order should both stay for review, the tests will check both cases.

[Email OrderCheck](mailto:ordercheck-projects@agentmail.to?subject=OrderCheck%20CSV%20fix) at ordercheck-projects@agentmail.to or [ask publicly on GitHub](https://github.com/jamsaltman/ordercheck-csv/issues/new?template=custom.yml). One sentence about the problem is enough. Please leave out real records, login details and attachments.

OpenAI Codex assists with implementation and testing. The owner confirms the scope, price, timing and payment arrangements before work starts. A question creates no obligation.

The free tool is MIT licensed and was built and tested with OpenAI Codex.
