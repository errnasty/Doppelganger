import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { groupReview } from "@/modules/money/lib/review";
import type { Transaction } from "@/modules/money/store";
import { guessCategory } from "./guess";
import { alreadyHere, type Held } from "./match";
import { placeIn, purchaseDay } from "./places";
import { readAmount, readDay, readStatement, type StatementRow } from "./read";

const CARD = "4111-1111-1111-4242";
/** Laid out as DBS does, with nobody's real data. */
const DBS = `\uFEFFAccount Details For:,Test Person Savings 100-20030-4,,,,,,,
Statement as at:,05 Jan 2026,,,,,,,
,,,,,,,,
Available Balance:,"SGD 1,200.50",,,,,,,
Ledger Balance:,SGD 1300,,,,,,,
,,,,,,,,
Transaction Date,Transaction Code,Description,Transaction Ref1,Transaction Ref2,Transaction Ref3,Status,Debit Amount,Credit Amount
05 Jan 2026,MST,NOODLE HOUSE SINGAPORE SGP 04JAN ${CARD} 000001,NOODLE HOUSE SINGAPORE SGP    04JAN,${CARD},1,Pending,9.9,
04 Jan 2026,MST,BUS/MRT 123456789 SI SGP 30DEC ${CARD} 000002,BUS/MRT 123456789      SI SGP 30DEC,${CARD},2,Settled,3.2,
03 Jan 2026,UMC-S,HOSTING CO SAN FRANCISCO USA 02JAN ${CARD} USD9.00 000003,HOSTING CO SAN FRANCISCO USA  02JAN,${CARD} USD9.00,3,Settled,11.9,
02 Jan 2026,POS,"01234242,CORNER SHOP PTE LTD NETS CONTACTLESS 20260102","01234242,CORNER SHOP PTE LTD",NETS CONTACTLESS,2.02601E+16,Settled,6.95,
02 Jan 2026,POS,NETS QR PAYMENT 123456789012345 TO: DRINKS STALL ,NETS QR PAYMENT 123456789012345,TO: DRINKS STALL,,Settled,1.5,
02 Jan 2026,ICT,Incoming PayNow Ref 7654321 From: A FRIEND OTHR PayNow transfer,Incoming PayNow Ref 7654321,From: A FRIEND,OTHR PayNow transfer,Settled,,"1,014.20"
31 Dec 2025,INT,  ,,,,Settled,,0.01
`;

