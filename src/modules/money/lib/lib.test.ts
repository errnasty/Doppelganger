import { describe, expect, it, vi } from "vitest";
import { addDays, dayIn, daysBetween, isDay, monthStart } from "@/lib/days";
import { amountText, percent } from "../format";
import { dailyBalances } from "./balances";
import { addressTokens, readInbound, type InboundEmail } from "./email/message";
import { gmailConfirmation, insideForward, readAlert } from "./email/parsers";
import { convert, parseEcb } from "./fx";
import { fetchStatement, parseFlex } from "./ibkr/flex";
import { matchRule, tidyMerchant } from "./rules";

describe("days", () => {
  it("counts across months, years and leap days", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(monthStart("2026-01-31", -1)).toBe("2025-12-01");
    expect([isDay("2026-02-30"), isDay("2026-02-28"), isDay("x")]).toEqual([false, true, false]);
    expect(dayIn("Asia/Singapore", new Date("2026-05-01T17:00:00Z"))).toBe("2026-05-02");
  });
});

describe("balances", () => {
  const read = (...args: Parameters<typeof dailyBalances>) => dailyBalances(...args).map((b) => b.balance);

  it("counts forward from a known balance and back before it", () => {
    const anchors = [{ day: "2026-05-03", balance: 100 }];
    const flows = [
      { day: "2026-05-02", amount: -10 },
      { day: "2026-05-03", amount: -5 },
      { day: "2026-05-05", amount: 20 },
    ];
    expect(read(anchors, flows, "2026-05-01", "2026-05-05")).toEqual([115, 105, 100, 100, 120]);
  });

  it("lets a later known balance correct the drift", () => {
    const anchors = [
      { day: "2026-05-01", balance: 50 },
      { day: "2026-05-03", balance: 30 },
    ];
    expect(read(anchors, [{ day: "2026-05-02", amount: -5 }], "2026-05-01", "2026-05-04")).toEqual([50, 45, 30, 30]);
  });

  it("carries what happened before the window into it", () => {
    expect(read([{ day: "2026-04-01", balance: 10 }], [{ day: "2026-04-20", amount: 5 }], "2026-05-01", "2026-05-02")).toEqual([15, 15]);
    expect(read([], [], "2026-05-01", "2026-05-02")).toEqual([0, 0]);
  });

  it("winds back to a window that ends before the first known balance", () => {
    expect(read([{ day: "2026-05-10", balance: 10 }], [{ day: "2026-05-08", amount: 4 }], "2026-05-01", "2026-05-02")).toEqual([6, 6]);
  });
});

describe("rules and names", () => {
  it("prefers the most specific rule", () => {
    const rules = [
      { contains: "grab", merchant: "Grab", categoryId: "transport" },
      { contains: "Grab Food", merchant: null, categoryId: "food" },
    ];
    expect(matchRule("GRAB FOOD SG", rules)?.categoryId).toBe("food");
    expect(matchRule("GRAB* RIDE", rules)?.categoryId).toBe("transport");
    expect(matchRule("NTUC", rules)).toBeUndefined();
  });

  it("makes a bank's text readable without inventing anything", () => {
    expect(tidyMerchant("GRAB* A-7QX2 SINGAPORE SGP")).toBe("Grab");
    expect(tidyMerchant("BUS/MRT 12345 SINGAPORE SGP")).toBe("Bus/Mrt 12345");
    expect(tidyMerchant("Ya Kun Kaya Toast")).toBe("Ya Kun Kaya Toast");
    expect(tidyMerchant("SG")).toBe("Sg");
  });
});

describe("exchange rates", () => {
  const xml = `<?xml version="1.0"?><gesmes:Envelope xmlns:gesmes="x"><Cube><Cube time='2026-05-04'>
    <Cube currency='USD' rate='1.1'/><Cube currency='SGD' rate='1.5'/></Cube></Cube></gesmes:Envelope>`;
  it("reads the ECB file and converts through the euro", () => {
    const { day, rates } = parseEcb(xml);
    expect(day).toBe("2026-05-04");
    const map = new Map([["EUR", 1], ...rates.map((r) => [r.currency, r.perEuro] as const)]);
    expect(convert(110, "USD", "SGD", map)).toBeCloseTo(150);
    expect(convert(5, "SGD", "SGD", new Map())).toBe(5);
    expect(convert(5, "TWD", "SGD", map)).toBeNull();
    expect(() => parseEcb("<html/>")).toThrow();
  });
});

