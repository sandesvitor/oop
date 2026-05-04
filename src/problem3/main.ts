/*
Problem 3 — Report Exporter (S + D, the hard one)

Domain: Generate a sales report from a list of Sale objects. Output can be CSV, JSON, or a printed table in the console. The report data also needs to be
persisted somewhere — local file, S3 (mock it), or just stdout.

Rules:
    - Same report data, multiple output formats.
    - Same output format, multiple destinations (a CSV could go to a file or to S3).
    - The domain (SalesAnalyzer that computes totals, averages, top sellers) must work without knowing anything about formats or destinations.

SOLID constraints:
    - S — Three distinct responsibilities: (1) compute the analytics, (2) format the result, (3) persist/deliver it. Three separate abstractions.
    - D — SalesAnalyzer depends on a ReportSink interface, not on FileWriter or S3Uploader.
    - O — Adding XML output OR a new destination (e.g., email the report) must not modify SalesAnalyzer.

Trap to avoid: coupling format to destination (e.g., a CsvFileExporter class). Format and destination are orthogonal — the design should reflect that.

---

- S — Single Responsibility Principle: a class should have one reason to change (one responsibility, one actor it answers to).                              
- O — Open/Closed Principle: open for extension, closed for modification (add new behavior via new code, not by editing existing code).
- L — Liskov Substitution Principle: subtypes must be usable anywhere their parent type is, without breaking expectations.                                  
- I — Interface Segregation Principle: clients shouldn't be forced to depend on methods they don't use (prefer many small interfaces over one fat one).     
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations (high-level modules don't import low-level details).    

*/

import * as fs from 'fs';
import * as path from 'path';

// types
type SalesReport = {
    totalRevenue: number;
    salesCount: number;                                                                       
    averageSaleValue: number;
    topSeller: string;                                                                                         
};  

// Formatters
interface Formatter {
    format(data: SalesReport): string;
}

class CSVFormatter implements Formatter {
    format(data: SalesReport): string {
        return `Total Revenue,Sales Count,Average Sale Value,Top Seller\n${data.totalRevenue},${data.salesCount},${data.averageSaleValue},${data.topSeller}\n`
    }
}
class JSONFormatter implements Formatter {
    format(data: SalesReport): string {
        return JSON.stringify(data, null, 2);
    }
}
class TableFormatter implements Formatter {
    format(data: SalesReport): string {
        return `| Total Revenue | Sales Count | Average Sale Value | Top Seller | \n| ${data.totalRevenue} | ${data.salesCount} | ${data.averageSaleValue} | ${data.topSeller} |\n`;
    }
}

// Sink
interface Sink {
    write(formatedReport: string): void;
}

interface S3Client {
    uploadToBucket(message: string): void;
}

class MockS3Client implements S3Client {
    uploadToBucket(message: string): void {
        const fileName = `${Date.now()}.report`
        console.log(`Message uploaded to bucket with file name [${fileName}]`)
    }
}

class S3Sink implements Sink {
    constructor(
        private s3Client: S3Client,
    ) {}

    write(formatedReport: string) {
        this.s3Client.uploadToBucket(formatedReport);
    }
}

class StdoutSink implements Sink {
    write(formatedReport: string) {
        console.log(formatedReport)
    }
}

class FileSink implements Sink {
    constructor(private outputPath: string) {}
    write(formatedReport: string) {
        fs.writeFileSync(path.join(__dirname, this.outputPath), formatedReport, 'utf-8');
        console.log(`Report written to ${this.outputPath}`); 
    }
}

// Domain
class Sale {
    constructor(
        public id: string,
        public date: Date,
        public product: string,
        public customer: string,
        public seller: string,
        public quantity: number,
        public unitPrice: number,
        public region: string,
    ) {}
}

class SalesAnalyzer {
    constructor(
        private sales: Sale[],
    ) {}

