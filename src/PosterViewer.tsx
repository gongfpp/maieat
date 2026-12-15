import { useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { Icon } from "./Icon";
import type { PosterImage } from "./poster";

type Image = PosterImage & { url: string };
type Mode = "fit" | "read" | "native" | "free";
interface Position { mode: Mode; scale: number; column: number; center: number; top: number }
const start: Position = { mode: "fit", scale: 1, column: 0, center: .5, top: 0 };
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

function Surface({ image, onError, active, position, full = false }: {
  image: Image; onError: () => void; active: boolean; position: { current: Position }; full?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [view, setView] = useState(start);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const beforeDetail = useRef<Position | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);
  const { columns, columnStep, width, cards } = image;

  function columnCenter(column: number) {
    return .5 + (column - (columns - 1) / 2) * columnStep / width;
  }

  // Positions are fractions of the PNG. The embedded and fullscreen frames have different sizes.
  function apply(next: Position) {
    const el = frame.current;
    const img = imgRef.current;
    if (!el || !img || el.clientWidth <= 0) return;
    const readScale = columns >= 4 ? Math.min(width / columnStep, 2.5) : width / columnStep;
    const rawScale = next.mode === "read" ? readScale
      : next.mode === "native" ? width / el.clientWidth : next.scale;
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? Math.max(1, Math.min(6, rawScale)) : 1;
    const center = next.mode === "read" ? columnCenter(next.column) : next.center;
    const value = { ...next, scale, center };
    el.style.setProperty("--zoom", String(scale));
    if (img.offsetWidth > 0 && img.offsetHeight > 0) {
      el.scrollTo(Math.round(center * img.offsetWidth - el.clientWidth / 2), next.top * img.offsetHeight);
      value.top = el.scrollTop / img.offsetHeight;
    }
    position.current = value;
    setView(value);
  }

  function choose(mode: Mode, column = position.current.column) {
    beforeDetail.current = null;
    const prev = position.current;
    apply({ ...prev, mode, column, scale: 1, center: mode === "fit" ? .5 : prev.center });
  }

  function zoom(scale: number, x?: number, y?: number) {
    const el = frame.current;
    const img = imgRef.current;
    if (!el || !img || el.clientWidth <= 0 || img.offsetWidth <= 0 || img.offsetHeight <= 0) return;
    const cx = x ?? el.clientWidth / 2;
    const cy = y ?? el.clientHeight / 2;
    const next = Math.max(1, Math.min(6, scale));
    beforeDetail.current = null;
    apply({ ...position.current, mode: next === 1 ? "fit" : "free", scale: next,
      center: (el.scrollLeft + cx) / img.offsetWidth + (.5 - cx / el.clientWidth) / next,
      top: (el.scrollTop + cy) / img.offsetHeight - cy * width / (el.clientWidth * next * image.height) });
  }

  function detail(x: number, y: number) {
    if (beforeDetail.current) {
      apply(beforeDetail.current);
      beforeDetail.current = null;
      return;
    }
    const el = frame.current!;
    const rect = el.querySelector("img")!.getBoundingClientRect();
    const px = (x - rect.left) * width / rect.width;
    const py = (y - rect.top) * image.height / rect.height;
    const card = cards.find(c => px >= c.x && px <= c.x + c.width && py >= c.y && py <= c.y + c.height);
    const previous = position.current;
    // Short groups can span more than one column. Show the entire tapped card.
    const cardScale = card ? width / (card.width + 12) : 1;
    if (card && (cardScale > previous.scale * 1.2 || (previous.mode === "read" && cardScale < previous.scale * .95))) {
      apply({ ...previous, mode: "free", scale: cardScale,
        top: Math.max(0, card.y - 8) / image.height, center: (card.x + card.width / 2) / width });
    } else {
      const bounds = el.getBoundingClientRect();
      zoom(previous.scale > 3.5 ? 1 : Math.max(2, previous.scale * 1.65), x - bounds.left, y - bounds.top);
    }
    beforeDetail.current = previous;
  }

  useLayoutEffect(() => {
    if (!active) return;
    const el = frame.current!;
    const current = position.current;
    if (full && current.mode === "fit" && el.clientWidth < 600) {
      if (columns >= 4) apply({ ...current, mode: "free", scale: 2, center: 0.25, top: 0 });
      else choose("read", 0);
    } else apply(current);
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && lastWidth !== el.clientWidth) {
        lastWidth = el.clientWidth;
        apply(position.current);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, full, image.url]);

  useLayoutEffect(() => {
    if (!active) return;
    const el = frame.current!;
    let timer: number;
    let pinchRaf = 0;
    let pendingPinch: { scale: number; x: number; y: number } | null = null;
    let touching = false;
    let pinch: { distance: number; scale: number } | null = null;
    let finger: { x: number; y: number; time: number } | null = null;
    const settle = () => {
      window.clearTimeout(timer);
      if (touching || drag.current || position.current.mode !== "read") return;
      timer = window.setTimeout(() => {
        const pos = position.current;
        const img = imgRef.current;
        if (pos.mode !== "read" || touching || drag.current || !img || !img.offsetWidth) return;
        const left = columnCenter(pos.column) * img.offsetWidth - el.clientWidth / 2;
        if (Math.abs(left - el.scrollLeft) > 1) el.scrollLeft = Math.round(left);
      }, 120);
    };
    const scroll = () => {
      const img = imgRef.current;
      if (!img || !img.offsetWidth || !img.offsetHeight) return;
      const center = (el.scrollLeft + el.clientWidth / 2) / img.offsetWidth;
      const column = clamp(Math.round((center - .5) * width / columnStep + (columns - 1) / 2), columns - 1);
      if (column !== position.current.column) setView(prev => ({ ...prev, column }));
      position.current = { ...position.current, center, column, top: el.scrollTop / img.offsetHeight };
      settle();
    };
    function touchStart(event: TouchEvent) {
      touching = true;
      const [a, b] = Array.from(event.touches);
      finger = b ? null : { x: a.clientX, y: a.clientY, time: event.timeStamp };
      if (b) {
        lastTap.current = null;
        pinch = { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), scale: position.current.scale };
      }
    }
    function touchMove(event: TouchEvent) {
      if (!pinch?.distance || event.touches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      const [a, b] = Array.from(event.touches);
      const rect = el.getBoundingClientRect();
      pendingPinch = {
        scale: pinch.scale * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.distance,
        x: (a.clientX + b.clientX) / 2 - rect.left,
        y: (a.clientY + b.clientY) / 2 - rect.top,
      };
      if (!pinchRaf) {
        pinchRaf = requestAnimationFrame(() => {
          pinchRaf = 0;
          const next = pendingPinch;
          pendingPinch = null;
          if (next) zoom(next.scale, next.x, next.y);
        });
      }
    }
    function touchEnd(event: TouchEvent) {
      touching = event.touches.length > 0;
      if (pinchRaf) { cancelAnimationFrame(pinchRaf); pinchRaf = 0; }
      pendingPinch = null;
      const point = event.changedTouches[0];
      if (event.type === "touchend" && finger && point && event.timeStamp - finger.time < 300 &&
        Math.hypot(point.clientX - finger.x, point.clientY - finger.y) < 10) {
        const prev = lastTap.current;
        if (prev && event.timeStamp - prev.time < 330 && Math.hypot(prev.x - finger.x, prev.y - finger.y) < 32) {
          if (event.cancelable) event.preventDefault();
          detail(finger.x, finger.y);
          lastTap.current = null;
        } else lastTap.current = finger;
      } else lastTap.current = null;
      finger = pinch = null;
      settle();
    }
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      zoom(position.current.scale + (event.deltaY < 0 ? .35 : -.35), event.clientX - rect.left, event.clientY - rect.top);
    }
    function settleDrag() { drag.current = null; settle(); }
    el.addEventListener("scroll", scroll, { passive: true });
    el.addEventListener("lostpointercapture", settleDrag);
    el.addEventListener("touchstart", touchStart, { passive: true });
    el.addEventListener("touchmove", touchMove, { passive: false });
    el.addEventListener("touchend", touchEnd, { passive: false });
    el.addEventListener("touchcancel", touchEnd);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.clearTimeout(timer);
      if (pinchRaf) cancelAnimationFrame(pinchRaf);
      el.removeEventListener("scroll", scroll);
      el.removeEventListener("lostpointercapture", settleDrag);
      el.removeEventListener("touchstart", touchStart);
      el.removeEventListener("touchmove", touchMove);
      el.removeEventListener("touchend", touchEnd);
      el.removeEventListener("touchcancel", touchEnd);
      el.removeEventListener("wheel", wheel);
    };
  }, [active, image.url]);

  const { mode, scale, column } = view;
  return <>
    <div className="zoom-controls">
      <button type="button" aria-pressed={mode === "fit"} onClick={() => choose("fit")}>{t("整图")}</button>
      <button type="button" aria-pressed={mode === "read"} onClick={() => choose("read", mode === "fit" ? 0 : column)}>{t("阅读")}</button>
      <button type="button" aria-pressed={mode === "native"} onClick={() => choose("native")}>{t("原尺寸")}</button>
      <button type="button" aria-label={t("缩小")} disabled={scale <= 1} onClick={() => zoom(scale - .5)}>−</button>
      <span>{Math.round(scale * 100)}%</span>
      <button type="button" aria-label={t("放大")} disabled={scale >= 6} onClick={() => zoom(scale + .5)}>+</button>
      {mode === "read" && columns > 1 && <div className="column-controls">
        <button type="button" aria-label={t("上一列")} disabled={!column} onClick={() => choose("read", column - 1)}><Icon name="arrow" /></button>
        <span aria-live="polite">{t("第 {n} 列，共 {total} 列", { n: column + 1, total: columns })}</span>
        <button type="button" aria-label={t("下一列")} disabled={column === columns - 1} onClick={() => choose("read", column + 1)}><Icon name="arrow"/></button>
      </div>}
    </div>
    <div ref={frame} className="zoom-frame" data-zoomed={scale > 1} data-mode={mode}
      tabIndex={0} aria-label={t("推荐清单导出预览")}
      onKeyDown={event => {
        if (mode !== "read" || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        choose("read", clamp(column + (event.key === "ArrowRight" ? 1 : -1), columns - 1));
      }}
      onDoubleClick={event => detail(event.clientX, event.clientY)}
      onPointerDown={event => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start) event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY);
      }}>
      <div className="poster-sheet">
        <img ref={imgRef} className="poster-preview" src={image.url} alt={t("推荐清单导出预览")}
          width={image.width} height={image.height} draggable={false} onError={onError} />
        {!full && cards.slice(0, 12).map((c, i) => <i key={i} aria-hidden="true" style={{
          top: c.y / image.height * 100 + "%", left: c.x / width * 100 + "%",
          width: c.width / width * 100 + "%", height: c.height / image.height * 100 + "%",
          animationDelay: i * 9 + "ms",
        }}/>)}
      </div>
    </div>
  </>;
}

export function PosterViewer({ image, pending, onError }: { image: Image; pending: boolean; onError: () => void }) {
  const position = useRef(start);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <section className="viewer" aria-busy={pending}>
    <div className="viewer-head">
      <span>PNG · {image.width} × {image.height} px</span>
      <button className="zoom-full" type="button" disabled={pending} onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <Icon name="expand" size={15}/>{t("全屏")}
      </button>
    </div>
    <Surface position={position} active={!open} image={image} onError={onError}/>
    <dialog className="full-preview" ref={dialog} onClose={() => setOpen(false)} aria-label={t("全屏")}>
      <div className="viewer-head">
        <a href={image.url} target="_blank" rel="noreferrer">{t("查看推荐图原图")} ↗</a>
        <button type="button" onClick={() => dialog.current?.close()}><Icon name="close"/>{t("关闭")}</button>
      </div>
      {open && <Surface position={position} active image={image} onError={onError} full/>}
    </dialog>
  </section>;
}