const email = (text: string, more: Partial<InboundEmail> = {}): InboundEmail => ({
  to: ["hook+abc@example.com"],
  from: "ibanking.alert@dbs.com",
  subject: "Transaction Alerts",
  messageId: "m1",
  sent: "2026-05-10",
  text,
  ...more,
});

describe("UOB alerts", () => {
  const END = "\n\nUOB EMAIL DISCLAIMER: Any person receiving this email shall treat it as confidential. Please delete all copies.";
  const uob = (text: string, subject = "UOB Personal Internet Banking Notification Alerts") =>
    readAlert(email(text + END, { from: "unialerts@uobgroup.com", subject, sent: "2026-05-11" }));
  const base = { bank: "UOB", day: "2026-05-10", currency: "SGD", last4: "1234" };
  const sure: [string, object][] = [
    ["A transaction of SGD 4.50 was made with your UOB Card ending 1234 on 10/05/26 at CORNER.COM PTE. LTD. If unauthorised, call 24/7 Fraud Hotline now", { amount: -4.5, description: "CORNER.COM PTE. LTD" }],
    ["The 1st transaction of USD 1,200.00 was made with your UOB Card ending 1234 on 10/05/26 at HOTEL TOKYO.", { amount: -1200, currency: "USD", description: "HOTEL TOKYO" }],
    ["A transaction of SGD .20 was made with your UOB Card ending 1234 on 10/05/26 at VENDING.", { amount: -0.2, description: "VENDING" }],
    ["A transaction of 14.70 SGD made with your UOB card ending 1234 on 10 May 26, 8:20PM at Taxi* A-1 has been reversed.", { amount: 14.7, description: "Taxi* A-1", back: true }],
    ["A refund of SGD23.98 from HAPPY SHOP has been made to your UOB card ending 1234 on 10 May 2026. The refund will be posted in your next statement.", { amount: 23.98, description: "HAPPY SHOP" }],
    ["You made a PayNow transfer of SGD 20.00 to TAN AH KOW (Mobile ending 5555) on your a/c ending 1234 at 6:57PM SGT, 10 May 26. If unauthorised, call us.", { amount: -20, description: "TAN AH KOW", paynow: true }],
    ["You made a NETS QR payment of SGD 1.50 to HAPPY NOODLES on your a/c ending 1234 at 8:40AM SGT, 10 May 26.", { amount: -1.5, description: "HAPPY NOODLES" }],
    ["An ATM cash withdrawal of SGD 50.00 was made on your UOB account ending with 1234 at 12:26PM 10 May 26, SGT.", { amount: -50, description: "ATM cash withdrawal" }],
    ["Your accumulated transit transactions of SGD 1.44 has been billed to your UOB card ending 1234 on 10/05/26.", { amount: -1.44, description: "BUS/MRT" }],
    ["You have received SGD 3.20 in your PayNow-linked account ending 1234 on 10-MAY-2026 07:09AM.", { amount: 3.2, description: "PayNow received", unnamed: true }],
  ];
  it.each(sure)("reads: %s", (text, want) => {
    expect(uob(text)).toEqual({ kind: "alert", alert: { ...base, ...want } });
    expect(uob(text.replace(/ /g, "\n"))).toEqual({ kind: "alert", alert: { ...base, ...want } });
  });

  it("asks about a transfer that may only be scheduled", () => {
    const text = "You made/scheduled a funds transfer(s) of SGD 500.00 to OTHER BANK a/c ending 9999 from your a/c ending 1234 at 9:34AM SGT, 10 May 26.";
    expect(uob(text)).toEqual({ kind: "unsure", alert: { ...base, amount: -500, description: "OTHER BANK" } });
  });

  it("asks about what it can't read or a day that isn't one, and passes over the rest", () => {
    expect(uob("Your card bill of SGD 80.00 is due.")).toEqual({ kind: "unsure", alert: null });
    expect(uob("A transaction of SGD 4.50 was made with your UOB Card ending 1234 on 31/02/26 at CORNER STALL.").kind).toBe("unsure");
    expect(uob("UOB-Your FAST funds transfer to TAN AH KOW on 10-May-2026 is successful", "UOB-FAST Funds Transfer Status").kind).toBe("other");
    expect(uob("UOB-Your FAST funds transfer to TAN AH KOW on 10-May-2026 is unsuccessful", "UOB-FAST Funds Transfer Status").kind).toBe("unsure");
  });
});