    compute(): SalesReport {
        const sellerTotals = new Map<string, number>();
        let totalRevenue = 0;
        let topSeller = '';
        let topTotal = -Infinity; // -Infinity lets you skip the "first iteration" special case entirely. The loop body is identical from iteration 1 to iteration n. 
        
        for (const sale of this.sales) {
            const revenue = sale.quantity * sale.unitPrice;
            totalRevenue += revenue;
            
            const updated = (sellerTotals.get(sale.seller) ?? 0) + revenue;
            sellerTotals.set(sale.seller, updated);
            
            if (updated > topTotal) {
                topTotal = updated;
                topSeller = sale.seller;
            }
        }
        
        const salesCount = this.sales.length;

        return {
            totalRevenue,
            salesCount,
            averageSaleValue: salesCount === 0 ? 0 : totalRevenue / salesCount,
            topSeller: topSeller, // this could lead to multiple top sellers, I'm not counting on this
        }
    }
}

class ReportExporter {
    constructor(
        private formatter: Formatter,
        private sink: Sink,
        private salesReport: SalesReport,
    ) {}

    export() {
        const formattedReport = this.formatter.format(this.salesReport)
        this.sink.write(formattedReport);
    }
}

function main() {
    const sales: Sale[] = [
        new Sale('1', new Date("2024-05-02T16:00:00"), 'notebook-dell-max', 'Joao Client', 'Vitor', 1, 300, 'us-east-1'),
        new Sale('2', new Date("2024-05-02T17:00:00"), 'notebook-dell-pro', 'Maria Cliente', 'Vitor', 1, 50, 'us-east-1'),
        new Sale('3', new Date("2024-06-02T16:00:00"), 'camera-pro', 'Vitor Cliente', 'Maria', 2, 150, 'us-east-1'),
        new Sale('4', new Date("2024-06-02T16:00:00"), 'pc-pro-max', 'Vitor Cliente', 'Maria', 1, 200, 'us-east-1'),
        new Sale('5', new Date("2024-06-02T16:00:00"), 'pc-pro-max', 'Vitor Cliente', 'Maria', 1, 200, 'us-east-1'),
        new Sale('6', new Date("2024-07-02T16:00:00"), 'pc-pro-max', 'José Cliente', 'Carlos', 2, 200, 'us-east-1'),
        new Sale('7', new Date("2024-08-02T16:00:00"), 'notebook-dell-max', 'José Cliente', 'Carlos', 1, 300, 'us-east-1'),
        new Sale('8', new Date("2024-08-02T16:00:00"), 'pc-pro-max', 'Kaka Cliente', 'Siso', 1, 200, 'us-east-2'),
        new Sale('9', new Date("2024-08-02T16:00:00"), 'pc-pro-max', 'Kaka Cliente', 'Siso', 1, 200, 'us-east-2'),
        new Sale('10', new Date("2024-08-02T16:00:00"), 'camera-pro', 'Tobias Cliente', 'Alberto', 2, 150, 'us-east-2'),
        new Sale('11', new Date("2024-08-02T16:00:00"), 'camera-pro', 'Ziza Cliente', 'Jade', 1, 150, 'us-east-2'),
        new Sale('12', new Date("2024-08-02T16:00:00"), 'camera-pro', 'Carla Cliente', 'Jade', 1, 150, 'us-east-2'),
    ]

    const salesAnalyzer = new SalesAnalyzer(sales);
    const report = salesAnalyzer.compute();

    const s3Client = new MockS3Client();
    const reportExporters = [
        new ReportExporter(new CSVFormatter(), new S3Sink(s3Client), report),
        new ReportExporter(new CSVFormatter(), new FileSink('csv.txt'), report),
        new ReportExporter(new CSVFormatter(), new StdoutSink(), report),
        
        new ReportExporter(new JSONFormatter(), new S3Sink(s3Client), report),
        new ReportExporter(new JSONFormatter(), new FileSink('json.json'), report),
        new ReportExporter(new JSONFormatter(), new StdoutSink(), report),
        
        new ReportExporter(new TableFormatter(), new S3Sink(s3Client), report),
        new ReportExporter(new TableFormatter(), new FileSink('table.txt'), report),
        new ReportExporter(new TableFormatter(), new StdoutSink(), report),

    ]

    reportExporters.forEach(r => {
        r.export()
    })
}

main();