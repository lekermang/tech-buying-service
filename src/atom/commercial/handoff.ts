export type AtomHandoff = {text?: string; files?: File[]};
let pending: AtomHandoff | undefined;
export function setAtomHandoff(next: AtomHandoff) {
  pending = {text: next.text?.trim().slice(0,5000), files: next.files?.slice(0,4)};
}
export function takeAtomHandoff(): AtomHandoff {
  const request = pending;
  pending = undefined;
  return request ?? {};
}