describe("DBS and POSB alerts", () => {
  const card = `Dear Sir / Madam,
We refer to your card transaction request dated 10/05/26. We are pleased to confirm that the transaction was completed.
Date & Time: 10 MAY 19:21 (SGT)
Amount: SGD4.50
From: DBS/POSB card ending 1234
To: BUS/MRT 12345 SINGAPORE SGP
If unauthorised, please call our hotline.`;
  const booked = {
    bank: "DBS/POSB",
    day: "2026-05-10",
    amount: -4.5,
    currency: "SGD",
    last4: "1234",
    description: "BUS/MRT 12345 SINGAPORE SGP",
  };

  it("reads a card payment, on lines or run together", () => {
    expect(readAlert(email(card))).toEqual({ kind: "alert", alert: booked });
    expect(readAlert(email(card.replace(/\n/g, " ")))).toEqual({ kind: "alert", alert: booked });
  });

  it("reads the one-sentence form, and thousands", () => {
    const text = "A card txn of USD1,200.00 from DBS/POSB card ending 9884 to HOTEL TOKYO JPN on 07 May 04:23 (SGT) was completed.";
    expect(readAlert(email(text))).toMatchObject({
      kind: "alert",
      alert: { amount: -1200, currency: "USD", last4: "9884", day: "2026-05-07", description: "HOTEL TOKYO JPN" },
    });
  });

  it("reads money received as money in", () => {
    const text = `You have received a transfer.\nDate & Time: 09 May 12:01 (SGT)\nAmount: SGD 88.00\nFrom: TAN AH KOW\nTo: Your DBS/POSB account ending 5678`;
    expect(readAlert(email(text))).toMatchObject({
      kind: "alert",
      alert: { amount: 88, last4: "5678", description: "TAN AH KOW" },
    });
  });

  it("reads PayNow, by the name of who was paid", () => {
    const text = `| Dear Customer, We refer to your PAYNOW dated 10 May. We are pleased to confirm that the transaction was completed. |
| Date & Time: | 10 May 08:21 (SGT) |
| Amount: | SGD2.20 |
| From: | My Savings A/C ending 5678 |
| To: | CORNER COFFEE & TOAST (UEN ending 123A) |

If unauthorised, please call our DBS hotline.`;
    expect(readAlert(email(text, { subject: "iBanking Alerts" }))).toEqual({
      kind: "alert",
      alert: { ...booked, amount: -2.2, last4: "5678", description: "CORNER COFFEE & TOAST", paynow: true },
    });
  });

  it("reads a NETS payment, in bold and with S$", () => {
    const text = `Dear Customer, Your NETS Scan & Pay transaction on 10 May 18:56 SGT was successful. |
| *Date & Time: *10 May 18:56 SGT |
| *Amount: *S$13.00 |
| *From: *DBS/POSB Account ending 5678 |
| *To: *HAPPY NOODLES |`;
    expect(readAlert(email(text, { subject: "digibank Alert - Successful NETS Scan & Pay" }))).toEqual({
      kind: "alert",
      alert: { ...booked, amount: -13, last4: "5678", description: "HAPPY NOODLES" },
    });
  });

  it("reads a contactless payment, and asks when no shop is named", () => {
    const paid = (to: string) => `| We refer to your card transaction dated 10 May. We are pleased to confirm that the transaction was completed. |
| Date & Time: | 10 May 18:33 (SGT) |
| Amount: | SGD18.00 |
| From: | DBS/POSB Card ending 1234 |
| To: | ${to}|

If unauthorised, call DBS hotline. To view transaction, please login to digibank.`;
    const from = "dbsalert@dbs.com";
    const alert = { ...booked, amount: -18 };
    expect(readAlert(email(paid("HAPPY NOODLES "), { from }))).toEqual({ kind: "alert", alert: { ...alert, description: "HAPPY NOODLES" } });
    const unnamed = { kind: "unsure", alert: { ...alert, description: "Transaction Alerts" } };
    expect(readAlert(email(paid(""), { from }))).toEqual(unnamed);
    expect(readAlert(email(paid("").replace(/\s+/g, " "), { from }))).toEqual(unnamed);
  });

  it("reads a transfer received, dated in its sentence", () => {
    const text = `Dear Customer, You have received SGD 3.20 via PayNow on 09 May 2026 07:59 SGT. * From:* TAN AH KOW *To:* Your DBS/ POSB account ending 5678 Didn't expect these funds?`;
    const want = { ...booked, day: "2026-05-09", amount: 3.2, last4: "5678", description: "TAN AH KOW", paynow: true };
    expect(readAlert(email(text, { subject: "digibank Alerts - You've received a transfer" }))).toEqual({ kind: "alert", alert: want });
  });

  it("never takes a password or a limit change for a payment", () => {
    for (const subject of ["digibank Alert - Email OTP", "digibank Alert: Limit increased", "Manage Card Alert"])
      expect(readAlert(email(card, { subject })).kind).toBe("other");
  });

  it("finds the alert inside one forwarded by hand", () => {
    const head = "Subject: Card Transaction Alert\nTo: <me@example.com>\n";
    const gmail = `---------- Forwarded message ---------\nFrom: <ibanking.alert@dbs.com>\nDate: Sun, 10 May 2026 at 19:22\n${head}\n\n${card}`;
    const phone = `Sent from my phone\n\n> *From:* DBS [mailto:ibanking.alert@dbs.com]\n> *Sent:* Sunday\n> *To:* me\n> *Subject:* Alert\n${card}`;
    for (const text of [gmail, phone]) {
      const inside = insideForward(email(text, { from: "me@example.com" }))!;
      expect(inside.from).toBe("ibanking.alert@dbs.com");
      expect(readAlert(inside)).toEqual({ kind: "alert", alert: booked });
    }
    expect(insideForward(email("just a note"))).toBeNull();
  });

  it("puts a December payment read in January in the right year", () => {
    const text = card.replace("10 MAY", "31 DEC");
    expect(readAlert(email(text, { sent: "2027-01-01" }))).toMatchObject({ alert: { day: "2026-12-31" } });
  });
  it("puts a payment made early on New Year's Day in the new year, while UTC is still in the old one", () => {
    const on = (day: string, sent: string) => readAlert(email(`Date & Time: ${day} 00:20 (SGT)\nAmount: SGD4.50\nFrom: DBS/POSB card ending 1234\nTo: CORNER STALL`, { sent }));
    expect(on("01 Jan", "2026-12-31")).toMatchObject({ alert: { day: "2027-01-01" } });
    expect(on("31 Dec", "2026-12-31")).toMatchObject({ alert: { day: "2026-12-31" } });
    expect(on("02 Jan", "2026-12-31")).toMatchObject({ alert: { day: "2026-01-02" } });
  });

  it("reads a move to an own account, both endings and a day with no space after it", () => {
    const text = `| Transaction Ref: FT0 Dear Customer, Your Funds Transfer to own account dated 10 May has been completed. |
| Date & Time: | 10 May19:21(SGT) |
| Amount: | SGD 650.00 |
| From: | Kids Account A/C ending 1234 |
| To: | Rainy Day Account (A/C ending 5678) |`;
    const want = { ...booked, amount: -650, description: "Rainy Day Account", own: true, other4: "5678" };
    expect(readAlert(email(text, { subject: "iBanking Alerts" }))).toEqual({ kind: "alert", alert: want });
  });

  it("asks about anything it isn't sure of", () => {
    expect(readAlert(email(card.replace("was completed", "was declined"))).kind).toBe("unsure");
    expect(readAlert(email("Your refund of SGD10.00 is on its way")).kind).toBe("unsure");
    expect(readAlert(email(card, { from: "alerts@dbs.com.evil.example" }))).toEqual({ kind: "unsure", alert: null });
    expect(readAlert(email("You signed in to digibank.")).kind).toBe("other");
  });
});

