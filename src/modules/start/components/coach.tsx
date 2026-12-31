"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { tickStep } from "@/lib/start/actions";
import { buzz, isStill } from "@/lib/ui/motion";
import { GUIDE_LESSONS, isLesson, LESSONS, locate, SAMPLE_LESSONS, type LessonId, type LessonStep } from "@/modules/start/lessons";
import type { Place } from "./tour";
import "./coach.css";

/** Around what's ringed, and between the ring and the tag. */
const [PAD, GAP, EDGE] = [6, 14, 8];
const GLIDE_MS = 280;
/** How long a screen may take before what's looked for counts as missing. */
const PATIENCE_MS = 6000;
/** How long the page that the last tap leads to may take. */
const LANDS_MS = 2500;
/** What's above it can still grow while a page fills in, so its place is looked at again. */
const LOOKS_MS = [0, 500, 1000, 1800];
/** A pause in the typing that means they are done. */
const TYPED_MS = 900;
const WIDE = "(min-width: 1024px)";

type Box = { left: number; top: number; width: number; height: number };
type Props = {
  place: Place;
  sample: boolean;
  done: string[];
  onStep: (place: Place) => void;
  onStart: (lesson: LessonId) => void;
  onClose: () => void;
};

const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};
const mix = (a: Box, b: Box, t: number): Box => ({
  left: a.left + (b.left - a.left) * t,
  top: a.top + (b.top - a.top) * t,
  width: a.width + (b.width - a.width) * t,
  height: a.height + (b.height - a.height) * t,
});

/**
 * Rings the real control and says in a few words what to do with it. The page
 * stays as usable as ever: the ring lets every tap through, and doing the thing
 * is what moves it on. Escape or the cross ends it at any moment.
 */
