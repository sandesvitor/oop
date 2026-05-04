"""
Problem 3 — Report Exporter (S + D, the orthogonal-axes problem)

Domain: Generate analytics from Sale[]. Output can be CSV, JSON, or printed table. The result
must be persisted somewhere — local file, S3 (mock), or stdout.

Rules:
    - Same report data, multiple formats.
    - Same format, multiple destinations.
    - SalesAnalyzer must work without knowing anything about formats or destinations.

SOLID constraints:
    - S — Three responsibilities: (1) compute analytics, (2) format, (3) persist. Three abstractions.
    - D — SalesAnalyzer depends on a Sink interface, never on a FileWriter or S3Uploader.
    - O — Adding XML output OR a new destination must not modify SalesAnalyzer.

Trap to avoid: coupling format to destination (e.g., a CsvFileExporter class). Format and
destination are orthogonal axes — the design must reflect that. With 3 formats × 3 destinations
you get 6 classes (3 + 3), not 9 (3 × 3).

---

- S — Single Responsibility Principle.
- O — Open/Closed Principle.
- L — Liskov Substitution Principle.
- I — Interface Segregation Principle.
- D — Dependency Inversion Principle.
"""

from __future__ import annotations

import json
import os
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from typing import Optional


# ─── Domain ───────────────────────────────────────────────────────────────────

@dataclass
class Sale:
    id: str
    date: datetime
    product: str
    customer: str
    seller: str
    quantity: int
    unit_price: float
    region: str


@dataclass
class SalesReport:
    total_revenue: float
    sales_count: int
    average_sale_value: float
    top_seller: str


class SalesAnalyzer:
    def __init__(self, sales: list[Sale]):
        self._sales = sales

    def compute(self) -> SalesReport:
        # Single-pass aggregation: O(n) time, O(k) space.
        seller_totals: dict[str, float] = {}
        total_revenue = 0.0
        top_seller = ""
        top_total = float("-inf")

        for sale in self._sales:
            revenue = sale.quantity * sale.unit_price
            total_revenue += revenue

            updated = seller_totals.get(sale.seller, 0) + revenue
            seller_totals[sale.seller] = updated
            if updated > top_total:
                top_total = updated
                top_seller = sale.seller

        sales_count = len(self._sales)
        return SalesReport(
            total_revenue=total_revenue,
            sales_count=sales_count,
            average_sale_value=(total_revenue / sales_count) if sales_count else 0,
            top_seller=top_seller,
        )


# ─── Formatters (axis #1) ─────────────────────────────────────────────────────

class Formatter(ABC):
    @abstractmethod
    def format(self, report: SalesReport) -> str: ...


class CSVFormatter(Formatter):
    def format(self, report: SalesReport) -> str:
        return (
            "Total Revenue,Sales Count,Average Sale Value,Top Seller\n"
            f"{report.total_revenue},{report.sales_count},{report.average_sale_value},{report.top_seller}\n"
        )


class JSONFormatter(Formatter):
    def format(self, report: SalesReport) -> str:
        return json.dumps({
            "totalRevenue": report.total_revenue,
            "salesCount": report.sales_count,
            "averageSaleValue": report.average_sale_value,
            "topSeller": report.top_seller,
        }, indent=2)


class TableFormatter(Formatter):
    def format(self, report: SalesReport) -> str:
        return (
            "| Total Revenue | Sales Count | Average Sale Value | Top Seller | \n"
            f"| {report.total_revenue} | {report.sales_count} | {report.average_sale_value} | {report.top_seller} |\n"
        )


# ─── Sinks (axis #2) ──────────────────────────────────────────────────────────

class Sink(ABC):
    @abstractmethod
    def write(self, formatted_report: str) -> None: ...


class StdoutSink(Sink):
    def write(self, formatted_report: str) -> None:
        print(formatted_report)


class FileSink(Sink):
    def __init__(self, output_path: str):
        self._output_path = output_path

    def write(self, formatted_report: str) -> None:
        full_path = os.path.join(os.path.dirname(__file__), self._output_path)
        with open(full_path, "w", encoding="utf-8") as f:
            f.write(formatted_report)
        print(f"Report written to {self._output_path}")


