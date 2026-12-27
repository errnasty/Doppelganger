"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { runAction, type Result } from "@/lib/problems/action";
import { letPersonIn, managesPeople, takePersonOut } from "./list";

const Email = z.string().trim().toLowerCase().max(254).pipe(z.email("That doesn't look like an email address."));

class NotOwner extends Error {}

async function asOwner(doing: string, email: string, work: (email: string) => Promise<void>): Promise<Result<string>> {
  const { user } = await requireUser();
  return runAction({ place: "Settings: people", doing, known: (err) => (err instanceof NotOwner ? "Only the owner of this app can do that." : null) }, async () => {
    if (!managesPeople(user.email)) throw new NotOwner();
    const checked = Email.parse(email);
    await work(checked);
    revalidatePath("/settings");
    return checked;
  });
}

export async function letInAction(email: string): Promise<Result<string>> {
  return asOwner("let them in", email, letPersonIn);
}

export async function takeOutAction(email: string): Promise<Result<string>> {
  return asOwner("remove them", email, takePersonOut);
}
