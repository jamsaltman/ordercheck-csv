# OrderCheck audit

12 input − 2 duplicates = 10 retained.
9 distinct order IDs. 1 conflicting IDs. 4 retained records need review.

Source numbers count CSV records including the header as 1. Empty lines are skipped.
Dates use year first or month-day-year. Single-word ASCII cities in all caps or lowercase become title case.
Amounts have two decimal places. Blanks stay blank. No currency conversion or rounding.
All five normalized fields must match to drop a duplicate. Conflicting versions stay in the output.

## Removed duplicates

- Source 5 duplicates source 2.
- Source 13 duplicates source 12.

## Conflicting IDs

- Review sources 6, 7.

## Retained records

| Source | Output | Changed fields | Blank fields |
| ---: | ---: | --- | --- |
| 2 | 2 | date, city, amount | — |
| 3 | 3 | date, amount | — |
| 4 | 4 | — | amount |
| 6 | 5 | date | — |
| 7 | 6 | date | — |
| 8 | 7 | — | — |
| 9 | 8 | city, amount | customer |
| 10 | 9 | date, city, amount | — |
| 11 | 10 | date | — |
| 12 | 11 | — | — |
