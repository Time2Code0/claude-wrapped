"use client";

import type { Wrapped } from "@/lib/wrapped/schema";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "cn";

import { CopyButton } from "@/components/copy-button";
import { config } from "@/config/site";
import { audio } from "@/lib/audio/engine";
import {
  canShareFile,
  downloadFile,
  embeddedFontCss,
  grainTexture,
  posterToBlob,
  shareFile,
} from "@/lib/studio/export";
import { buildCaption, type Masks } from "@/lib/wrapped/caption";

import {
  buildPosters,
  FORMATS,
  type Format,
  Poster,
  SWATCHES,
  type SwatchId,
} from "./posters";

/** How big a thumbnail may get inside the carousel, per format. */
const SLIDE_WIDTH: Record<Format, string> = {
  portrait: "min(60cqw, calc(90cqh * 4 / 5))",
  square: "min(66cqw, 90cqh)",
  story: "min(58cqw, calc(90cqh * 9 / 16))",
  wide: "min(80cqw, calc(90cqh * 16 / 9))",
};

interface Prefs {
  format: Format;
  masks: Masks;
  swatch: SwatchId;
  variant: string;
}

/** The studio remounts on every visit; this keeps the last choices for the page's lifetime. */
let remembered: Prefs | null = null;

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string }
  /** rendering took too long for the browser to open the share sheet; one more tap does it */
  | { kind: "ready"; file: File; key: string };

interface Job {
  def: ReturnType<typeof buildPosters>[number];
  format: (typeof FORMATS)[number];
  masks: Masks;
  swatch: (typeof SWATCHES)[number];
}

