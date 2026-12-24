import { uuid, type Query } from "../../params";
import { Payment } from "../detail";

export const metadata = { title: "Payment" };

export default async function PaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Query }) {
  const review = (await searchParams).review === "1";
  return <Payment id={uuid((await params).id)} back={review ? "/money/transactions?review=1" : "/money/transactions"} />;
}
