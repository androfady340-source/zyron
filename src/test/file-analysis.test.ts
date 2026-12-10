import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyzeTable, asNumber, detectFileKind, parseDelimited, parseJson, readAndAnalyze, MAX_FILE_BYTES, type ParsedTable } from "@/lib/file-analysis";
import { answerDataQuestion } from "@/lib/data-questions";

function fixture(name: string) { return readFileSync(`${process.cwd()}/src/test/fixtures/${name}`); }
const sales = () => analyzeTable(parseDelimited(fixture("sales.csv").toString()));

describe("Real file analysis", () => {
  it("recognizes PDF documents for selectable-text extraction", () => {
    expect(detectFileKind("exported-workbook.pdf").kind).toBe("pdf");
  });
  it.each(["sales.csv", "sales.json"])("calculates actual statistics from %s", (name) => {
    const text=fixture(name).toString();
    const a=analyzeTable(name.endsWith('json') ? parseJson(text) : parseDelimited(text));
    expect(a.rowCount).toBe(8); expect(a.columnCount).toBe(4);
    expect(a.missingCells).toBe(2); expect(a.duplicateRows).toBe(1);
    const revenue=a.columns.find((c)=>c.name === 'revenue');
    expect(revenue?.sum).toBe(250); expect(revenue?.average).toBeCloseTo(250/7);
    expect(revenue?.median).toBe(10); expect(revenue?.numericCount).toBe(7);
    expect(a.correlations[0]?.coefficient).toBeCloseTo(1); expect(a.correlations[0]?.pairs).toBe(7);
    expect(a.trend?.points.at(-1)).toEqual({ period:'2026-01-06',value:200 });
  });
  it("reads a real Excel workbook and never modifies its bytes", async () => {
    const bytes=fixture('sales.xlsx'); const before=Buffer.from(bytes);
    const file=new File([Uint8Array.from(bytes)], 'sales.xlsx');
    // jsdom's File lacks the standard browser arrayBuffer method.
    Object.defineProperty(file,'arrayBuffer',{value:async()=>Uint8Array.from(bytes).buffer});
    const result=await readAndAnalyze(file);
    expect(result.analysis.columns.find((c)=>c.name==='revenue')?.sum).toBe(250);
    expect(result.analysis.rowCount).toBe(8); expect(result.table.sheetNote).toBeDefined();
    expect(fixture('sales.xlsx').equals(before)).toBe(true);
  });
  it("verifies multi-sheet analysis against the supplied 5,000-row workbook", async () => {
    const bytes=fixture('zyron_business_analysis_test.xlsx');
    const before=Buffer.from(bytes);
    const file=new File([Uint8Array.from(bytes)], 'zyron_business_analysis_test.xlsx');
    Object.defineProperty(file,'arrayBuffer',{value:async()=>Uint8Array.from(bytes).buffer});
    const result=await readAndAnalyze(file);
    const salesSheet=result.sheets.find((sheet)=>sheet.name==='Sales Data');
    const id=salesSheet?.analysis.duplicateIdentifiers.find((item)=>item.column==='order_id');
    const discount=salesSheet?.analysis.columns.find((column)=>column.name==='discount_percent');
    const returned=salesSheet?.analysis.columns.find((column)=>column.name==='is_returned');
    expect(result.sheets.map((sheet)=>sheet.name)).toEqual(['Sales Data','Read Me']);
    expect(salesSheet?.analysis.rowCount).toBe(5000);
    expect(salesSheet?.analysis.duplicateRows).toBe(0);
    expect(id?.extraRows).toBe(1);
    expect(discount?.invalid).toBe(1);
    expect(returned?.binary).toBe(true);
    expect(returned?.outliers).toBe(0);
    expect(salesSheet?.analysis.comparisons.map((item)=>item.role).sort()).toEqual(['category','product','region','sales_channel']);
    expect(salesSheet?.analysis.trend?.dateColumn).toBe('order_date');
    expect(salesSheet?.analysis.trend?.grain).toBe('month');
    expect(salesSheet?.analysis.trend?.points).toHaveLength(24);
    expect(fixture('zyron_business_analysis_test.xlsx').equals(before)).toBe(true);
  });
  it("flags measured IQR outliers without deleting them", () => {
    const a=analyzeTable(parseDelimited('revenue\n10\n10\n10\n10\n10\n100'));
    expect(a.columns[0]?.outliers).toBe(1);
    expect(a.columns[0]?.outlierExamples).toEqual([{row:6,value:100}]);
    expect(a.columns[0]?.sum).toBe(150);
  });
  it("counts interior empty records instead of silently dropping them", () => {
    const a=analyzeTable(parseDelimited('a,b\n1,x\n,\n2,y\n'));
    expect(a.rowCount).toBe(3); expect(a.emptyRows).toBe(1); expect(a.missingCells).toBe(2);
  });
  it("preserves unique measures but excludes identifiers from numeric analysis", () => {
    const a=analyzeTable(parseDelimited('order_id,revenue,date\n001,1,2026-01-01\n002,2,2026-01-02\n003,3,2026-01-03'));
    expect(a.columns[0]?.type).toBe('text'); expect(a.columns[1]?.sum).toBe(6);
    expect(a.trend?.points).toHaveLength(3); expect(asNumber('1,20')).toBeNull();
  });
  it("excludes invalid values and reports their count", () => {
    const rows=Array.from({length:10},(_,i)=>[i===9?'bad':i]);
    const a=analyzeTable({headers:['value'],rows});
    expect(a.columns[0]?.invalid).toBe(1);expect(a.columns[0]?.sum).toBe(36);
  });
  it("does not infer ambiguous or invalid dates", () => {
    const a=analyzeTable(parseDelimited('date,value\n2026-02-30,1\n03/04/2026,2\n04/05/2026,3'));
    expect(a.trend).toBeNull(); expect(a.columns[0]?.type).toBe('text');
  });
  it("does not invent correlations for constant or insufficient data", () => {
    const a=analyzeTable(parseDelimited('x,y\n1,2\n1,3\n1,4'));
    expect(a.correlations).toEqual([]);
    expect(analyzeTable(parseDelimited('x,y\n1,2\n2,4')).correlations).toEqual([]);
  });
  it("rejects malformed and ambiguous files", () => {
    expect(()=>parseDelimited('a,b\n"unterminated,2')).toThrow();
    expect(()=>parseDelimited('a\n1,2')).toThrow();
    expect(()=>parseJson('{')).toThrow();
    expect(()=>parseJson('{"one":[{}],"two":[{}]}')).toThrow();
    expect(()=>analyzeTable(parseDelimited('header'))).toThrow();
  });
  it("enforces upload size without reading or modifying the file", async () => {
    const file=new File(['abc'],'large.csv'); Object.defineProperty(file,'size',{value:MAX_FILE_BYTES+1});
    await expect(readAndAnalyze(file)).rejects.toThrow('25 MB');
    await expect(readAndAnalyze(new File(['x'],'bad.xls'))).rejects.toThrow('unsupported');
  });
  it("does not mutate any parsed source values",()=>{
    const table:ParsedTable=parseJson(fixture('sales.json').toString()); const before=JSON.stringify(table);
    analyzeTable(table);expect(JSON.stringify(table)).toBe(before);
  });
});
describe("Honest data questions",()=>{
  it("answers a supported average from actual records",()=>{
    const result=answerDataQuestion('What is the average of revenue?',sales());
    expect(result.supported).toBe(true);expect(result.text).toContain('35.7143');
  });
  it("refuses predictions rather than generating invented values",()=>{
    expect(answerDataQuestion('Predict revenue next month',sales()).supported).toBe(false);
  });
  it("does not guess an unnamed column",()=>{
    expect(answerDataQuestion('What is the total?',sales()).supported).toBe(false);
  });
  it("refuses an unsupported filtered calculation",()=>{
    expect(answerDataQuestion('What is the total revenue for channel A?',sales()).supported).toBe(false);
  });
  it("recognizes Arabic identifier labels and excludes them from numeric measures", () => {
    const a = analyzeTable(parseDelimited("رقم العميل,الإيرادات,تاريخ الطلب\n1001,120,2026-01-01\n1002,180,2026-01-02\n1003,90,2026-01-03"));
    expect(a.columns[0]?.type).toBe("text");
    expect(a.columns[0]?.sum).toBeUndefined();
    expect(a.columns[1]?.sum).toBe(390);
    expect(a.trend?.dateColumn).toBe("تاريخ الطلب");
  });
  it("answers basic Arabic deterministic questions without pretending to use AI", () => {
    const a = analyzeTable(parseDelimited("رقم العميل,الإيرادات\n1001,120\n1002,180\n1003,90"));
    const total = answerDataQuestion("ما إجمالي الإيرادات؟", a);
    expect(total.supported).toBe(true);
    expect(total.text).toContain("390");
    const average = answerDataQuestion("ما متوسط الإيرادات؟", a);
    expect(average.supported).toBe(true);
    expect(average.text).toContain("130");
  });
  it("reports measured duplicates",()=>{
    const r=answerDataQuestion('How many duplicate rows?',sales());expect(r.supported).toBe(true);expect(r.text).toContain('1 exact duplicate');
  });
});
