// ground, bright, pale and middle are the cloth. Pairs are the light and dark versions of a colour on the page.
export const THEMES = {
  plum: { name: "Plum and coral", ground: "#3b0d2c", bright: "#ff6a5b", pale: "#e6cda6", middle: "#a8326a", link: ["#8c1f4f", "#ff9d92"], chart: ["#8c1f4f", "#d4588a"] },
  volta: { name: "Volta blue and gold", ground: "#10244a", bright: "#f2b441", pale: "#f0e2c0", middle: "#2f6fb5", link: ["#1c4f93", "#8fc0ff"], chart: ["#1f5ba8", "#4f8fdc"] },
  forest: { name: "Forest and amber", ground: "#12352a", bright: "#f0a05a", pale: "#e8dcb8", middle: "#3f8468", link: ["#1f6b4e", "#8fd6b4"], chart: ["#0f7a52", "#35a072"] },
  kente: { name: "Kente gold", ground: "#3a2206", bright: "#f0b429", pale: "#f4e3bd", middle: "#b4571f", link: ["#8a4a08", "#f5c46a"], chart: ["#a8560a", "#cf8228"] },
  laterite: { name: "Laterite red", ground: "#4f1014", bright: "#f3a65a", pale: "#f7e2c4", middle: "#c4412b", link: ["#a3221f", "#ff9f8a"], chart: ["#b32d22", "#dc6350"] },
  lagoon: { name: "Lagoon teal", ground: "#0b363d", bright: "#ff8a6b", pale: "#f3e3c3", middle: "#1d7a80", link: ["#0f6670", "#7fd3da"], chart: ["#c2502f", "#1f9cab"] },
} as const;
export type Dye = keyof typeof THEMES;
export const isDye = (x: string): x is Dye => Object.hasOwn(THEMES, x);
const pick = (x: string) => THEMES[isDye(x) ? x : "plum"];
export const dyeOf = (x: string) => { const d = pick(x); return [d.ground, d.bright, d.pale, d.middle] as const; };
/** The page colours for a school. Only the fixed values above ever reach the stylesheet. */
export function themeCss(x: string) {
  const d = pick(x), mix = (n: number, to: string) => `color-mix(in srgb,${d.ground} ${n}%,${to})`;
  const page = d === THEMES.plum ? "" : `--bg:light-dark(${mix(3, "#fff")},${mix(28, "#060606")});--ink:light-dark(${mix(55, "#000")},#f5f1ea);--soft:light-dark(${mix(35, "#6a6a6a")},#b9b6b0);--panel:light-dark(#fff,${mix(46, "#0a0a0a")});--line:light-dark(${mix(12, "#fff")},${mix(72, "#777")});--wash:light-dark(${mix(8, "#fff")},${mix(78, "#333")});`;
  return `:root{--plum:${d.ground};--coral:${d.bright};--champ:${d.pale};--rose:${d.middle};--btn:light-dark(${d.ground},${d.pale});--onbtn:light-dark(#fff,${d.ground});--link:light-dark(${d.link.join()});--chart:light-dark(${d.chart.join()});${page}}`;
}
