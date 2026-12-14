"""Run with python3 -m unittest -v from the project root."""
import csv
import io
import unittest
from pathlib import Path

from clean_sales import reconcile

ROOT = Path(__file__).parent
HEADER = "order_id,date,city,amount,customer\n"


class OrderChecks(unittest.TestCase):
    def test_example_and_repeatability(self):
        sample = (ROOT / "example.csv").read_text(encoding="utf-8")
        output = reconcile(sample)
        self.assertEqual(output, reconcile(sample))
        for name, value in zip(("cleaned-sales.csv", "changelog.md"), output):
            self.assertEqual((ROOT / "example-result" / name).read_bytes(), value.encode())
        self.assertEqual(reconcile(output[0])[0], output[0])

    def test_quoted_fields_and_precision(self):
        text, _ = reconcile(HEADER + '0001,2024/2/29,osaka,"¥91,234,567,890,123,456.9","Lee, Jo"\n')
        info = list(csv.DictReader(io.StringIO(text)))[0]
        self.assertEqual(list(info.values()), ["0001", "2024-02-29", "Osaka", "91234567890123456.90", "Lee, Jo"])

    def test_duplicates_and_conflicts(self):
        text, log = reconcile(HEADER + "A,2026/12/1,OSAKA,10,Lee\nA,12-1-2026,Osaka,10.00,Lee\nA,2026-12-01,Osaka,11,Lee\n")
        self.assertIn("Source 3 duplicates source 2", log)
        self.assertIn("Review sources 2, 4", log)
        self.assertIn("2 retained records need review", log)
        self.assertEqual([row["amount"] for row in csv.DictReader(io.StringIO(text))], ["10.00", "11.00"])

    def test_zero_missing_and_refund(self):
        text, log = reconcile("\ufeffamount,order_id,date,customer,city\r\n,001,2026-12-12,,Kyoto\r\n-0,002,2026-12-12,Kai,Tokyo\r\n-9.9,003,2026-12-12,Kai,Tokyo\r\n")
        self.assertEqual([row["amount"] for row in csv.DictReader(io.StringIO(text))], ["", "0.00", "-9.90"])
        self.assertIn("amount, customer", log)

    def test_invalid_data_fails_closed(self):
        for example in (
            "1,2026-02-29,Nara,10,Rui", "1,7/8/2026,Nara,10,Rui", "1,2026-12-11,Nara,10.009,Rui",
            '1,2026-12-11,Nara,"1,00",Rui', "1,2026-12-11,Nara,10,=1+1",
            "1,2026-12-11,Nara,$1,Rui\n2,2026-12-11,Nara,¥2,Rui",
            "1,2026-12-11,Nara,10", "1,2026-12-11,Nara,12,Sam,extra",
            ",2026-12-11,Nara,10,Lee", '1,2026-12-11,Nara,10,"Lee',
        ):
            with self.subTest(example=example), self.assertRaises((ValueError, csv.Error)):
                reconcile(HEADER + example)

    def test_header_validation(self):
        for text in ("", "order_id,order_id,city,amount,customer", HEADER.strip() + ",other"):
            with self.assertRaises(ValueError):
                reconcile(text)
