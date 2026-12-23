import { BackLink } from "@/components/back-link";
import { ProblemsList } from "@/components/settings/problems-list";
import { requireUser } from "@/lib/auth";
import { group } from "@/lib/problems/group";
import { listProblems } from "@/lib/problems/store";

export const metadata = { title: "Problems" };

export default async function ProblemsPage() {
  const { user } = await requireUser();
  const problems = group(await listProblems(user.id));
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <BackLink className="mb-3" />
        <header className="editorial-rule mb-8 pb-4">
          <h1 className="editorial-display m-0" style={{ fontSize: "clamp(1.875rem, 3.6vw, 2.625rem)" }}>
            Problems
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            To get one fixed, copy its details and send them on. They leave out what you typed, and your passwords.
          </p>
        </header>
        <ProblemsList problems={problems} />
      </div>
    </div>
  );
}
