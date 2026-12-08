import { useState } from "react";
import type { ChartEntry } from "./catalog";
import { jacketUrl } from "./jackets";

export function Jacket({ entry }: { entry: Pick<ChartEntry, "title" | "region" | "songId"> }) {
  const [image, setImage] = useState<{ url: string; loaded: boolean }>();
  const url = jacketUrl(entry);
  const character = Array.from(entry.title.trim())[0] ?? "♪";

  return (
    <span className="jacket">
      <span aria-hidden="true">{character}</span>
      {url && !(image?.url === url && !image.loaded) && (
        <img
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
