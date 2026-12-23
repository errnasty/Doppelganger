"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "@/lib/preferences/react";
import { BookOpen, CircleUserRound, Gift, LogOut, Moon, NotebookPen, Settings, Sun } from "lucide-react";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { useSignOut } from "@/components/shell/use-sign-out";

const open = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

export function AccountMenu({ name }: { name: string }) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { signOut, busy } = useSignOut();
  const dark = resolvedTheme === "dark";
  const icon = "h-4 w-4";

  return (
    <DropdownMenu
      button={{
        label: "Account",
        icon: <CircleUserRound className="h-5 w-5" />,
        isIconOnly: true,
        variant: "ghost",
      }}
      hasChevron={false}
      alignment="end"
      menuWidth={220}
      items={[
        {
          type: "section",
          title: name,
          items: [
            { label: "New note", icon: <NotebookPen className={icon} />, onClick: open("open-quick-capture") },
            {
              label: dark ? "Light mode" : "Dark mode",
              icon: dark ? <Sun className={icon} /> : <Moon className={icon} />,
              onClick: () => setTheme(dark ? "light" : "dark"),
            },
            { label: "What's new", icon: <Gift className={icon} />, onClick: open("open-whats-new") },
            { label: "Guide", icon: <BookOpen className={icon} />, onClick: () => router.push("/guide") },
            { label: "Settings", icon: <Settings className={icon} />, onClick: () => router.push("/settings") },
          ],
        },
        { type: "divider" },
        { label: "Sign out", icon: <LogOut className={icon} />, onClick: signOut, isDisabled: busy },
      ]}
    />
  );
}
