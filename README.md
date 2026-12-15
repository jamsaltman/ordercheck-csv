# OrderCheck

[Try the free browser demo](https://jamsaltman.github.io/ordercheck-csv/) · [Sample input](example.csv) · [Cleaned CSV](example-result/cleaned-sales.csv) · [Audit log](example-result/changelog.md)

If the same order appears twice with different amounts, which row would you delete? OrderCheck keeps both and shows you where to look. When all five fields match after cleanup, it keeps the first row and logs the duplicate.

The sample contains 12 invented entries. Two duplicate rows drop out. Four of the ten remaining rows need a look, including both versions of order #1051. Filter **Needs review** and search for **1051** to see the difference.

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

[Request a US$125 adaptation](https://github.com/jamsaltman/ordercheck-csv/issues/new?template=custom.yml) if your export has different columns or duplicate rules. The scope covers one CSV layout, one duplicate rule and up to three field conversions, delivered as a reusable Python script with an example, audit log, regression tests and one revision. Share only a header and invented records. Scope, timing and payment are confirmed separately before any work starts.

Created and tested with OpenAI Codex. Custom work is AI-assisted. MIT licensed.
