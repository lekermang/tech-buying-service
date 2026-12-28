import { normalize } from "./commands.ts";
import type { Task } from "./runtime.ts";

export type Edit = "left" | "right" | "mirror" | "square" | "light" | "dark" | "contrast" | "mono";
export const edits: Record<Edit, string> = {
  left: "Повернуть влево",
  right: "Повернуть вправо",
  mirror: "Отразить",
  square: "Обрезать до квадрата",
  light: "Светлее",
  dark: "Темнее",
  contrast: "Контрастнее",
  mono: "Чёрно-белое",
};
const phrases: Record<string, Edit | "undo" | "reset"> = {
  "поверни вправо": "right",
  "поверни на 90 градусов": "right",
  "поверни по часовой стрелке": "right",
  "поверни влево": "left",
  отрази: "mirror",
  "отрази по горизонтали": "mirror",
  "обрежь до квадрата": "square",
  "сделай квадратным": "square",
  "сделай светлее": "light",
  "сделай ярче": "light",
  осветли: "light",
  затемни: "dark",
  "сделай темнее": "dark",
  "сделай контрастнее": "contrast",
  "сделай черно-белым": "mono",
  "сделай черно белым": "mono",
  "сделай ч/б": "mono",
  "отмени правку": "undo",
  отмени: "undo",
  "верни оригинал": "reset",
};

export function quickEdit(text: string) {
  const key = normalize(text).replace(/\s+(?:фото|снимок|фотографию|картинку|изображение)(?= |$)/u, "");
  return Object.prototype.hasOwnProperty.call(phrases, key) ? phrases[key] : null;
}

export function taskKind(text: string, count: number): Task["kind"] {
  const n = normalize(text);
  if (count) {
    if (
      /^(?:опиши|сравни|объясни|расскажи|оцени|подскажи|что |как |сколько |прочитай|почему |найди)/u.test(n)
    )
      return "vision";
    return /(?:убери|удали|замени|поменяй|исправь|добавь|нарисуй|вырежи|перекрась|сделай|обработай|улучши|ретуш|отредакт|восстанови|размой|сотри|объедини|измени|обрежь|расширь|вставь|создай|поставь|подставь|перенеси)/u.test(
      n,
    )
      ? "edit"
      : "vision";
  }
  return /(?:нарисуй|изобрази|(?:сделай|создай|сгенерируй) (?:мне )?(?:фото|изображение|картин|баннер|постер|иллюстрац|логотип|обложк|афиш))/u.test(
    n,
  )
    ? "generate"
    : "chat";
}

export function sizeFor(width: number, height: number, step?: Edit) {
  const factor = Math.min(1, 2560 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * factor)),
    h = Math.max(1, Math.round(height * factor));
  const s = Math.min(w, h);
  if (step === "square") return [s, s];
  if (step === "left" || step === "right") return [h, w];
  return [w, h];
}

function asBlob(c: HTMLCanvasElement) {
  return new Promise<Blob>((ok, no) =>
    c.toBlob((blob) => (blob ? ok(blob) : no(new Error("export"))), "image/png"),
  );
}

// Round-trip all imports through an isolated canvas. Only raster pixels leave the browser.
export async function renderPhoto(file: Blob, step?: Edit) {
  if (!/^image\/(?:png|jpeg|webp)$/i.test(file.type) || file.size > 32 * 1024 * 1024)
    throw new Error("format");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 52_000_000) throw new Error("resolution");
    const [w, h] = sizeFor(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = sizeFor(bitmap.width, bitmap.height, step);
    const g = canvas.getContext("2d");
    if (!g) throw new Error("canvas");
    g.translate(canvas.width / 2, canvas.height / 2);
    if (step === "right") g.rotate(Math.PI / 2);
    if (step === "left") g.rotate(-Math.PI / 2);
    if (step === "mirror") g.scale(-1, 1);
    g.drawImage(bitmap, -w / 2, -h / 2, w, h);
    if (step === "light" || step === "dark" || step === "contrast" || step === "mono") {
      // Pixel operations also work in browsers without CanvasRenderingContext2D.filter.
      const im = g.getImageData(0, 0, w, h);
      const d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        if (step === "mono") {
          d[i] = d[i + 1] = d[i + 2] = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        } else {
          for (let j = i; j < i + 3; j++) {
            d[j] =
              step === "contrast"
                ? (d[j] - 128) * 1.13 + 128
                : step === "light"
                  ? d[j] * 1.09 + 5
                  : d[j] * 0.9;
          }
        }
      }
      g.putImageData(im, 0, 0);
    }
    return new File([await asBlob(canvas)], "atom.png", { type: "image/png" });
  } finally {
    bitmap.close();
  }
}