export default function Coach({ place, sample, done, onStep, onStart, onClose }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const lesson = isLesson(place.lesson) ? place.lesson : null;
  const [steps] = useState<LessonStep[]>(() => {
    const here = matchMedia(WIDE).matches ? "wide" : "phone";
    return lesson ? LESSONS[lesson].steps.filter((s) => !s.only || s.only === here) : [];
  });
  const [at, setAt] = useState(() => Math.max(0, Math.min(place.step, steps.length - 1)));
  const [ended, setEnded] = useState(false);
  const [lost, setLost] = useState(false);
  // A window that shuts out the rest of the page would shut this out as well, so it moves in.
  const [host, setHost] = useState<Element>(() => document.body);
  const root = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const last = useRef<Box | null>(null);
  const step = steps[at];

  /** Once for each step, however many things say that it's done. */
  const next = useCallback(
    (from: number) => {
      if (from < steps.length - 1) setAt((now) => (now === from ? from + 1 : now));
      else setEnded(true);
    },
    [steps.length],
  );

  const close = useCallback(() => {
    if (root.current?.contains(document.activeElement)) document.getElementById("content")?.focus({ preventScroll: true });
    onClose();
  }, [onClose]);

  // Nothing to show, for an address someone made up.
  useEffect(() => {
    if (!lesson) onClose();
  }, [lesson, onClose]);

  // To the screen it begins on, unless the first thing is here already.
  useEffect(() => {
    if (!lesson || place.step > 0) return;
    const there = new RegExp(steps[0].at).test(location.pathname);
    if (there && locate(steps[0].find)) return;
    // Only once: whoever opened another page before the first tap has left the tour.
    if (!place.led) router.push(LESSONS[lesson].start);
    else if (!there) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- where it starts, once
  }, []);

  useEffect(() => {
    if (!lesson || ended) return;
    onStep({ lesson, step: at });
    document.documentElement.dataset.touring = "";
    return () => {
      delete document.documentElement.dataset.touring;
    };
  }, [lesson, at, ended, onStep]);

  useEffect(() => {
    if (!ended || !lesson) return;
    buzz();
    // If this doesn't reach the server the card on Home stays unticked, and that's all.
    void tickStep(lesson).catch(() => undefined);
  }, [ended, lesson]);

  // Once it's done, it leaves with the page it was done on.
  const settled = useRef(false);
  useEffect(() => {
    if (!ended) return;
    if (settled.current) return close();
    // The last tap may have been one to another page, which is still on its way.
    const timer = setTimeout(() => (settled.current = true), LANDS_MS);
    return () => clearTimeout(timer);
  }, [ended, pathname, close]);

  // The one on top goes first: Escape ends the tour, and only then closes what's below.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [close]);

  // Windows below close when something outside them is pressed. This isn't outside.
  useEffect(() => {
    const el = root.current;
    const stay = (e: Event) => e.stopPropagation();
    el?.addEventListener("pointerdown", stay);
    return () => el?.removeEventListener("pointerdown", stay);
  }, [host]);

  // Doing it is what moves it on.
  useEffect(() => {
    if (ended || !step) return;
    let typed: ReturnType<typeof setTimeout>;
    const on = (e: Event) => e.target instanceof Node && locate(step.find)?.contains(e.target);
    const onClick = (e: Event) => step.by === "tap" && on(e) && next(at);
    const onInput = (e: Event) => {
      if (step.by !== "type" || !on(e)) return;
      clearTimeout(typed);
      const field = e.target as HTMLInputElement;
      if ((field.value ?? field.textContent ?? "").trim().length > 1) typed = setTimeout(() => next(at), TYPED_MS);
    };
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("input", onInput, { capture: true });
    return () => {
      clearTimeout(typed);
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("input", onInput, { capture: true });
    };
  }, [step, at, ended, next]);

  const raise = useCallback(() => {
    const el = root.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, []);
  useLayoutEffect(raise, [raise, host, ended, lost]);

  // Follows what it points at, wherever scrolling, opening and closing take it.
  useEffect(() => {
    if (ended || !step) return;
    let frame = 0;
    let found: HTMLElement | null = null;
    let since = performance.now();
    let [foundAt, looks] = [0, 0];
    // Where they scroll to themselves is where it stays.
    const theirs = () => (looks = LOOKS_MS.length);
    let glide: { from: Box; at: number } | null = last.current && !isStill() ? { from: last.current, at: since } : null;

    const follow = (now: number) => {
      frame = requestAnimationFrame(follow);
      const top = [...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body;
      if (top !== host) return setHost(top);
      if (step.until && locate(step.until)) return next(at);
      const el = new RegExp(step.at).test(location.pathname) ? locate(step.find) : null;
      if (!ring.current || !tag.current || !arrow.current) {
        if (el) setLost(false);
        return;
      }
      if (!el) {
        found = null;
        ring.current.hidden = tag.current.hidden = true;
        if (now - since < (step.optional ? 400 : PATIENCE_MS)) return;
        const instead = at === 0 && LESSONS[lesson!].instead;
        if (step.optional) next(at);
        else if (instead) onStart(instead);
        else setLost(true);
        return;
      }
      if (el !== found) {
        found = el;
        [foundAt, looks] = [now, 0];
        // Above whatever opened since.
        raise();
        handFocus(el, step);
      }
      if (now - foundAt >= LOOKS_MS[looks]) {
        looks++;
        const box = boxOf(el);
        const [ceiling, floor] = room(el);
        if (box.top < ceiling || box.top + box.height > floor) {
          el.scrollIntoView({ block: box.height > (floor - ceiling) / 2 ? "start" : "center", behavior: isStill() ? "instant" : "smooth" });
        }
      }
      since = now;
      const target = boxOf(el);
      const share = glide ? Math.min(1, (now - glide.at) / GLIDE_MS) : 1;
      const box = glide ? mix(glide.from, target, 1 - (1 - share) ** 3) : target;
      if (share === 1) glide = null;
      last.current = box;
      ring.current.hidden = tag.current.hidden = false;
      put(ring.current, tag.current, arrow.current, box, room(el), (step.clear && document.querySelector(step.clear)) || null);
    };
    frame = requestAnimationFrame(follow);
    window.addEventListener("wheel", theirs, { passive: true });
    window.addEventListener("touchmove", theirs, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", theirs);
      window.removeEventListener("touchmove", theirs);
    };
  }, [step, at, ended, host, lesson, next, onStart, raise]);

  if (!lesson) return null;
  const order = sample ? SAMPLE_LESSONS : GUIDE_LESSONS;
  const from = order.indexOf(lesson);
  const after = [...order.slice(from + 1), ...order.slice(0, Math.max(0, from))].find((id) => id !== lesson && !done.includes(id));
  const { label } = LESSONS[lesson];

  return createPortal(
    <div ref={root} popover="manual" className="coach">
      {ended || lost ? (
        // Its own element: the ring's would keep the ring's place and size.
        <div key="docked" role="dialog" aria-label={`Tour: ${label}`} className="coach-tag" data-docked>
          <span className="coach-pin">{ended ? <Check aria-hidden /> : <RotateCcw aria-hidden />}</span>
          <span aria-live="polite" className="coach-words">
            {ended ? "Done" : "Lost it?"}
          </span>
          {ended ? (
            after && (
              <button type="button" className="coach-go" onClick={() => onStart(after)}>
                {LESSONS[after].label}
                <ArrowRight aria-hidden />
              </button>
            )
          ) : (
            <button
              type="button"
              className="coach-go"
              onClick={() => {
                router.push(LESSONS[lesson].start);
                onStart(lesson);
              }}
            >
              Start again
            </button>
          )}
          <Leave onClick={close} label="Close the tour" />
        </div>
      ) : (
        <>
          <div key="ring" ref={ring} hidden aria-hidden className="coach-ring">
            <span key={at} />
          </div>
          <div key="tag" ref={tag} hidden role="dialog" aria-label={`Tour: ${label}`} className="coach-tag">
            <span ref={arrow} aria-hidden className="coach-arrow" />
            <span aria-hidden className="coach-pin">
              {at + 1}
            </span>
            <span className="coach-words">
              <span aria-live="polite">
                <span className="sr-only">
                  Step {at + 1} of {steps.length}.{" "}
                </span>
                {step.tag}
              </span>
              {steps.length > 1 && (
                <span aria-hidden className="coach-dots">
                  {steps.map((s, i) => (
                    <i key={s.tag} data-past={i <= at || undefined} />
                  ))}
                </span>
              )}
            </span>
            {step.by === "see" && (
              <button type="button" className="coach-go" onClick={() => next(at)}>
                OK
              </button>
            )}
            <Leave onClick={close} label="Skip the tour" />
          </div>
        </>
      )}
    </div>,
    host,
  );
}

function Leave({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={label} className="coach-leave" onClick={onClick}>
      <X aria-hidden />
    </button>
  );
}

/** From where to where it can be seen: a page scrolls between the bars on a phone. */
function room(el: Element): [number, number] {
  const page = document.getElementById("content");
  if (!page?.contains(el)) return [0, innerHeight];
  const { top, bottom } = page.getBoundingClientRect();
  return [top, bottom];
}

/** To what's ringed, for someone on a keyboard. Never out of a field, and not on a touch screen, where a field would bring up the keys. */
function handFocus(el: HTMLElement, step: LessonStep) {
  if (step.by === "see" || !matchMedia("(pointer: fine)").matches) return;
  const active = document.activeElement;
  if (active?.matches("input, textarea, [contenteditable]") || active?.closest('[role="menu"], [role="dialog"], dialog')) return;
  // One of a set says how its keys work when it's reached, which isn't what matters now.
  if (el.matches('[role="radio"]')) return;
  const can = "a[href], button:not(:disabled), input, textarea, [contenteditable]";
  (el.matches(can) ? el : el.querySelector<HTMLElement>(can))?.focus({ preventScroll: true });
}

/** The ring around the box and the tag beside it, both kept on the part of the screen that can be seen. */
function put(ring: HTMLElement, tag: HTMLElement, arrow: HTMLElement, at: Box, [ceiling, floor]: [number, number], clear: Element | null) {
  const view = window.visualViewport;
  const [left, top] = [view?.offsetLeft ?? 0, view?.offsetTop ?? 0];
  const [right, bottom] = [left + (view?.width ?? innerWidth), top + (view?.height ?? innerHeight)];
  const [low, high] = [Math.min(bottom, floor), Math.max(top, ceiling)];
  const round = (box: Box) => {
    const l = Math.max(left + 3, box.left - PAD);
    const t = Math.max(high + 3, box.top - PAD);
    return { l, t, r: Math.max(l, Math.min(right - 3, box.left + box.width + PAD)), b: Math.max(t, Math.min(low - 3, box.top + box.height + PAD)) };
  };
  const { l, t, r, b } = round(at);
  Object.assign(ring.style, { translate: `${l}px ${t}px`, width: `${r - l}px`, height: `${b - t}px` });

  const [w, h] = [tag.offsetWidth, tag.offsetHeight];
  const keep = clear ? round(boxOf(clear)) : { l, t, r, b };
  const [midX, midY] = [(l + r) / 2, (t + b) / 2];
  const within = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
  // Beside something small at the left, such as the sidebar, so that what's below it stays in sight.
  const beside = keep.r - keep.l < 320 && keep.r < (left + right) / 2 && keep.r + GAP + w < right - EDGE && matchMedia(WIDE).matches;
  const side = beside ? "right" : keep.t - GAP - h > top + EDGE ? "above" : keep.b + GAP + h < bottom - EDGE ? "below" : keep.l - GAP - w > left + EDGE ? "left" : "over";
  const level = side === "right" || side === "left";
  const x = side === "right" ? keep.r + GAP : side === "left" ? keep.l - GAP - w : within(midX - w / 2, left + EDGE, right - EDGE - w);
  const y =
    level
      ? within(midY - h / 2, top + EDGE, bottom - EDGE - h)
      : side === "above"
        ? keep.t - GAP - h
        : side === "below"
          ? keep.b + GAP
          : bottom - EDGE * 2 - h;
  tag.dataset.side = side;
  tag.style.translate = `${x}px ${y}px`;
  Object.assign(arrow.style, level ? { left: "", top: `${within(midY - y, 18, h - 18)}px` } : { left: `${within(midX - x, 22, w - 22)}px`, top: "" });
}
