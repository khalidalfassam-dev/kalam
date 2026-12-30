// The same rules are enforced again by the database.
export const HEARD = /^[\u0621-\u06D3]{2,40}$/, ENGLISH = /^[A-Za-z0-9][A-Za-z0-9 .&-]{0,39}$/;
export const isLookup = (w: string) => /^[A-Za-z][A-Za-z-]{0,39}$/.test(w);
