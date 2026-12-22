// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
// The fixes are for the production build, which only works with its own kind.
vi.stubEnv("NODE_ENV", "production");
const COMPILED = "next/dist/compiled/";
const React = require(`${COMPILED}react`) as typeof import("react");
const { renderToString } = require(`${COMPILED}react-dom/server.node`) as typeof import("react-dom/server");
const load = require("../../scripts/react-wakeup.cjs");

/** The React that browsers get, with this project's fixes applied. */
function browserReact() {
  const source = load.call(
    { emitWarning() {} },
    readFileSync("node_modules/next/dist/compiled/react-dom/cjs/react-dom-client.production.js", "utf8"),
  );
  const exports = {} as typeof import("react-dom/client");
  new Function("require", "exports", source)(require, exports);
  return exports;
}

const h = React.createElement;
const Id = () => h("b", { id: React.useId() });

it.each([
  ["an element", "section"],
  ["a fragment", React.Fragment],
])("keeps ids when part of %s arrives as the page starts up", async (_, parent) => {
  const part = h("p", null, h(Id), h(Id));
  const page = (inner: React.ReactNode) =>
    h("div", null, h("i"), h(parent, null, h("i"), inner), h("i"));
  const root = document.createElement("div");
  root.innerHTML = renderToString(page(part));
  const ids = () => [...root.querySelectorAll("b")].map((b) => b.id);
  const before = ids();
  const nodes = [...root.querySelectorAll("b")];

  // Asked for once, it isn't there yet; a moment later it is.
  let arrive!: () => void;
  const payload = Object.assign(new Promise<void>((r) => (arrive = r)), { status: "pending" });
  void payload.then(() => (payload.status = "fulfilled"));
  const late = {
    $$typeof: Symbol.for("react.lazy"),
    _payload: payload,
    _init(p: typeof payload) {
      if (p.status === "fulfilled") return part;
      queueMicrotask(arrive);
      throw p;
    },
  } as unknown as React.ReactNode;

  const errors: unknown[] = [];
  const { hydrateRoot } = browserReact();
  React.startTransition(() => {
    hydrateRoot(root, page(late), { onRecoverableError: (e) => errors.push(e) });
  });
  await expect.poll(() => Object.keys(nodes[1]).length).toBeGreaterThan(0);

  expect(errors).toEqual([]);
  expect([...root.querySelectorAll("b")]).toEqual(nodes);
  const props = (n: Element) => (n as never)[Object.keys(n).find((k) => k.startsWith("__reactProps"))!] as { id: string };
  expect(nodes.map((n) => props(n).id)).toEqual(before);
});

it("survives a missing page while a tapped link is still loading", async () => {
  type Screen = { name: string };
  let show!: (next: Screen | Promise<Screen>) => void;
  let missing!: (why: Error) => void;
  const page = new Promise<string>((_, reject) => (missing = reject));
  const Page = () => h("p", null, React.use(page));
  class NotFound extends React.Component<{ children: React.ReactNode }> {
    state = { missing: false };
    static getDerivedStateFromError = () => ({ missing: true });
    render = () => (this.state.missing ? "Nothing here" : this.props.children);
  }
  // Like Next's router: a state that may still be on its way, then more hooks.
  function Router() {
    const [state, setState] = React.useState<Screen | Promise<Screen>>({ name: "bad link" });
    show = setState;
    const screen = state instanceof Promise ? React.use(state) : state;
    const name = React.useMemo(() => screen.name, [screen]);
    const bad = name === "bad link";
    return h("main", null, name, bad && h(NotFound, null, h(React.Suspense, null, h(Page))));
  }

  const errors: unknown[] = [];
  const box = document.createElement("div");
  const settle = () => new Promise((r) => setTimeout(r, 30));
  browserReact()
    .createRoot(box, { onUncaughtError: (e) => errors.push(e), onCaughtError() {} })
    .render(h(Router));
  await expect.poll(() => box.textContent).toBe("bad link");

  let arrive!: (next: Screen) => void;
  React.startTransition(() => show(new Promise<Screen>((r) => (arrive = r))));
  await settle();
  missing(new Error("404"));
  await settle();
  arrive({ name: "Home" });
  await expect.poll(() => box.textContent).toBe("Home");
  expect(errors).toEqual([]);
});