describe("inbound email shapes", () => {
  it("reads CloudMailin, Postmark and plain JSON alike", () => {
    const want = {
      to: ["hook+abc@example.com"],
      from: "ibanking.alert@dbs.com",
      subject: "Hi",
      messageId: "m1@dbs",
      sent: "2026-05-10",
      text: "Amount: SGD1.00",
    };
    const date = "Sun, 10 May 2026 19:21:00 +0800";
    const shapes = [
      {
        envelope: { to: "hook+abc@example.com", from: "bounce@gmail.com" },
        headers: { from: "DBS <ibanking.alert@dbs.com>", subject: "Hi", message_id: "<m1@dbs>", date },
        plain: "Amount: SGD1.00",
      },
      {
        OriginalRecipient: "hook+abc@example.com",
        From: "DBS <ibanking.alert@dbs.com>",
        Subject: "Hi",
        MessageID: "postmark-own-id",
        Headers: [{ Name: "Message-ID", Value: "<m1@dbs>" }],
        Date: date,
        HtmlBody: "<style>x</style><table><tr><td>Amount:</td><td>SGD1.00</td></tr></table>",
      },
      { to: "hook+abc@example.com", from: "ibanking.alert@dbs.com", subject: "Hi", messageId: "m1@dbs", date, text: "Amount: SGD1.00" },
    ];
    for (const shape of shapes) expect(readInbound(shape)).toEqual(want);
    expect(addressTokens(want.to)).toEqual(["abc"]);
  });

  it("refuses what isn't an email", () => {
    for (const bad of [null, [], "x", {}, { to: "a@b.c" }]) expect(readInbound(bad)).toBeNull();
  });

  it("finds Gmail's confirmation code and link, from Google only", () => {
    const google = { from: "forwarding-noreply@google.com" };
    const link = "https://mail-settings.google.com/mail/vf-%5BANGjdJ8-1234567890%5D-x_Y";
    const read = (text: string) => gmailConfirmation(email(text, google));
    expect(read("Confirmation code: 123456789")).toEqual({ code: "123456789", link: null });
    expect(read(`Click the link below to confirm:\n\n${link}\n\nThanks`)).toEqual({ code: null, link });
    expect(read(`Code: 123456789\n${link}`)).toEqual({ code: "123456789", link });
    expect(read("https://mail.google.com.evil.example/mail/vf-1 https://evil.example/mail/vf-2")).toBeNull();
    expect(gmailConfirmation(email(`Code: 123456789 ${link}`))).toBeNull();
  });
});

