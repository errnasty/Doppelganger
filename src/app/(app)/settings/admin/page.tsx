import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/settings/admin-dashboard";
import { requireUser } from "@/lib/auth";
import { managesPeople } from "@/lib/people/list";
import { loadDashboard } from "./load";

export const metadata = { title: "Admin dashboard" };

export default async function AdminPage() {
  const { user } = await requireUser();
  if (!managesPeople(user.email)) notFound();
  return <AdminDashboard data={await loadDashboard(user.id)} />;
}
