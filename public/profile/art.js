// Pixel art for the project cards, kept from the live profile.
const rect = (x, y, w, h, color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
const path = (d, color) => `<path d="${d}" fill="${color}"/>`;
const star = (x, y, s, color) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${path("M2 0h1v2h2v1H3v2H2V3H0V2h2z", color)}</g>`;
function cityArt() {
  const win = (x, y) => rect(x, y, 6, 6, "#fff6dd");
  return (
    rect(58, 46, 26, 54, "#8fb9a4") +
    rect(86, 32, 30, 68, "#6fa287") +
    rect(118, 52, 24, 48, "#8fb9a4") +
    path("M58 46h26l-5-7H63z", "#1b4534") +
    path("M86 32h30l-6-8H92z", "#1b4534") +
    path("M118 52h24l-5-6h-14z", "#1b4534") +
    rect(52, 62, 34, 38, "#245b43") +
    rect(88, 48, 40, 52, "#2f6d52") +
    rect(130, 66, 30, 34, "#245b43") +
    path("M52 62h34l-6-7H58z", "#1b4534") +
    path("M88 48h40l-7-8H95z", "#1b4534") +
    path("M130 66h30l-6-6h-18z", "#1b4534") +
    win(58, 70) + win(70, 70) + win(58, 82) + win(70, 82) +
    win(96, 58) + win(108, 58) + win(96, 70) + win(108, 70) + win(102, 82) +
    win(136, 74) + win(148, 74) + win(136, 86) + win(148, 86) +
    rect(160, 44, 12, 56, "#245b43") +
    path("M160 44h12l-6-8z", "#f4c65e") +
    rect(165, 26, 2, 12, "#242938") +
    rect(167, 26, 8, 5, "#f4c65e") +
    rect(42, 22, 6, 3, "#f4c65e") + rect(38, 25, 14, 3, "#f4c65e") + rect(35, 28, 20, 7, "#f4c65e") + rect(38, 35, 14, 3, "#f4c65e") + rect(42, 38, 6, 3, "#f4c65e") +
    rect(44, 98, 140, 5, "#242938")
  );
}
function calcArt() {
  return (
    '<g transform="rotate(-7 110 56)">' +
    path("M84 7h51v5h5v91h-5v5H81v-5h-5V14h8z", "#242e48") +
    rect(81, 14, 53, 87, "#5b77b3") +
    rect(84, 17, 47, 80, "#819ad3") +
    rect(87, 22, 41, 23, "#29334d") +
    rect(90, 25, 35, 16, "#ccedd9") +
    '<text x="95" y="38" font-size="14" font-family="monospace" font-weight="bold" fill="#31445b">7+5</text>' +
    Array.from({ length: 12 }, (_, i) =>
      rect(
        87 + (i % 3) * 14,
        51 + Math.floor(i / 3) * 11,
        10,
        7,
        i % 3 === 2 ? "#ffca75" : "#e2ebf8",
      ),
    ).join("") +
    "</g>"
  );
}
function paletteArt() {
  return (
    path(
      "M64 22h12v-8h19V8h30v5h16v8h11v11h8v25h-8v11h-19v-5h-13v8h9v14h-6v10h-26v-5H81v-8H69V70H59V52h-5V33h10z",
      "#383043",
    ) +
    path(
      "M67 26h13v-8h18v-6h24v6h17v8h10v10h7v18h-8v10h-14v-6h-18v17h8v10h-6v6H99v-5H83v-9H73V67H64V50h-6V36h9z",
      "#ffe5ad",
    ) +
    [
      [78, 30, "#ec7772"],
      [100, 19, "#ffbc52"],
      [124, 26, "#7bc583"],
      [67, 51, "#7b9ee7"],
      [84, 69, "#be90d4"],
    ]
      .map(([x, y, c]) => rect(x, y, 12, 13, c))
      .join("") +
    '<g transform="rotate(38 132 62)">' +
    rect(129, 17, 9, 63, "#353146") +
    rect(131, 18, 5, 49, "#9763af") +
    rect(128, 68, 11, 12, "#d5d8e6") +
    path("M128 79h11v12h-4v8h-8V85z", "#51405b") +
    "</g>"
  );
}
function memoryArt() {
  return [
    [64, 29, -11, "#f6f3df", "#749bd0"],
    [112, 18, 9, "#faf7df", "#df7a67"],
  ]
    .map(
      ([x, y, r, b, c]) =>
        `<g transform="translate(${x} ${y}) rotate(${r} 23 32)">${rect(3, 4, 44, 66, "#795f38")}${rect(0, 0, 45, 65, "#34343d")}${rect(3, 3, 39, 59, b)}${rect(6, 6, 33, 53, c)}${path("M11 22h8v5h5v-5h8v12h-5v5h-5v5h-3v-5h-5v-5h-3z", "#fff1cc")}</g>`,
    )
    .join("");
}
