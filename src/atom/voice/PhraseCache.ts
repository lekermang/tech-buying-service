const STANDARD = new Set(
  [
    "Не получилось ответить. Повторите, пожалуйста.",
    "Пока нечего повторить.",
    "Этот раздел сейчас недоступен.",
    "Открываю.",
  ].map(normalizePhrase),
);

export function normalizePhrase(text: string) {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isStandardPhrase(text: string) {
  return STANDARD.has(normalizePhrase(text));
}

export class PhraseCache<T> {
  private items = new Map<string, T>();
  readonly limit: number;

  constructor(limit = 16) {
    this.limit = limit;
  }

  get(text: string) {
    if (!isStandardPhrase(text)) return undefined;
    return this.items.get(normalizePhrase(text));
  }

  set(text: string, value: T) {
    if (!isStandardPhrase(text)) return false;
    const key = normalizePhrase(text);
    if (this.items.has(key)) this.items.delete(key);
    this.items.set(key, value);
    while (this.items.size > this.limit) {
      const first = this.items.keys().next().value;
      if (first == null) break;
      this.items.delete(first);
    }
    return true;
  }

  clear() {
    this.items.clear();
  }

  get size() {
    return this.items.size;
  }
}