describe("a bank's file", () => {
  const s = readStatement(DBS);

  it("says which account it is and what it held", () => {
    expect(s).toMatchObject({
      name: "Test Person Savings",
      currency: "SGD",
      balance: { day: "2026-01-05", amount: 1200.5 },
      endings: ["0304", "4242"],
      pending: 1,
      unread: 0,
    });
  });

  it("gives each payment its own day, place and sign", () => {
    expect(s.rows.map((r) => [r.day, r.place, r.amount])).toEqual([
      ["2025-12-30", "Bus/Mrt", -3.2],
      ["2026-01-02", "Hosting Co San Francisco", -11.9],
      ["2026-01-02", "Corner Shop", -6.95],
      ["2026-01-02", "Drinks Stall", -1.5],
      ["2026-01-02", "A Friend", 1014.2],
      ["2025-12-31", "Interest", 0.01],
    ]);
    expect(s.rows[1].original).toEqual({ amount: -9, currency: "USD" });
  });

  it("keeps no card number, only its ending", () => {
    expect(JSON.stringify(s)).not.toContain("1111-1111");
    expect(s.rows[0].line).toContain("card 4242");
  });

  it("reads another bank's columns", () => {
    const other = readStatement(`Date,Description,Withdrawal (SGD),Deposit (SGD)\n21/12/2025,"Lunch, two",12.50,\n22/12/2025,Refund,,5`);
    expect(other.rows.map((r) => [r.day, r.place, r.amount])).toEqual([
      ["2025-12-21", "Lunch, two", -12.5],
      ["2025-12-22", "Refund", 5],
    ]);
    expect(other).toMatchObject({ name: null, endings: [], currency: "SGD", balance: null });
  });

  it("joins the two lines OCBC gives one payment", () => {
    const ocbc = readStatement(`Account details for:,360 Account 501-234567-001
Available Balance,"2,100.00"
Ledger Balance,"2,100.00"

Transaction History
Transaction date,Value date,Description,Withdrawals (SGD),Deposits (SGD)
20/12/2025,20/12/2025,FAST PAYMENT,"1,050.00",
,,via PayNow-Mobile to EXAMPLE LANDLORD,,
19/12/2025,19/12/2025,DEBIT PURCHASE,12.40,
,,17/12/25 xx-4242 CORNER NOODLES SINGAPORE SGP,,
15/12/2025,15/12/2025,GIRO - SALARY,,"3,000.00"
,,EXAMPLE EMPLOYER,,
01/12/2025,01/12/2025,INTEREST CREDIT,,1.05
,,,Total,`);
    expect(ocbc.rows.map((r) => [r.day, r.posted, r.place, r.amount, r.code])).toEqual([
      ["2025-12-20", "2025-12-20", "Example Landlord", -1050, ""],
      ["2025-12-17", "2025-12-19", "Corner Noodles", -12.4, ""],
      ["2025-12-15", "2025-12-15", "Example Employer", 3000, "SAL"],
      ["2025-12-01", "2025-12-01", "Interest Credit", 1.05, ""],
    ]);
    expect(ocbc.rows[0].line).toBe("FAST PAYMENT via PayNow-Mobile to EXAMPLE LANDLORD");
    expect(ocbc).toMatchObject({ name: "360 Account", endings: ["7001", "4242"], currency: "SGD", unread: 1 });
  });

  it("reads a payment abroad on an OCBC card, whose amount is on the next line", () => {
    const card = readStatement(`Account details for:,Example Card 4111-1111-1111-4242

Transaction date,Description,Withdrawals (SGD),Deposits (SGD)
18/12/2025,HOSTING CO SAN FRANCISCO,,
USD 9.00,11.90,
17/12/2025,CORNER NOODLES SINGAPORE,12.40,
16/12/2025,PAYMENT BY INTERNET,,200.00
15/12/2025,NO AMOUNT,,
14/12/2025,LUNCH,5.00,`);
    expect(card.rows.map((r) => [r.day, r.place, r.amount, r.original])).toEqual([
      ["2025-12-18", "Hosting Co San Francisco", -11.9, { amount: -9, currency: "USD" }],
      ["2025-12-17", "Corner Noodles", -12.4, null],
      ["2025-12-16", "Payment By Internet", 200, null],
      ["2025-12-14", "Lunch", -5, null],
    ]);
    expect(card.unread).toBe(1);
  });

  it("says what is wrong with a file it can't use", () => {
    expect(() => readStatement("a,b\n1,2")).toThrow("doesn't look like");
    expect(() => readStatement("Date,Description,Amount\n2025-12-21,Lunch,12\n2025-12-22,Tea,3")).toThrow("look the same");
    expect(() => readStatement("Date,Description,Debit,Credit\nsoon,Lunch,12,")).toThrow("no settled");
  });
});

it("reads quotes, line breaks and empty lines in a CSV", () => {
  expect(parseCsv('a,"b ""c"", d"\r\n\r\n"e\nf",g')).toEqual([["a", 'b "c", d'], ["e\nf", "g"]]);
});

it("reads the days and amounts banks write", () => {
  expect(["21 Dec 2026", "21-Dec-26", "21/12/2026", "2026-12-21", "3 June 2026"].map(readDay)).toEqual([
    "2026-12-21",
    "2026-12-21",
    "2026-12-21",
    "2026-12-21",
    "2026-06-03",
  ]);
  expect(["31/02/2026", "Total", ""].map(readDay)).toEqual([null, null, null]);
  expect(["1,234.50", "SGD 12", "(12.00)", "-3", " ", "n/a"].map(readAmount)).toEqual([1234.5, 12, -12, -3, null, null]);
});

it("names a place the same however its line was cut", () => {
  const card = (ref: string) => placeIn({ code: "MST", description: ref, refs: [ref, CARD, ""] });
  expect(card("CHEMIST - CENTRAL MRT Sin    22NOV")).toBe("Chemist - Central Mrt");
  expect(card("MUSIC P1B2C3D4E5       St SWE 13DEC")).toBe("Music");
  expect(card("www.rides.global SINGAPORE SGP 13DEC")).toBe("Rides");
  expect(card("Burgers 112233         Si SGP 15DEC")).toBe("Burgers");
});

it("dates a December purchase that settles in January to last year", () => {
  const e = { code: "MST", description: "", refs: ["SHOP SINGAPORE SGP 30DEC", CARD, ""] as [string, string, string] };
  expect(purchaseDay(e, "2026-01-03")).toBe("2025-12-30");
  expect(purchaseDay({ ...e, refs: [e.refs[0], "", ""] }, "2026-01-03")).toBeNull();
});

