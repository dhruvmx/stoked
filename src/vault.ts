// Local account envelopes are authenticated before workspace IDs are available.
const utf8 = new TextEncoder();
function base64(bytes: Uint8Array) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(raw);
}
function decode(text: string) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
export type Space = {
  id: string;
  name: string;
  keys: Record<string, string>;
  models: Record<string, string>;
};
export type Account = { email: string; spaces: Space[]; current: string };
export type Session = {
  id: string;
  key: CryptoKey;
  salt: string;
  account: Account;
  previous: string | null;
};
export function makeSpace(name: string): Space {
  name = name.trim();
  if (!name || name.length > 48)
    throw Error("Enter a workspace name of 1–48 characters.");
  return { id: crypto.randomUUID(), name, keys: {}, models: {} };
}
export async function accountId(email: string) {
  return (
    "stoked.user." +
    base64(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          utf8.encode(email.trim().toLowerCase()),
        ),
      ),
    )
  );
}
export async function seal(key: CryptoKey, context: string, data: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const result = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(context) },
    key,
    utf8.encode(data),
  );
  return base64(iv) + "." + base64(new Uint8Array(result));
}
export async function unlock(key: CryptoKey, context: string, box: string) {
  const [iv, body] = box.split(".");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(iv), additionalData: utf8.encode(context) },
      key,
      decode(body),
    ),
  );
}
export async function authenticate(
  email: string,
  password: string,
  previous: string | null,
  create?: string,
): Promise<Session> {
  email = email.trim().toLowerCase();
  const id = await accountId(email);
  if (create !== undefined && previous)
    throw Error("This local account already exists. Sign in instead.");
  if (create !== undefined && password.length < 12)
    throw Error("Use at least 12 characters.");
  const salt = previous
    ? previous.split(":")[0]
    : base64(crypto.getRandomValues(new Uint8Array(16)));
  const secret = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: decode(salt), iterations: 600000 },
    secret,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  let account: Account;
  if (create !== undefined) {
    const space = makeSpace(create);
    account = { email, spaces: [space], current: space.id };
  } else {
    try {
      if (!previous) throw Error();
      account = JSON.parse(await unlock(key, id, previous.split(":")[1]));
      if (account.email !== email) throw Error();
    } catch {
      throw Error("Email or password incorrect for this local profile.");
    }
  }
  return { id, key, salt, account, previous };
}
export async function envelope(s: Session) {
  return s.salt + ":" + (await seal(s.key, s.id, JSON.stringify(s.account)));
}
