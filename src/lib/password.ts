import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(password.normalize("NFKC"), salt, 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}
export async function checkPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":").map((x) => Buffer.from(x, "hex"));
  return !!salt && !!key && timingSafeEqual(await derive(password, salt), key);
}
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
export const temporaryPassword = () =>
  Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? "-" : "") + LETTERS[randomInt(LETTERS.length)]).join("");