# Layered DIP: S3Sink depends on an S3Client abstraction so the SDK can be mocked.
class S3Client(ABC):
    @abstractmethod
    def upload_to_bucket(self, message: str) -> None: ...


class MockS3Client(S3Client):
    def upload_to_bucket(self, message: str) -> None:
        file_name = f"{int(time.time() * 1000)}.report"
        print(f"Message uploaded to bucket with file name [{file_name}]")


class S3Sink(Sink):
    def __init__(self, s3_client: S3Client):
        self._s3_client = s3_client

    def write(self, formatted_report: str) -> None:
        self._s3_client.upload_to_bucket(formatted_report)


# ─── Orchestrator that composes the two axes ─────────────────────────────────

class ReportExporter:
    def __init__(self, formatter: Formatter, sink: Sink, report: SalesReport):
        self._formatter = formatter
        self._sink = sink
        self._report = report

    def export(self) -> None:
        formatted = self._formatter.format(self._report)
        self._sink.write(formatted)


# ─── Composition root ─────────────────────────────────────────────────────────

def main() -> None:
    sales = [
        Sale("1",  datetime.fromisoformat("2024-05-02T16:00:00"), "notebook-dell-max", "Joao Cliente",   "Vitor",  1, 300, "us-east-1"),
        Sale("2",  datetime.fromisoformat("2024-05-02T17:00:00"), "notebook-dell-pro", "Maria Cliente",  "Vitor",  1,  50, "us-east-1"),
        Sale("3",  datetime.fromisoformat("2024-06-02T16:00:00"), "camera-pro",        "Vitor Cliente",  "Maria",  2, 150, "us-east-1"),
        Sale("4",  datetime.fromisoformat("2024-06-02T16:00:00"), "pc-pro-max",        "Vitor Cliente",  "Maria",  1, 200, "us-east-1"),
        Sale("5",  datetime.fromisoformat("2024-06-02T16:00:00"), "pc-pro-max",        "Vitor Cliente",  "Maria",  1, 200, "us-east-1"),
        Sale("6",  datetime.fromisoformat("2024-07-02T16:00:00"), "pc-pro-max",        "José Cliente",   "Carlos", 2, 200, "us-east-1"),
        Sale("7",  datetime.fromisoformat("2024-08-02T16:00:00"), "notebook-dell-max", "José Cliente",   "Carlos", 1, 300, "us-east-1"),
        Sale("8",  datetime.fromisoformat("2024-08-02T16:00:00"), "pc-pro-max",        "Kaka Cliente",   "Siso",   1, 200, "us-east-2"),
        Sale("9",  datetime.fromisoformat("2024-08-02T16:00:00"), "pc-pro-max",        "Kaka Cliente",   "Siso",   1, 200, "us-east-2"),
        Sale("10", datetime.fromisoformat("2024-08-02T16:00:00"), "camera-pro",        "Tobias Cliente", "Alberto",2, 150, "us-east-2"),
        Sale("11", datetime.fromisoformat("2024-08-02T16:00:00"), "camera-pro",        "Ziza Cliente",   "Jade",   1, 150, "us-east-2"),
        Sale("12", datetime.fromisoformat("2024-08-02T16:00:00"), "camera-pro",        "Carla Cliente",  "Jade",   1, 150, "us-east-2"),
    ]

    report = SalesAnalyzer(sales).compute()
    s3 = MockS3Client()

    # Full Cartesian grid (3 formats × 3 destinations) composed from 6 small classes.
    exporters = [
        ReportExporter(CSVFormatter(),   S3Sink(s3),                    report),
        ReportExporter(CSVFormatter(),   FileSink("csv.txt"),           report),
        ReportExporter(CSVFormatter(),   StdoutSink(),                  report),

        ReportExporter(JSONFormatter(),  S3Sink(s3),                    report),
        ReportExporter(JSONFormatter(),  FileSink("json.json"),         report),
        ReportExporter(JSONFormatter(),  StdoutSink(),                  report),

        ReportExporter(TableFormatter(), S3Sink(s3),                    report),
        ReportExporter(TableFormatter(), FileSink("table.txt"),         report),
        ReportExporter(TableFormatter(), StdoutSink(),                  report),
    ]

    for exporter in exporters:
        exporter.export()


if __name__ == "__main__":
    main()
