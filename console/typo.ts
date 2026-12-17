/** CONSOLE-2 part B: does this address look mistyped? Compares its domain with the common ones; one letter off, missing, extra or swapped. Pure. */
const KNOWN = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'comcast.net', 'msn.com', 'live.com', 'ymail.com', 'att.net', 'verizon.net', 'sbcglobal.net', 'protonmail.com', 'me.com', 'mac.com', 'mail.com', 'email.com', 'gmx.com', 'bellsouth.net', 'cox.net'];
const CHECKED = KNOWN.slice(0, 7).concat('sbcglobal.net', 'bellsouth.net', 'verizon.net', 'protonmail.com');
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** The address it was probably meant to be, or null. A real domain is never questioned. */
export function likelyTypo(email: string): string | null {
  const at = email.lastIndexOf('@'); if (at < 1) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  if (KNOWN.includes(domain)) return null;
  const meant = CHECKED.find(k => oneOff(domain, k));
  return meant ? email.slice(0, at + 1) + meant : null;
}
