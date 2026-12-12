const paths = {
  menu: "M4 6h16M4 12h16M4 18h16",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0",
  sliders: "M4 7h4m4 0h8M4 17h8m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  upload: "M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6",
  photo: "M3 4h18v16H3ZM3 16l5-5 5 5 3-3 5 5M16 9h.01",
  list: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  note: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  down: "m6 9 6 6 6-6",
  expand: "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",
  close: "M6 6l12 12M18 6 6 18",
  check: "m4 12 5 5L20 6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  copy: "M8 8h12v13H8ZM4 16H3V3h12v1",
  share: "M6 12 18 5M6 12l12 7M7 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM22 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm0 14a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
};

export function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