describe("filing by the name of a place", () => {
  const guess = (place: string, amount: number, code = "", description = place) =>
    guessCategory({ place, amount, code, description });

  it("knows well-known names, and what a word says about a place", () => {
    expect(guess("Bus/Mrt", -2)).toBe("Transport");
    expect(guess("Grab Food", -20)).toBe("Food & drink");
    expect(guess("7-Eleven-Some Mrt", -4)).toBe("Food & drink");
    expect(guess("Uncle's Noodle House", -6)).toBe("Food & drink");
    expect(guess("Happy Vending", -1)).toBe("Food & drink");
    expect(guess("Smile Dental @ Mall", -90)).toBe("Health");
    expect(guess("Interactive Br Sg", -500)).toBe("Transfer");
    expect(guess("Employer", 4000, "SAL")).toBe("Salary");
    expect(guess("Corner Shop", -6)).toBeNull();
    expect(guess("Price Hardly", -6)).toBeNull();
  });

  it("knows tithes, but not a cafe on Church Street", () => {
    expect(guess("Hillside Community Church", -100)).toBe("Tithes");
    expect(guess("Hillside - Faith Pledges", -100)).toBe("Tithes");
    expect(guess("Church Street Cafe", -8)).toBe("Food & drink");
    expect(guess("Church Street Books", -8)).toBeNull();
    // Money from a church isn't a tithe.
    expect(guess("Hillside Community Church", 100)).toBeNull();
  });

  it("knows small PayNow payments to and from people, and leaves big ones", () => {
    const to = (name: string) => `PayNow Transfer 1234567 To: ${name} OTHR PayNow Transfer`;
    const from = (name: string) => `Incoming PayNow Ref 1234567 From: ${name} OTHR PayNow Transfer`;
    expect(guess("Janxx Dox Exx", -12, "ICT", to("JANXX DOX EXX"))).toBe("Split with friends");
    expect(guess("Janxx Dox Exx", -500, "ICT", to("JANXX DOX EXX"))).toBeNull();
    expect(guess("Sample Shop", -12, "ICT", to("SAMPLE SHOP"))).toBeNull();
    expect(guess("Jane Doe Example", 12, "ICT", from("JANE DOE EXAMPLE"))).toBe("Split with friends");
    expect(guess("Jane Doe Example", 260, "ICT", from("JANE DOE EXAMPLE"))).toBeNull();
    expect(guess("Sample Trading", 12, "ICT", from("SAMPLE TRADING PTE. LTD."))).toBeNull();
  });
});

describe("what is already here", () => {
  const row = (day: string, amount: number, place = "Rides"): StatementRow => ({
    day, posted: day, amount, original: null, code: "", description: place, place, line: place,
  });
  const held = (id: string, day: string, amount: number, more: Partial<Held> = {}): Held => ({
    id, day, amount, originalAmount: null, originalCurrency: null, merchant: "Rides", source: "email", ...more,
  });

  it("matches each payment once, on the closest day", () => {
    const rows = [row("2026-01-01", -1), row("2026-01-02", -1), row("2026-01-03", -1)];
    expect([...alreadyHere(rows, [held("a", "2026-01-02", -1)])]).toEqual([[1, "a"]]);
    expect(alreadyHere(rows, [held("a", "2026-01-02", -1), held("b", "2026-01-02", -1)]).size).toBe(2);
  });

  it("allows a typed day to be further off than an alert's", () => {
    const rows = [row("2026-01-05", -8)];
    expect(alreadyHere(rows, [held("a", "2026-01-02", -8)]).size).toBe(0);
    expect(alreadyHere(rows, [held("a", "2026-01-02", -8, { source: "manual" })]).size).toBe(1);
    expect(alreadyHere(rows, [held("a", "2026-01-05", 8)]).size).toBe(0);
  });

  it("knows a foreign payment by what was charged, not the estimate", () => {
    const abroad = { ...row("2026-01-02", -11.9), original: { amount: -9, currency: "USD" } };
    const estimate = held("a", "2026-01-02", -11.62, { originalAmount: -9, originalCurrency: "USD" });
    expect([...alreadyHere([abroad], [estimate])]).toEqual([[0, "a"]]);
  });
});

it("asks about the same place once, and an estimate by itself", () => {
  const t = (id: string, merchant: string, amount: number, more: Partial<Transaction> = {}): Transaction => ({
    id, accountId: "x", day: `2026-01-0${id}`, amount, currency: "SGD", originalAmount: null, originalCurrency: null, friendsPart: null, pairId: null, otherAccount: null,
    description: merchant, merchant, categoryId: null, note: null, needsReview: true, source: "file", ...more,
  });
  const review = groupReview(
    [t("1", "Rides", -1), t("2", "RIDES", -2), t("3", "Rides", 5), t("4", "Cafe", -4), t("5", "Rides", -9, { source: "email", originalAmount: -7 })],
    2,
  );
  expect(review.places).toEqual([
    { ids: ["1", "2"], merchant: "Rides", currency: "SGD", total: -3, from: "2026-01-01", to: "2026-01-02" },
  ]);
  expect(review.singles.map((s) => s.id)).toEqual(["3", "4"]);
  expect(review.more).toBe(1);
});
