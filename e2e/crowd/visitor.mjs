// Someone's browser without the browser: keeps cookies, calls the app's pages,
// routes and server actions, and looks at every answer for other people's marks.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createServerClient } from "@supabase/ssr";
import { MOCK_PORT, PASSWORD } from "../fixtures.mjs";
import { foreignMarks } from "./people.mjs";

/** The IDs server actions are called by, which each build makes anew. */
export function actionsOf(build) {
  const { node } = JSON.parse(readFileSync(join(build, ".next/server/server-reference-manifest.json"), "utf8"));
  const found = {};
  for (const [id, a] of Object.entries(node)) {
    const page = Object.keys(a.workers).find((w) => w.endsWith("/page") && !w.includes("["));
    if (page) found[a.exportedName] ??= { id, path: page.replace(/^app/, "").replace(/\/\([^)]+\)/g, "").replace(/\/page$/, "") };
  }
  return found;
}

/** What a server action answered, out of the stream it comes in. */
function answerOf(text) {
  const rows = new Map(text.split("\n").flatMap((l) => (/^[0-9a-f]+:/.test(l) ? [[l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1)]] : [])));
  try {
    const at = JSON.parse(rows.get("0")).a?.replace(/^\$@?/, "");
    return JSON.parse(rows.get(at));
  } catch {
    return null;
  }
}

export class Visitor {
  constructor(app, person, { log = [], actions = {}, device = "1" } = {}) {
    Object.assign(this, { app, person, log, actions, device });
    this.cookies = new Map();
  }

  async signIn({ seconds } = {}) {
    const mock = `http://localhost:${MOCK_PORT}`;
    if (seconds !== undefined) await fetch(`${mock}/short-lived`, { method: "POST", body: JSON.stringify({ id: this.person.id, seconds }) });
    const set = (all) => all.forEach(({ name, value }) => this.cookies.set(name, value));
    const client = createServerClient(mock, "e2e", { cookies: { getAll: () => [], setAll: set } });
    const { error } = await client.auth.signInWithPassword({ email: this.person.email, password: PASSWORD });
    if (error) throw error;
    return this;
  }

  /** The same browser's other tab. */
  tab() {
    const other = new Visitor(this.app, this.person, this);
    other.cookies = this.cookies;
    return other;
  }

  /** Notes how it went under `name`, and hands over the answer with its body read. */
  async ask(path, { name = path, method = "GET", headers = {}, body, expect = (s) => s < 400, keep = true, timeout = 60_000 } = {}) {
    const from = performance.now();
    const cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const entry = { name, at: Date.now(), person: this.person?.mark ?? null, status: 0, ok: false, foreign: [] };
    try {
      const res = await fetch(this.app + path, { method, headers: { ...(cookie && { cookie }), ...headers }, body, redirect: "manual", signal: AbortSignal.timeout(timeout) });
      const text = await res.text();
      const set = res.headers.getSetCookie();
      if (keep) {
        for (const c of set) {
          const [, key, value] = c.match(/^([^=]+)=([^;]*)/);
          if (/max-age=0|expires=thu, 01 jan 1970/i.test(c)) this.cookies.delete(key);
          else this.cookies.set(key, decodeURIComponent(value));
        }
      }
      Object.assign(entry, {
        status: res.status,
        ok: Boolean(expect(res.status)),
        foreign: foreignMarks(text, this.person?.mark),
        cache: res.headers.get("cache-control"),
        vary: res.headers.get("vary"),
        etag: res.headers.get("etag"),
        setsSession: set.some((c) => /^sb-.+-auth-token/.test(c)),
        location: res.headers.get("location"),
      });
      entry.ms = performance.now() - from;
      this.log.push(entry);
      return { ...entry, entry, text, json: () => JSON.parse(text) };
    } catch (err) {
      entry.ms = performance.now() - from;
      entry.error = String(err.cause?.code ?? err.name);
      this.log.push(entry);
      return { ...entry, text: "", json: () => null };
    }
  }

  send(path, body, more = {}) {
    return this.ask(path, { method: "POST", body: JSON.stringify(body), ...more, headers: { "content-type": "application/json", ...more.headers } });
  }

  /** Calls a server action the way a page does, with plain values. */
  async act(name, ...args) {
    const action = this.actions[name];
    if (!action) throw new Error(`no action ${name}`);
    const done = await this.ask(action.path, {
      name: `action ${name}`,
      method: "POST",
      headers: { "next-action": action.id, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8", origin: this.app },
      body: JSON.stringify(args.map((a) => (a === undefined ? "$undefined" : a))),
    });
    const answer = answerOf(done.text);
    // Turned down in words still comes with a 200.
    if (answer?.ok === false) Object.assign(done.entry, { ok: false, error: `refused: ${answer.error}` });
    return { ...done, answer };
  }
}
