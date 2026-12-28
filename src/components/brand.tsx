import { themeCss } from "@/lib/themes";
/** Colours the whole page for one school. */
export const SchoolTheme = ({ dye }: { dye: string }) => <style>{themeCss(dye)}</style>;
// eslint-disable-next-line @next/next/no-img-element
export const Crest = ({ src }: { src: string | null }) => (src ? <img className="crest" src={src} alt="" /> : null);