const FLEX = `<FlexQueryResponse queryName="D" type="AF"><FlexStatements count="1">
<FlexStatement accountId="U1234567" fromDate="20260501" toDate="20260504">
<AccountInformation accountId="U1234567" currency="SGD" name="Ada" />
<EquitySummaryInBase><EquitySummaryByReportDateInBase reportDate="20260501" total="1000" /><EquitySummaryByReportDateInBase reportDate="20260504" total="1,100.5" /></EquitySummaryInBase>
<OpenPositions><OpenPosition currency="USD" fxRateToBase="1.35" symbol="VWRA" description="VANG FTSE AW" conid="77" reportDate="20260504" position="5" markPrice="150" positionValue="750" costBasisMoney="700" levelOfDetail="SUMMARY" /><OpenPosition symbol="VWRA" conid="77" reportDate="20260504" position="5" markPrice="150" positionValue="750" levelOfDetail="LOT" /></OpenPositions>
<Trades><Trade assetCategory="STK" currency="USD" symbol="VWRA" description="VANG FTSE AW" conid="77" tradeID="9" tradeDate="20260502" quantity="5" tradePrice="140" ibCommission="-1.7" buySell="BUY" levelOfDetail="EXECUTION" /><Trade assetCategory="CASH" symbol="USD.SGD" tradeID="10" tradeDate="20260502" quantity="100" tradePrice="1.35" /></Trades>
<CashTransactions><CashTransaction type="Deposits/Withdrawals" currency="SGD" fxRateToBase="1" amount="500" dateTime="20260501;101500" transactionID="t1" levelOfDetail="DETAIL" /><CashTransaction type="Withholding Tax" currency="USD" fxRateToBase="1.35" amount="-10" dateTime="2026-05-03" transactionID="t2" /></CashTransactions>
</FlexStatement></FlexStatements></FlexQueryResponse>`;

