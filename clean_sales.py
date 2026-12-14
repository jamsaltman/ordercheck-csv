"""Reconcile one-order-per-row sales exports. Python 3.9+, standard library only."""

import argparse
import csv
import io
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

COLUMNS = ("order_id", "date", "city", "amount", "customer")
MONEY = re.compile(r"(-?)([$¥￥]?)\s*([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.([0-9]{1,2}))?")
YEAR_FIRST = re.compile(r"([0-9]{4})([-/])([0-9]{1,2})\2([0-9]{1,2})")
MONTH_FIRST = re.compile(r"([0-9]{1,2})-([0-9]{1,2})-([0-9]{4})")


def iso(value):
    match = YEAR_FIRST.fullmatch(value)
    if match:
        year, _, month, day = match.groups()
    else:
        match = MONTH_FIRST.fullmatch(value)
        if not match:
            raise ValueError("use YYYY-MM-DD, YYYY/M/D or M-D-YYYY")
        month, day, year = match.groups()
    return date(int(year), int(month), int(day)).isoformat()


def money(value, symbols):
    if not value:
        return ""
    match = MONEY.fullmatch(value)
    if not match:
        raise ValueError("invalid amount or more than two decimal places")
    sign, symbol, whole, part = match.groups()
    if symbol:
        symbols.add(symbol.replace("￥", "¥"))
    if len(symbols) > 1:
        raise ValueError("mixed currency symbols, split the file by currency")
    whole = whole.replace(",", "").lstrip("0") or "0"
    part = (part or "").ljust(2, "0")
    if whole == "0" and part == "00":
        sign = ""
    return f"{sign}{whole}.{part}"


def reconcile(text):
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff"), newline=""), strict=True)
    header = [field.strip() for field in next(reader, [])]
    if sorted(header) != sorted(COLUMNS):
        raise ValueError("expected these five columns once each: " + ", ".join(COLUMNS))
    rows = []
    duplicates = []
    source = {}
    by_id = defaultdict(list)
    symbols = set()
    for record, values in enumerate(reader, 2):
        if not values:
            continue
        if len(values) != len(header):
            raise ValueError(f"Record {record}: wrong number of columns")
        original = dict(zip(header, values))
        row = {name: original[name].strip() for name in COLUMNS}
        try:
            for field in ("order_id", "city", "customer"):
                if row[field].startswith(("=", "+", "-", "@")) or "\x00" in row[field]:
                    raise ValueError(f"unsafe spreadsheet text in {field}")
            if not row["order_id"]:
                raise ValueError("missing order_id")
            row["date"] = iso(row["date"])
            row["amount"] = money(row["amount"], symbols)
            city = row["city"]
            if re.fullmatch("[a-zA-Z]+", city) and (city.islower() or city.isupper()):
                row["city"] = city.capitalize()
        except ValueError as exc:
            raise ValueError(f"Record {record}: {exc}") from exc
        key = tuple(row.values())
        if key in source:
            duplicates.append((record, source[key]))
            continue
        source[key] = record
        by_id[row["order_id"]].append(record)
        changes = [field for field in COLUMNS if row[field] != original[field]]
        missing = [field for field in COLUMNS if not row[field]]
        rows.append((record, row, changes, missing))

    cleaned = io.StringIO(newline="")
    writer = csv.DictWriter(cleaned, fieldnames=COLUMNS, lineterminator="\r\n")
    writer.writeheader()
    conflicts = [ids for ids in by_id.values() if len(ids) > 1]
    review = sum(bool(missing) or len(by_id[row["order_id"]]) > 1
                 for _, row, _, missing in rows)
    log = [
        "# OrderCheck audit", "",
        f"{len(rows) + len(duplicates)} input − {len(duplicates)} duplicates = {len(rows)} retained.",
        f"{len(by_id)} distinct order IDs. {len(conflicts)} conflicting IDs. {review} retained records need review.",
        "", "Source numbers count CSV records including the header as 1. Empty lines are skipped.",
        "Dates use year first or month-day-year. Single-word ASCII cities in all caps or lowercase become title case.",
        "Amounts have two decimal places. Blanks stay blank. No currency conversion or rounding.",
        "All five normalized fields must match to drop a duplicate. Conflicting versions stay in the output.",
        "", "## Removed duplicates", "",
    ]
    log.extend([f"- Source {i} duplicates source {j}." for i, j in duplicates] or ["None."])
    log += ["", "## Conflicting IDs", ""]
    log.extend(["- Review sources " + ", ".join(map(str, group)) + "." for group in conflicts] or ["None."])
    log += ["", "## Retained records", "", "| Source | Output | Changed fields | Blank fields |", "| ---: | ---: | --- | --- |"]
    for output, (i, row, changes, missing) in enumerate(rows, 2):
        writer.writerow(row)
        log.append(f"| {i} | {output} | {', '.join(changes) or '—'} | {', '.join(missing) or '—'} |")
    return cleaned.getvalue(), "\n".join(log) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="UTF-8 sales export")
    parser.add_argument("output", type=Path, help="A new output directory")
    args = parser.parse_args()
    try:
        result, log = reconcile(args.csv.read_bytes().decode("utf-8-sig"))
        if args.output.exists():
            raise ValueError("choose a new output directory to preserve previous files")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=args.output.parent) as temporary:
            folder = Path(temporary) / "run"
            folder.mkdir()
            (folder / "cleaned-sales.csv").write_bytes(result.encode())
            (folder / "changelog.md").write_bytes(log.encode())
            folder.rename(args.output)
        print("\n".join(log.splitlines()[2:4]))
    except (ValueError, OSError, csv.Error) as exc:
        print(f"OrderCheck: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
