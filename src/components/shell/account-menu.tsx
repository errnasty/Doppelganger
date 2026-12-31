"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "@/lib/preferences/react";
import { BookOpen, CircleUserRound, Gift, LogOut, MessageSquarePlus, Moon, NotebookPen, Settings, Sun, Triangle, X, type LucideIcon } from "lucide-react";
import { Dialog } from "@astryxdesign/core/Dialog";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { IconButton } from "@astryxdesign/core/IconButton";
import { FRONT_PAGE } from "@/components/shell/nav";
import { useSignOut } from "@/components/shell/use-sign-out";
import { openFeedback } from "@/lib/feedback/open";
import { isStill } from "@/lib/ui/motion";
import "./account-menu.css";

type Line = { label: string; icon: LucideIcon; disabled?: boolean } & ({ href: string } | { act: () => void });

const open = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

/** What the menu offers. The last is Sign out, set apart from the rest. */
function useLines(): Line[] {
  const { resolvedTheme, setTheme } = useTheme();
  const { signOut, busy } = useSignOut();
  const dark = resolvedTheme === "dark";
  return [
    { label: "New note", icon: NotebookPen, act: open("open-quick-capture") },
    { label: dark ? "Light mode" : "Dark mode", icon: dark ? Sun : Moon, act: () => setTheme(dark ? "light" : "dark") },
    { label: "What's new", icon: Gift, act: open("open-whats-new") },
    { label: "Send feedback", icon: MessageSquarePlus, act: () => openFeedback({ kind: "bug" }) },
    { label: "Guide", icon: BookOpen, href: "/guide" },
    { label: "Front page", icon: Triangle, href: FRONT_PAGE },
    { label: "Settings", icon: Settings, href: "/settings" },
    { label: "Sign out", icon: LogOut, act: signOut, disabled: busy },
  ];
}

/** Beside the sidebar, on wide screens. */
export function AccountMenu({ name }: { name: string }) {
  const router = useRouter();
  const items = useLines().map((line) => ({
    label: line.label,
    icon: <line.icon className="h-4 w-4" />,
    isDisabled: line.disabled,
    onClick: "href" in line ? () => router.push(line.href) : line.act,
  }));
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
      className="menu-lines-small"
      items={[{ type: "section", title: name, items: items.slice(0, -1) }, { type: "divider" }, items.at(-1)!]}
    />
  );
}

/** On phones: the whole screen, faded in over the page. */
export function AccountScreen({ name }: { name: string }) {
  const lines = useLines();
  const [shown, setShown] = useState<"open" | "closing" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  /** What opens a window of its own waits until this one is gone, and has handed the focus back. */
  function close(then?: () => void) {
    if (shown !== "open") return;
    const gone = () => {
      setShown(null);
      if (then) setTimeout(then);
    };
    if (!dialog.current || isStill()) return gone();
    setShown("closing");
    dialog.current
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: 70, easing: "ease-out", fill: "forwards" })
      .finished.then(gone, gone);
  }

  const look = "flex min-h-14 w-full items-center gap-4 rounded-md px-2 text-left text-lg font-medium active:bg-muted disabled:opacity-50";
  return (
    <>
      <IconButton
        label="Account"
        variant="ghost"
        icon={<CircleUserRound className="h-5 w-5" />}
        data-tour="account"
        aria-haspopup="dialog"
        aria-expanded={shown === "open"}
        onClick={() => setShown("open")}
      />
      {shown && (
        <Dialog
          ref={dialog}
          isOpen
          onOpenChange={(next) => !next && close()}
          variant="fullscreen"
          padding={0}
          aria-label="Account"
          className="account-screen"
          data-closing={shown === "closing" || undefined}
          style={{ animationDuration: "0.18s" }}
        >
          <div
            className="flex h-full flex-col overflow-y-auto bg-background text-foreground"
            style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            {/* As tall as the top bar, so that Close is where the button was. */}
            <div className="flex h-12 shrink-0 items-center justify-between gap-3 pl-5 pr-1.5">
              <h2 className="truncate text-sm text-muted-foreground">{name}</h2>
              <IconButton label="Close" variant="ghost" icon={<X className="h-5 w-5" />} onClick={() => close()} />
            </div>
            <ul className="menu-lines flex flex-col px-3 pt-8">
              {lines.map((line, i) => {
                const { label, icon: Icon, disabled } = line;
                const inside = (
                  <>
                    <Icon aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
                    {label}
                  </>
                );
                return (
                  <li
                    key={label}
                    style={{ "--line": i } as React.CSSProperties}
                    className={i === lines.length - 1 ? "mt-3 border-t border-border pt-3" : undefined}
                  >
                    {"href" in line ? (
                      <Link href={line.href} data-tour={label.toLowerCase()} className={look} onClick={() => close()}>
                        {inside}
                      </Link>
                    ) : (
                      <button type="button" className={look} disabled={disabled} onClick={() => close(line.act)}>
                        {inside}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </Dialog>
      )}
    </>
  );
}
