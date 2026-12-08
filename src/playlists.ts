import playlists from "./playlist-picks.json";
import type { Locale } from "./locales";

export type PlaylistId = keyof typeof playlists;
export const playlistIds = Object.keys(playlists) as PlaylistId[];

export function playlistTitle(id: PlaylistId, locale: Locale) {
  return playlists[id].title[locale];
}

export { playlists };