describe("IBKR reports", () => {
  it("reads values, holdings, trades and cash", () => {
    const [s] = parseFlex(FLEX);
    expect(s).toMatchObject({ accountId: "U1234567", currency: "SGD" });
    expect(s.values).toEqual([{ day: "2026-05-01", value: 1000 }, { day: "2026-05-04", value: 1100.5 }]);
    expect(s.positions).toHaveLength(1);
    expect(s.positions![0]).toMatchObject({ symbol: "VWRA", value: 750, cost: 700, fxToAccount: 1.35 });
    expect(s.trades).toHaveLength(1);
    expect(s.trades[0]).toMatchObject({ externalId: "9", side: "buy", quantity: 5, fee: 1.7, day: "2026-05-02" });
    expect(s.flows.map((f) => [f.kind, f.amount, f.day])).toEqual([["deposit", 500, "2026-05-01"], ["tax", -13.5, "2026-05-03"]]);
  });

  it("takes a zero cost for a missing one, and looks for it elsewhere", () => {
    const cost = (fields: string) => {
      const [s] = parseFlex(FLEX.replace('costBasisMoney="700"', fields));
      return s.positions![0].cost;
    };
    expect(cost('costBasisMoney="0" costBasisPrice="141"')).toBe(705);
    expect(cost('costBasisMoney="0" costBasisPrice="0" openPrice="1.4" multiplier="100"')).toBeCloseTo(700);
    expect(cost('costBasisMoney="0" costBasisPrice="0" fifoPnlUnrealized="-50"')).toBe(800);
    expect(cost('costBasisMoney="0" costBasisPrice="0" openPrice="0" fifoPnlUnrealized="0"')).toBeNull();
    // Lots, when the query has them, add up to the holding.
    const [s] = parseFlex(
      FLEX.replace('costBasisMoney="700"', 'costBasisMoney="0"').replace('levelOfDetail="LOT"', 'costBasisMoney="690" levelOfDetail="LOT"'),
    );
    expect(s.positions![0].cost).toBe(690);
    expect(s.costFields).toEqual({ costBasisMoney: 0, costBasisPrice: 0, openPrice: 0, fifoPnlUnrealized: 0 });
  });

  it("tells no holdings apart from a missing section", () => {
    expect(parseFlex(FLEX.replace(/<OpenPositions>.*<\/OpenPositions>/s, "<OpenPositions />"))[0].positions).toEqual([]);
    expect(() => parseFlex(FLEX.replace(/<OpenPositions>.*<\/OpenPositions>/s, ""))).toThrow(/Open Positions/);
  });

  const answers = (...bodies: string[]) => vi.fn(async () => new Response(bodies.shift()));
  const reply = (inner: string) => `<FlexStatementResponse timestamp="x">${inner}</FlexStatementResponse>`;
  const accepted = reply("<Status>Success</Status><ReferenceCode>55</ReferenceCode>");
  const busy = reply("<Status>Warn</Status><ErrorCode>1019</ErrorCode>");

  it("waits for the report to be ready", async () => {
    const get = answers(accepted, busy, FLEX);
    const got = await fetchStatement("tok", "q", { get: get as unknown as typeof fetch, pause: 0 });
    expect(got).toHaveLength(1);
    const urls = (get.mock.calls as unknown as [string][]).map(([u]) => u);
    expect(urls[0]).toContain("/SendRequest?t=tok&q=q&v=3");
    expect(urls[2]).toContain("/GetStatement?t=tok&q=55&v=3");
  });

  it("explains a refusal, and never repeats the token", async () => {
    const expired = answers(reply("<Status>Fail</Status><ErrorCode>1012</ErrorCode>"));
    await expect(fetchStatement("tok", "q", { get: expired as unknown as typeof fetch, pause: 0 })).rejects.toThrow(/expired/);
    const down = vi.fn(async () => { throw new Error("failed https://x/?t=tok"); });
    await expect(fetchStatement("tok", "q", { get: down as unknown as typeof fetch, pause: 0 })).rejects.toThrow(/^IBKR couldn't be reached\.$/);
    const never = vi.fn(async () => new Response(busy));
    await expect(fetchStatement("tok", "q", { get: never as unknown as typeof fetch, pause: 0, attempts: 3 })).rejects.toThrow(/ready in time/);
    expect(never).toHaveBeenCalledTimes(3);
  });
});

it("writes an amount with the decimals its currency has", () => {
  expect(amountText(12.4, "SGD")).toBe("12.40");
  expect(amountText(1200, "JPY")).toBe("1,200");
});

describe("percent", () => {
  it("shows a small change in two decimals, and never a signed zero", () => {
    expect([0.0123, -0.0123, 0, -0.0002, 0.0004, -0.00001].map(percent)).toEqual(["+1.2%", "−1.2%", "0.0%", "−0.02%", "+0.04%", "0.00%"]);
  });
});
