import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ProblemsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Problems</CardTitle>
        <CardDescription>
          What went wrong in the last 30 days, with the reference each message showed you and details to copy.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" asChild>
          <Link href="/settings/problems">See problems</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
