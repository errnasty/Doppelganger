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
