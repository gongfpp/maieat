import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChartEntry } from "./catalog";
import { jacketUrl, loadJackets } from "./jackets";

export function Jacket({ entry }: { entry: Pick<ChartEntry, "title" | "region" | "songId"> }) {
  const [image, setImage] = useState<{ url: string; loaded: boolean }>();
  const imgRef = useRef<HTMLImageElement>(null);
  const url = jacketUrl(entry);
  const [, refresh] = useState(0);
  useEffect(() => {
    if (url) return;
    let active = true;
    void loadJackets(entry.region).then(() => {
      if (active && jacketUrl(entry)) refresh(n => n + 1);
    });
    return () => { active = false; };
  }, [entry.region, entry.songId, url]);
  const character = Array.from(entry.title.trim())[0] ?? "♪";

  useLayoutEffect(() => {
    const el = imgRef.current;
    if (url && el && el.complete && el.naturalWidth > 0) {
      setImage((current) => (current?.url === url && current.loaded ? current : { url, loaded: true }));
    }
  }, [url]);

  return (
    <span className="jacket">
      <span aria-hidden="true">{character}</span>
      {url && !(image?.url === url && !image.loaded) && (
        <img
          ref={imgRef}
          src={url}
          alt={entry.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          data-loaded={image?.url === url && image.loaded}
          onLoad={() => setImage({ url, loaded: true })}
          onError={() => setImage({ url, loaded: false })}
        />
      )}
    </span>
  );
}
