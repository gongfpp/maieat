import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { Icon } from "./Icon";
import type { PosterImage } from "./poster";

type Image = PosterImage & { url: string };

function Surface({ image, onError, full = false }: { image: Image; onError: () => void; full?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  function zoom(value: number, x?: number, y?: number) {
    const el = frame.current!;
    const next = Math.min(6, Math.max(1, value));
    const ratio = next / scaleRef.current;
    const cx = x ?? el.clientWidth / 2;
    const cy = y ?? el.clientHeight / 2;
    const left = (el.scrollLeft + cx) * ratio - cx;
    const top = (el.scrollTop + cy) * ratio - cy;
    scaleRef.current = next;
    setScale(next);
    el.style.setProperty("--zoom", String(next));
    // Force layout flush so scrollWidth/scrollHeight reflect the new --zoom before scrolling.
    void el.offsetWidth;
    el.scrollTo(left, top);
  }

  useLayoutEffect(() => {
    if (full && frame.current!.clientWidth < 600) zoom(Math.min(2, image.width / frame.current!.clientWidth), 0, 0);
  }, [full, image.width]);

  useEffect(() => {
    const el = frame.current!;
    function move(event: TouchEvent) {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      const [a,b] = Array.from(event.touches);
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const start = pinch.current ??= { distance, zoom: scaleRef.current };
      const rect = el.getBoundingClientRect();
      if (start.distance) zoom(start.zoom * distance / start.distance,
        (a.clientX + b.clientX) / 2 - rect.left, (a.clientY + b.clientY) / 2 - rect.top);
    }
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const delta = event.deltaY < 0 ? 0.35 : -0.35;
      zoom(scaleRef.current + delta, event.clientX - rect.left, event.clientY - rect.top);
    }
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("touchmove", move);
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  const readZoom = () => {
    const el = frame.current;
    if (!el) return 1.8;
    const cardTargetWidth = image.width <= 760 ? 660 : image.width <= 1100 ? 484 : 464;
    const columnFit = image.width / cardTargetWidth;
    const nativeRatio = image.width / Math.max(1, el.clientWidth);
    return Math.min(3.5, Math.max(1, Math.min(nativeRatio, columnFit)));
  };
  const nativeZoom = () => {
    const el = frame.current;
    if (!el) return 2;
    return Math.min(6, Math.max(1, image.width / Math.max(1, el.clientWidth)));
  };

  function enterReadingMode() {
    const el = frame.current!;
    const targetScale = readZoom();
    if (scaleRef.current <= 1.05 || image.width <= 760) {
      // Align directly to the top-left of the first card instead of zooming into the gutter between columns.
      scaleRef.current = targetScale;
      setScale(targetScale);
      el.style.setProperty("--zoom", String(targetScale));
      void el.offsetWidth;
      const renderedWidth = el.clientWidth * targetScale;
      const pxRatio = renderedWidth / Math.max(1, image.width);
      const scrollX = targetScale <= 1.01 ? 0 : Math.max(0, Math.round(14 * pxRatio));
      el.scrollTo(scrollX, 0);
      return;
    }
    zoom(targetScale);
  }

  return <>
    <div className="zoom-controls">
      <button type="button" aria-pressed={scale === 1} onClick={() => zoom(1)}>{t("整图")}</button>
      <button type="button" aria-pressed={scale > 1 && Math.abs(scale - nativeZoom()) > 0.15} onClick={enterReadingMode}>{t("阅读")}</button>
      <button type="button" aria-pressed={scale > 1 && Math.abs(scale - nativeZoom()) <= 0.15} onClick={() => zoom(nativeZoom())}>{t("原尺寸")}</button>
      <button type="button" aria-label={t("缩小")} disabled={scale <= 1} onClick={() => zoom(scale - .5)}>−</button>
      <span>{Math.round(scale * 100)}%</span>
      <button type="button" aria-label={t("放大")} disabled={scale >= 6} onClick={() => zoom(scale + .5)}>+</button>
    </div>
    <div ref={frame} className="zoom-frame" data-zoomed={scale > 1}
      onDoubleClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const target = scaleRef.current > 1 ? 1 : Math.max(2, image.width / event.currentTarget.clientWidth);
        zoom(target, event.clientX - rect.left, event.clientY - rect.top);
      }}
      onTouchEnd={() => { pinch.current = null; }} onTouchCancel={() => { pinch.current = null; }}
      onPointerDown={event => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start) event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY);
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <img className="poster-preview" key={image.url} src={image.url} alt={t("推荐清单导出预览")}
        width={image.width} height={image.height} draggable={false} onError={onError} />
    </div>
  </>;
}

export function PosterViewer({ image, pending, onError }: { image: Image; pending: boolean; onError: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <section className="viewer" aria-busy={pending}>
    <div className="viewer-head">
      <span>PNG · {image.width} × {image.height} px</span>
      <button className="zoom-full" type="button" disabled={pending} onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <Icon name="expand" size={15}/>{t("全屏")}
      </button>
    </div>
    <Surface image={image} onError={onError}/>
    <dialog className="full-preview" ref={dialog} onClose={() => setOpen(false)} aria-label={t("全屏")}>
      <div className="viewer-head">
        <a href={image.url} target="_blank" rel="noreferrer">{t("查看推荐图原图")} ↗</a>
        <button type="button" onClick={() => dialog.current?.close()}><Icon name="close"/>{t("关闭")}</button>
      </div>
      {open && <Surface image={image} onError={onError} full/>}
    </dialog>
  </section>;
}