/** px a pointer travels before it counts as a drag rather than a tap */
const DRAG_SLOP = 8;
/** share of a poster's width a slow drag must cover to move to the next one */
const DRAG_RATIO = 0.18;
/** px per ms; a flick faster than this moves on whatever the distance */
const FLING_VELOCITY = 0.35;
/** quiet time after the last scroll before snapping comes back on */
const SETTLE_MS = 160;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ExportStudio({
  data,
  onReplay,
}: {
  data: Wrapped;
  onReplay: () => void;
}) {
  const posters = useMemo(() => buildPosters(data), [data]);
  const [format, setFormat] = useState<Format>(
    () => remembered?.format ?? "story"
  );
  const [swatchId, setSwatchId] = useState<SwatchId>(
    () => remembered?.swatch ?? "charcoal"
  );
  const [masks, setMasks] = useState<Masks>(
    () => remembered?.masks ?? { money: false, projects: false }
  );
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      posters.findIndex((p) => p.id === remembered?.variant)
    )
  );
  const [grain, setGrain] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [job, setJob] = useState<Job | null>(null);

  const def = posters[active] ?? posters[0];
  const swatch = SWATCHES.find((s) => s.id === swatchId) ?? SWATCHES[0];
  const spec = FORMATS.find((f) => f.id === format) ?? FORMATS[0];
  const selectionKey = `${def.id}-${format}-${swatchId}-${masks.projects}-${masks.money}`;

  useEffect(() => {
    remembered = { format, masks, swatch: swatchId, variant: def.id };
  }, [format, masks, swatchId, def.id]);

  useEffect(() => {
    setGrain(grainTexture());
    // inline the fonts ahead of time, so the first Save is quick
    embeddedFontCss().catch(() => undefined);
  }, []);

  // a changed selection makes a prepared file stale, and clears old messages
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset whenever the selection changes
  useEffect(() => {
    setStatus((s) => (s.kind === "busy" ? s : { kind: "idle" }));
  }, [selectionKey]);

  /* ---------- carousel ---------- */

  const trackRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const scrollToSlide = useCallback((index: number, smooth: boolean) => {
    const track = trackRef.current;
    const slide = track?.querySelectorAll<HTMLElement>("[data-slide]")[index];
    if (!(track && slide)) {
      return;
    }
    track.scrollTo({
      behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
      left: slide.offsetLeft + slide.offsetWidth / 2 - track.clientWidth / 2,
    });
  }, []);

  // keep the chosen poster centred when the format changes the slide size
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-centre on format changes only
  useLayoutEffect(() => {
    scrollToSlide(activeRef.current, false);
  }, [format, scrollToSlide]);

  const frame = useRef(0);
  const onScroll = () => {
    // a landing scroll still under way pushes back turning snapping on again
    if (settle.current !== undefined) {
      releaseSnap();
    }
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track) {
        return;
      }
      const centre = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      track
        .querySelectorAll<HTMLElement>("[data-slide]")
        .forEach((slide, i) => {
          const distance = Math.abs(
            slide.offsetLeft + slide.offsetWidth / 2 - centre
          );
          if (distance < bestDistance) {
            best = i;
            bestDistance = distance;
          }
        });
      setActive(best);
    });
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const select = (index: number) => {
    const clamped = Math.max(0, Math.min(posters.length - 1, index));
    setActive(clamped);
    scrollToSlide(clamped, true);
  };

  /*
   * Swipe: the track follows the finger (or mouse) 1:1 through scrollLeft, then
   * lands on the next poster when the drag went far or fast enough. Owning the
   * gesture instead of leaving it to native touch scrolling keeps it working
   * where nested scrollers misbehave, and lets a mouse drag do the same.
   */
  const drag = useRef<{
    id: number;
    from: number;
    scroll: number;
    startX: number;
    startY: number;
    moving: boolean;
    samples: { t: number; x: number }[];
  } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);

  /** Snapping fights scrollLeft writes, so it is off from the first move until the landing scroll stops. */
  const holdSnap = (track: HTMLElement) => {
    clearTimeout(settle.current);
    settle.current = undefined;
    track.style.scrollSnapType = "none";
  };
  const releaseSnap = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      settle.current = undefined;
      if (trackRef.current && !drag.current) {
        trackRef.current.style.scrollSnapType = "";
      }
    }, SETTLE_MS);
  };

  const onTrackPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    const track = trackRef.current;
    if (!track || event.button > 0 || drag.current) {
      return;
    }
    drag.current = {
      from: activeRef.current,
      id: event.pointerId,
      moving: false,
      samples: [{ t: event.timeStamp, x: event.clientX }],
      scroll: track.scrollLeft,
      startX: event.clientX,
      startY: event.clientY,
    };
  };

  const onTrackPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const track = trackRef.current;
    if (!(d && track) || event.pointerId !== d.id) {
      return;
    }
    const dx = event.clientX - d.startX;
    if (!d.moving) {
      const dy = event.clientY - d.startY;
      if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) {
        return;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.current = null; // a vertical pan, leave it to the page
        return;
      }
      d.moving = true;
      track.setPointerCapture(event.pointerId);
      holdSnap(track);
    }
    track.scrollLeft = d.scroll - dx;
    d.samples.push({ t: event.timeStamp, x: event.clientX });
    if (d.samples.length > 6) {
      d.samples.shift();
    }
  };

  /** A tap on a neighbouring poster brings it to the centre. */
  const tapSlide = (target: EventTarget) => {
    const track = trackRef.current;
    const slide = target instanceof Element && target.closest("[data-slide]");
    if (!(track && slide)) {
      return;
    }
    const i = [...track.querySelectorAll("[data-slide]")].indexOf(slide);
    if (i >= 0 && i !== activeRef.current) {
      holdSnap(track);
      select(i);
      releaseSnap();
    }
  };

  /** Where a drag lands: one poster on from where it began when it went far or fast enough, else the nearest. */
  const landing = (
    d: NonNullable<typeof drag.current>,
    x: number,
    t: number
  ) => {
    const dx = x - d.startX;
    const [first] = d.samples;
    const velocity = t > first.t ? (x - first.x) / (t - first.t) : 0;
    const slideWidth =
      trackRef.current?.querySelector<HTMLElement>("[data-slide]")
        ?.offsetWidth ?? 1;
    const step = dx < 0 ? 1 : -1;
    const flung =
      Math.abs(velocity) > FLING_VELOCITY && Math.sign(velocity) === -step;
    const nearest = activeRef.current;
    // a long drag that already passed a poster lands on the nearest one
    if (nearest !== d.from) {
      return nearest;
    }
    return flung || Math.abs(dx) > slideWidth * DRAG_RATIO
      ? d.from + step
      : nearest;
  };

  const onTrackPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) {
      return;
    }
    drag.current = null;
    if (!d.moving) {
      tapSlide(event.target);
      return;
    }
    select(landing(d, event.clientX, event.timeStamp));
    releaseSnap();
  };

  const onTrackPointerCancel = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) {
      return;
    }
    drag.current = null;
    if (d.moving) {
      select(activeRef.current);
      releaseSnap();
    }
  };

  const onTrackKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      select(active + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(active - 1);
    }
  };

  /* ---------- format tabs ---------- */

  const uid = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (event: React.KeyboardEvent, index: number) => {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      End: FORMATS.length - 1,
      Home: 0,
    };
    const target = moves[event.key];
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    const next = (target + FORMATS.length) % FORMATS.length;
    setFormat(FORMATS[next].id);
    tabRefs.current[next]?.focus();
  };

  /* ---------- export ---------- */

  const exportRef = useRef<HTMLDivElement>(null);
  const mounted = useRef<((node: HTMLDivElement) => void) | null>(null);

  // hand the hidden full-size poster to the waiting export once it is in the DOM
  useEffect(() => {
    const node = exportRef.current;
    const resolve = mounted.current;
    if (!(job && node && resolve)) {
      return;
    }
    mounted.current = null;
    requestAnimationFrame(() => resolve(node));
  }, [job]);

  const fileName = `claude-wrapped-${data.year}-${def.id}-${format}.png`;
  const shareTitle = `My Claude Code Wrapped ${data.year}`;

  const deliver = async (file: File) => {
    if (canShareFile(file)) {
      try {
        const result = await shareFile(file, shareTitle);
        setStatus(
          result === "shared"
            ? { kind: "done", message: "Shared" }
            : { kind: "idle" }
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          setStatus({ file, key: selectionKey, kind: "ready" });
          return;
        }
        downloadFile(file);
        setStatus({ kind: "done", message: "Saved" });
      }
      return;
    }
    downloadFile(file);
    setStatus({ kind: "done", message: "Saved" });
  };

  const save = async () => {
    if (status.kind === "busy") {
      return;
    }
    if (status.kind === "ready" && status.key === selectionKey) {
      await deliver(status.file);
      return;
    }
    setStatus({ kind: "busy" });
    try {
      const node = await new Promise<HTMLDivElement>((resolve) => {
        mounted.current = resolve;
        setJob({ def, format: spec, masks, swatch });
      });
      const blob = await posterToBlob(node, spec.width, spec.height);
      setJob(null);
      audio.sfx("reveal");
      await deliver(new File([blob], fileName, { type: "image/png" }));
    } catch {
      setJob(null);
      setStatus({
        kind: "error",
        message: "Couldn’t render the image. Try again?",
      });
    }
  };

  let saveLabel = "Save image";
  if (status.kind === "busy") {
    saveLabel = "Rendering…";
  } else if (status.kind === "ready") {
    saveLabel = "Share image";
  } else if (status.kind === "done") {
    saveLabel = status.message;
  }

  const caption = () => buildCaption(data, masks, config.url);

  return (
    <div
      className="-mx-[7cqw] flex min-h-0 flex-1 cursor-auto flex-col"
      data-no-tap=""
      data-own-keys=""
    >
      {/* format */}
      <div
        aria-label="Image size"
        className="flex justify-center gap-[1cqw] px-[5cqw]"
        role="tablist"
      >
        {FORMATS.map((f, i) => {
          const selected = f.id === format;
          return (
            <button
              aria-controls={`${uid}-panel`}
              aria-selected={selected}
              className={cn(
                "cursor-pointer rounded-full px-[3cqw] py-[1.6cqw] font-sans font-semibold text-[2.7cqw] uppercase tracking-[0.16em] transition-colors",
                selected ? "bg-ink/10 text-ink" : "text-ink/70 hover:text-ink"
              )}
              id={`${uid}-tab-${f.id}`}
              key={f.id}
              onClick={() => setFormat(f.id)}
              onKeyDown={(event) => onTabKey(event, i)}
              ref={(node) => {
                tabRefs.current[i] = node;
              }}
              role="tab"
              tabIndex={selected ? 0 : -1}
              type="button"
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div
        aria-labelledby={`${uid}-tab-${format}`}
        className="flex min-h-0 flex-1 flex-col"
        id={`${uid}-panel`}
        role="tabpanel"
      >
        {/* carousel */}
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a focusable scroll region; the arrow keys browse its slides. */}
        <section
          aria-label={`Poster styles. ${def.label}, ${active + 1} of ${posters.length}. Use the arrow keys to browse.`}
          aria-roledescription="carousel"
          className="relative mt-[2.4cqw] flex min-h-0 flex-1 cursor-grab touch-pan-y touch-pinch-zoom snap-x snap-mandatory items-center gap-[4cqw] overflow-x-auto overscroll-x-contain [container-type:size] [scrollbar-width:none] focus-visible:outline-offset-[-3px] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
          onDragStart={(event) => event.preventDefault()}
          onKeyDown={onTrackKey}
          onPointerCancel={onTrackPointerCancel}
          onPointerDown={onTrackPointerDown}
          onPointerMove={onTrackPointerMove}
          onPointerUp={onTrackPointerUp}
          onScroll={onScroll}
          ref={trackRef}
          style={{ "--sw": SLIDE_WIDTH[format] } as React.CSSProperties}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard.
          tabIndex={0}
        >
          <div
            aria-hidden="true"
            className="h-px shrink-0"
            style={{ width: "calc(50cqw - var(--sw) / 2 - 4cqw)" }}
          />
          {posters.map((p, i) => (
            <div
              aria-label={`${p.label} poster, ${swatch.label}, ${FORMATS.find((f) => f.id === format)?.label}`}
              className={cn(
                "shrink-0 snap-center overflow-hidden rounded-[1.6cqw] shadow-[0_14px_28px_-18px_rgba(31,30,28,.7)] transition-[opacity,scale] duration-300 motion-reduce:transition-none",
                i === active ? "" : "scale-[.93] opacity-45"
              )}
              data-slide=""
              key={p.id}
              role="img"
              style={{
                aspectRatio: `${spec.width} / ${spec.height}`,
                width: "var(--sw)",
              }}
            >
              <Poster
                className="size-full"
                data={data}
                def={p}
                format={format}
                grain={grain}
                masks={masks}
                swatch={swatch}
              />
            </div>
          ))}
          <div
            aria-hidden="true"
            className="h-px shrink-0"
            style={{ width: "calc(50cqw - var(--sw) / 2 - 4cqw)" }}
          />
        </section>

        {/* style pager & colours */}
        <div className="mt-[3cqw] flex items-center justify-center gap-[3cqw] px-[5cqw]">
          <fieldset
            aria-label="Poster style"
            className="m-0 flex min-w-0 items-center gap-[1.4cqw] border-0 p-0"
          >
            {/*
             * Every pip keeps its label mounted and morphs between dot and pill:
             * the 0fr → 1fr column opens the label's width, so size, padding and
             * colour all travel together instead of the shape snapping mid-fade.
             */}
            {posters.map((p, i) => {
              const on = i === active;
              return (
                <button
                  aria-label={`${p.label} poster`}
                  aria-pressed={on}
                  className={cn(
                    "hitbox-[1.2cqw] grid min-w-[2cqw] cursor-pointer items-center rounded-full font-sans font-semibold text-[2.5cqw] text-ink uppercase leading-none tracking-[0.16em] transition-[grid-template-columns,height,padding,background-color] duration-300 ease-out-expo motion-reduce:transition-none",
                    on
                      ? "h-[5.6cqw] grid-cols-[1fr] bg-ink/10 px-[2.6cqw]"
                      : "h-[2cqw] grid-cols-[0fr] bg-ink/25 px-0 hover:bg-ink/45"
                  )}
                  key={p.id}
                  onClick={() => select(i)}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "min-w-0 overflow-hidden whitespace-nowrap transition-opacity motion-reduce:transition-none",
                      on
                        ? "opacity-100 delay-75 duration-200"
                        : "opacity-0 duration-100"
                    )}
                  >
                    {p.label}
                  </span>
                </button>
              );
            })}
          </fieldset>
          <span aria-hidden="true" className="h-[5cqw] w-px bg-ink/15" />
          <fieldset
            aria-label="Poster colour"
            className="m-0 flex min-w-0 items-center gap-[1.6cqw] border-0 p-0"
          >
            {SWATCHES.map((s) => {
              const on = s.id === swatchId;
              return (
                <button
                  aria-label={s.label}
                  aria-pressed={on}
                  className={cn(
                    "hitbox-[0.8cqw] size-[5cqw] cursor-pointer rounded-full border border-ink/20 transition-shadow",
                    on && "shadow-[0_0_0_2px_#f5f1ea,0_0_0_3.5px_#1f1e1c]"
                  )}
                  key={s.id}
                  onClick={() => setSwatchId(s.id)}
                  style={{ background: s.bg }}
                  title={s.label}
                  type="button"
                />
              );
            })}
          </fieldset>
        </div>
      </div>

      {/* privacy */}
      <div className="mt-[3cqw] flex flex-wrap items-center justify-center gap-x-[5cqw] gap-y-[1.5cqw] px-[5cqw]">
        <Switch
          checked={masks.projects}
          label="Hide project names"
          onChange={(projects) => setMasks((m) => ({ ...m, projects }))}
        />
        <Switch
          checked={masks.money}
          label="Hide $ amounts"
          onChange={(money) => setMasks((m) => ({ ...m, money }))}
        />
      </div>

      {/* actions */}
      <div className="mt-[3.4cqw] flex items-center justify-center gap-[4.5cqw] px-[5cqw]">
        <button
          aria-busy={status.kind === "busy"}
          className="inline-flex h-[10.5cqw] min-w-[30cqw] cursor-pointer items-center justify-center rounded-full bg-clay px-[5cqw] font-sans font-semibold text-[3.5cqw] text-ink transition-[scale,background-color,color] hover:bg-clay-deep hover:text-paper enabled:active:scale-[.97] disabled:cursor-progress"
          disabled={status.kind === "busy"}
          onClick={save}
          type="button"
        >
          {saveLabel}
        </button>
        <CopyButton
          // the label sits in an inline-grid, which stops text decoration from propagating
          className="cursor-pointer font-sans font-semibold text-[3.4cqw] text-ink/80 hover:text-ink [&>span>span]:underline [&>span>span]:decoration-ink/30 [&>span>span]:underline-offset-[0.8cqw]"
          copiedLabel="Copied"
          label="Copy caption"
          text={caption}
        />
        <button
          className="cursor-pointer font-sans font-semibold text-[3.4cqw] text-ink/80 underline decoration-ink/30 underline-offset-[0.8cqw] hover:text-ink"
          onClick={onReplay}
          type="button"
        >
          Replay
        </button>
      </div>
      <p aria-live="polite" className="sr-only" role="status">
        {status.kind === "error" ? status.message : ""}
        {status.kind === "done" ? `${status.message}: ${fileName}` : ""}
        {status.kind === "ready"
          ? "Your image is ready. Press Share image to open the share sheet."
          : ""}
      </p>
      {status.kind === "error" ? (
        <p className="mt-[1.5cqw] text-center font-mono text-[2.5cqw] text-clay-ink">
          {status.message}
        </p>
      ) : null}

      {job
        ? createPortal(
            <div
              aria-hidden="true"
              className="pointer-events-none fixed top-0 left-[-20000px]"
              inert
            >
              <Poster
                data={data}
                def={job.def}
                format={job.format.id}
                grain={grain}
                masks={job.masks}
                ref={exportRef}
                style={{ height: job.format.height, width: job.format.width }}
                swatch={job.swatch}
              />
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

function Switch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      aria-checked={checked}
      className="group inline-flex cursor-pointer items-center gap-[1.8cqw] rounded-full font-sans text-[3cqw] text-ink/75 hover:text-ink"
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
      <span
        aria-hidden="true"
        className="relative h-[4.4cqw] w-[7.6cqw] shrink-0 rounded-full bg-ink/15 transition-colors group-aria-checked:bg-clay"
      >
        <span className="absolute top-[0.6cqw] left-[0.6cqw] size-[3.2cqw] rounded-full bg-paper shadow-[0_1px_2px_rgba(31,30,28,.3)] transition-transform group-aria-checked:translate-x-[3.2cqw] motion-reduce:transition-none" />
      </span>
      {label}
    </button>
  );
}
