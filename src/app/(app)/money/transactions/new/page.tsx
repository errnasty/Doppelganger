import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dayLabel } from "@/lib/days";
import { todayFor } from "@/lib/profile/timezone";
import {
  classify,
  findWaitingEmail,
  listAccounts,
  listCategories,
  TransactionEditor,
  usualAccount,
} from "@/modules/money";
import { uuid, type Query } from "../../params";

export const metadata = { title: "Add a payment" };

/** Adds a transaction by hand, or from an email that needs a person (?email=). */
export default async function NewTransactionPage({ searchParams }: { searchParams: Query }) {
  const { user } = await requireUser();
  const emailId = uuid((await searchParams).email);
  const [all, categories, today, email] = await Promise.all([
    listAccounts(user.id),
    listCategories(user.id),
    todayFor(user.id),
    emailId ? findWaitingEmail(user.id, emailId) : null,
  ]);
  if (emailId && !email) notFound();
  const accounts = all.filter((a) => !a.closed && !a.fromBroker);
  if (!accounts.length) redirect("/money/accounts/new?for=transaction");
  const usual = email ? null : await usualAccount(user.id, today);

  const parsed = email?.parsed ?? null;
  const known = parsed && (await classify(user.id, parsed.description, parsed.amount, parsed.paynow));
  const account = parsed ? accounts.find((a) => parsed.last4 && a.last4.includes(parsed.last4)) : (accounts.find((a) => a.id === usual?.id) ?? accounts[0]);
  const foreign = parsed && account && parsed.currency !== account.currency;
  return (
    <TransactionEditor
      from={emailId ? { email: emailId } : {}}
      draft={{
        accountId: account?.id ?? "",
        day: parsed?.day ?? today,
        amount: parsed && !foreign ? parsed.amount : null,
        merchant: known?.merchant ?? "",
        // The bank said it was a move between the person's own accounts.
        categoryId: (parsed?.own && categories.find((c) => c.kind === "transfer")?.id) || (known?.categoryId ?? null),
        note: null,
      }}
      bankText={null}
      hint={
        parsed
          ? [
              parsed.last4 && !account ? `Pick the account ending in ${parsed.last4}. It's remembered after this.` : null,
              foreign ? `This was charged as ${parsed.currency} ${Math.abs(parsed.amount).toFixed(2)}.` : null,
              email?.twin ? `You already have ${email.twin.merchant} on ${dayLabel(email.twin.day)} for this amount. Add this only if you paid twice.` : null,
              account && !foreign && !email?.twin ? "Check this one: the alert didn't read like an ordinary payment." : null,
            ]
              .filter(Boolean)
              .join(" ")
          : null
      }
      accounts={accounts}
      categories={categories}
      today={today}
      back={emailId ? "/money/transactions?review=1" : "/money/transactions"}
    />
  );
}
