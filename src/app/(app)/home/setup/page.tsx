import { redirect } from "next/navigation";

/** Where the first run used to be. */
export default function SetupPage() {
  redirect("/welcome");
}
