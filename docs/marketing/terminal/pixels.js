// Static version of the landing page's seeded HeroBars composition.
let seed = 20260928;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const palette = [
  "#1db38a",
  "#1db38a",
  "#1db38a",
  "#1db38a",
  "#3fd1a6",
  "#3fd1a6",
  "#9df3d8",
  "#ffffff",
  "#0f6b52",
  "#0f6b52",
  "#083d2f",
];
const pixels = document.querySelector(".pixels");
for (let x = 0; x < 60; x++) {
  const inner = x / 59,
    count = 3 + Math.floor(rand() * 5);
  for (let j = 0; j < count; j++) {
    const h = 8 * Math.round(1 + rand() * 24 * (1 - inner * 0.6));
    const y =
      8 *
      Math.round((310 + (rand() - 0.5) * 600 * (1 - inner * 0.5) - h / 2) / 8);
    const bar = document.createElement("i");
    Object.assign(bar.style, {
      right: x * 11 + "px",
      top: y + "px",
      height: h + "px",
      background: palette[Math.floor(rand() * 11)],
      opacity: (0.4 + rand() * 0.6) * (1 - inner * 0.5),
    });
    pixels.append(bar);
  }
}
