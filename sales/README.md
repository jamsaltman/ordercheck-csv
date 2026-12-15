# Gumroad to Airtable sales demo

[Run the interactive sample](https://jamsaltman.github.io/ordercheck-csv/sales/) or open `index.html` locally. All sales are invented. The demo uses no accounts, network requests for data or customer information.

## What to check

1. The first pass reads two overlapping pages. One test purchase and one duplicate are ignored. Two purchases by the same customer remain separate.
2. Replay the sync. There should be no new rows. Expand the request panel to see that nothing would be sent.
3. Refund S-1001. The request targets that sale ID, keeps the original gross price and clears the contact flag.
4. Recover the missed sale. The table now has four rows. Download the CSV and check that each ID occurs once.

```sh
node --test sales/test.cjs
```

## Design and limits

The script reads a simulated [Gumroad sales list](https://gumroad.com/api#sales), using the [published pagination and field names](https://github.com/antiwork/gumroad/blob/main/app/javascript/components/ApiDocumentation/Endpoints/Sales.tsx). It uses the original USD price in cents. The buyer's local-currency total and the seller's net proceeds are separate concepts. See the [field definitions](https://github.com/antiwork/gumroad/blob/main/app/javascript/components/ApiDocumentation/responseFieldDefinitions.ts).

Only selected fields are sent to the simulated table. The plan uses [Airtable's update-multiple-records format](https://airtable.com/developers/web/api/update-multiple-records) with the text field `Sale ID` as its match key and up to ten rows per batch. The preview shows the proposed PATCH body. In production, flag duplicate destination keys before writing and preserve manual columns. Use a single scheduled writer, follow pagination, defer on rate limits and reconcile against the source again after interruptions. A complete scan is appropriate for a small store. A larger store may require incremental updates with periodic full checks.

This demo is a local model of the transformation and write plan. It does not connect to real accounts, deploy a scheduler, change a production table or send marketing messages. The live handoff should always be checked against a controlled purchase in a separate test table.

Built and tested with OpenAI Codex.
