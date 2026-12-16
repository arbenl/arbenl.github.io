const icons: Record<string, string> = {
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  qr: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h3v3h4m0-3v1m-7 2v4h3m4-1v1",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18",
  play: "M4 4h16v16H4ZM10 9l5 3-5 3Z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  go: "m9 6 6 6-6 6",
  chart: "M4 20V10m6 10V4m6 16v-7m5 7H2",
  check: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M9 15l2 2 4-4",
  file: "M6 3h8l5 5v13H6ZM14 3v6h5M9 13h7m-7 4h5",
  send: "M3 10 21 3l-7 18-3-8-8-3Zm8 3L21 3",
  user: "M5 21v-2a7 6 0 0 1 14 0v2M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  cap: "m2 9 10-5 10 5-10 5L2 9Zm4 3v5q6 5 12 0v-5m4-3v7",
  menu: "M3 6h18M3 12h18M3 18h18",
  screen: "M3 4h18v13H3Zm9 13v4m-4 0h8",
  calendar: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15h1m5 0h1",
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}
