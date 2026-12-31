import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Contrast,
  Crop,
  Download,
  FlipHorizontal,
  ImagePlus,
  LoaderCircle,
  Moon,
  Plus,
  RotateCcw,
  RotateCw,
  Square,
  Sun,
  SunMoon,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { atom, type Line } from "./runtime";
import { AtomOrb } from "./Orb";
import { useAtomPage } from "./useAtomPage";
import { edits, quickEdit, renderPhoto, taskKind, type Edit } from "./photo";
import { clearDNA, loadDNA, saveDNA } from "./personality/PersonalDNA";
import { AtomVision } from "./vision/AtomVision";
import "./workspace.css";

const symbols = {
  left: RotateCcw,
  right: RotateCw,
  mirror: FlipHorizontal,
  square: Crop,
  light: Sun,
  dark: Moon,
  contrast: Contrast,
  mono: SunMoon,
};
const status = {
  starting: "Подключаюсь…",
  listening: "Слушаю",
  input: "Слышу вас",
  waiting: "Секунду…",
  output: "Говорю",
  off: "Нажмите на шар, чтобы поговорить",
};
type Asset = { file: File; original: File; undo: File[] };
function Picture({ file, alt }: { file: File; alt: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} alt={alt} />;
}

export default function Workspace() {
  const { voice, phase, work } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [partial, setPartial] = useState("");
  const [alert, setAlert] = useState("");
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<Asset[]>([]);
  const [index, setIndex] = useState(0);
  const current = photos[index];
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const session = useRef({});
  const vision = useRef(new AtomVision());
  const [dnaOpen, setDnaOpen] = useState(false);
  const [addressAs, setAddressAs] = useState(() => loadDNA().addressAs);
  const [cameraOn, setCameraOn] = useState(false);
  const job = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const start = !lines.length && !photos.length && !partial && !pending;
  const append = (line: Line) => setLines((old) => [...old, line]);
  useLayoutEffect(
    () => () => {
      job.current?.abort();
      job.current = null;
    },
    [],
  );
  useEffect(() => {
    atom.bindMemory();
    const restored = atom.memory.all().map((turn) => ({ role: turn.role, text: turn.text }));
    if (restored.length) setLines(restored);
  }, []);
  useEffect(() => {
    const box = log.current;
    if (box && stick.current) box.scrollTop = box.scrollHeight;
  }, [lines, partial, photos, pending]);
  useEffect(() => {
    const el = field.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 128) + "px";
    }
  }, [text]);

  function begin() {
    const ctrl = new AbortController();
    job.current = ctrl;
    setBusy(true);
    atom.setTask(true);
    setAlert("");
    stick.current = true;
    return ctrl.signal;
  }
  function finish(signal: AbortSignal) {
    if (job.current?.signal === signal) {
      setBusy(false);
      atom.setTask(false);
      setPartial("");
      setPending("");
      job.current = null;
    }
  }
  function cancel() {
    const pending = job.current;
    if (pending) {
      pending.abort();
      finish(pending.signal);
    }
  }
  function clear() {
    atom.stop();
    session.current = {};
    cancel();
    atom.clearMemory();
    setLines([]);
    setPhotos([]);
    setIndex(0);
    setText("");
    setAlert("");
  }
  function replace(file: File) {
    const next = { file, original: current.original, undo: [...current.undo, current.file].slice(-5) };
    setPhotos((p) => p.map((a, i) => (i === index ? next : a)));
  }
  function remove(i: number) {
    setPhotos((p) => p.filter((_, key) => key !== i));
    setIndex((n) => Math.max(0, i <= n ? n - 1 : n));
  }
  async function add(files: File[]) {
    if (!files.length || job.current) return;
    if (files.length + photos.length > 4) {
      setAlert("Можно прикрепить до четырёх фотографий.");
      return;
    }
    const signal = begin();
    try {
      const batch: Asset[] = [];
      for (const source of files) {
        if (source.size > 12 * 1024 * 1024) throw new Error("size");
        const file = await renderPhoto(source);
        if (signal.aborted) return;
        batch.push({ file, original: file, undo: [] });
      }
      setIndex(photos.length);
      setPhotos((p) => [...p, ...batch]);
    } catch {
      if (!signal.aborted) setAlert("Выберите JPG, PNG или WebP до 12 МБ и 52 Мп.");
    } finally {
      finish(signal);
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(current.file);
    a.download = "atom.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function edit(step: Edit | "undo" | "reset") {
    if (!current || job.current) return;
    const signal = begin();
    try {
      if (step === "undo" || step === "reset") {
        const reset = step === "reset";
        const file = reset ? current.original : (current.undo[current.undo.length - 1] ?? current.file);
        setPhotos((p) =>
          p.map((a, k) => (k === index ? { ...a, file, undo: reset ? [] : a.undo.slice(0, -1) } : a)),
        );
      } else {
        const file = await renderPhoto(current.file, step);
        if (!signal.aborted) replace(file);
      }
    } catch {
      if (!signal.aborted) setAlert("Не удалось обработать фото. Исходник сохранён.");
    } finally {
      finish(signal);
    }
  }
  async function submit(raw = text) {
    const prompt = raw.trim();
    if (!prompt || job.current) return;
    const quick = quickEdit(prompt);
    if (quick && current) {
      setText("");
      await edit(quick);
      return;
    }
    const lastTurn = atom.memory.all().at(-1);
    if (!(lastTurn?.role === "user" && lastTurn.text === prompt)) atom.observeUtterance(prompt);
    const recalled = atom.memory.chronologyAnswer(prompt);
    if (recalled) {
      const question: Line = { role: "user", text: prompt };
      if (raw === text) setText("");
      atom.rememberReply(recalled);
      append(question);
      append({ role: "assistant", text: recalled });
      return;
    }
    if (!work) {
      setAlert("Ответы Атома временно недоступны. Можно редактировать фото вручную.");
      return;
    }
    const signal = begin();
    setPending(prompt);
    const question: Line = { role: "user", text: prompt };
    const kind = taskKind(prompt, photos.length);
    if (raw === text) setText("");
    let streamed = "";
    try {
      const packed = atom.memory.askLines(prompt, 16);
      const result = await atom.run({
        session: session.current,
        kind,
        messages: packed.length ? packed : [question],
        photos: current ? [current.file, ...photos.filter((_, i) => i !== index).map((a) => a.file)] : [],
        signal,
        delta: (s) => {
          if (!signal.aborted && job.current?.signal === signal) {
            streamed += s;
            setPartial(streamed);
          }
        },
      });
      if (signal.aborted) return;
      if (result.image) {
        const file = await renderPhoto(result.image);
        if (signal.aborted) return;
        if (current) replace(file);
        else {
          setPhotos([{ file, original: file, undo: [] }]);
          setIndex(0);
        }
      }
      const answer = (result.text || streamed).trim() || (result.image ? "Фото готово." : "");
      if (!answer) throw new Error("empty");
      atom.rememberReply(answer);
      append(question);
      append({ role: "assistant", text: answer });
      atom.rememberReply(answer);
    } catch (reason) {
      if (!signal.aborted) {
        setText((v) => v || prompt);
        if (reason instanceof Error && reason.message === "declined") return;
        if (reason instanceof Error && reason.message === "login") {
          setAlert("Для этой задачи войдите в свой аккаунт.");
          return;
        }
        if (reason instanceof Error && reason.message === "studio-unavailable") {
          setAlert("Сейчас доступны чат и ручная обработка фотографии.");
          return;
        }
        setAlert("Не удалось получить ответ. Проверьте соединение и повторите запрос.");
      }
    } finally {
      finish(signal);
    }
  }
  useAtomPage({
    conversation: () => lines,
    spoken: (q, a) => {
      append(q);
      append(a);
    },
    details: () => ({
      hasPhoto: !!current,
      actions: current ? [...Object.values(edits), "Отмени правку"] : [],
    }),
    command: (command) => {
      if (!current) return null;
      const step = quickEdit(command);
      if (
        !step &&
        !/^(?:опиши|оцени|что на|что изображено на|сравни|прочитай текст на) (?:эти |это |этом )?(?:фото|сним|изображ|картин)/u.test(
          command,
        ) &&
        !/^(?:убери|замени|удали|измени|размой|улучши|восстанови|обработай|отредактируй|объедини) (?:фон|снимок|фото|изображение|картинк|предмет|цвет)/u.test(
          command,
        )
      )
        return null;
      if (job.current) return "Предыдущее действие ещё выполняется.";
      if (step) {
        void edit(step);
        return "Применяю.";
      }
      if (!work) return "Редактор временно недоступен.";
      void submit(command);
      return "Обрабатываю фото.";
    },
  });

  return (
    <main
      className={"atom-desk" + (start ? " is-new" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add(Array.from(e.dataTransfer.files));
      }}
    >
      <header>
        <a
          href="/"
          aria-label="На главную"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && atom.local("открой главную") !== null)
              e.preventDefault();
          }}
        >
          <ArrowLeft />
        </a>
        <h1>ATOM</h1>
        <button
          type="button"
          onClick={clear}
          disabled={start && !busy && !text}
          title="Очистить диалог"
          aria-label="Очистить диалог"
        >
          <Trash2 />
        </button>
        <button type="button" onClick={() => setDnaOpen((v) => !v)} aria-pressed={dnaOpen}>
          Профиль
        </button>
      </header>
      {dnaOpen && (
        <section className="atom-dna" aria-label="Персональный профиль">
          <label>
            Как обращаться
            <input value={addressAs} onChange={(e) => setAddressAs(e.target.value)} maxLength={40} />
          </label>
          <button
            type="button"
            onClick={() => {
              const next = saveDNA({ ...loadDNA(), addressAs });
              atom.dna = next;
            }}
          >
            Сохранить
          </button>
          <button
            type="button"
            onClick={() => {
              clearDNA();
              atom.clearMemory();
              setLines([]);
              setAddressAs("");
            }}
          >
            Удалить данные
          </button>
          <button
            type="button"
            onClick={() => {
              if (cameraOn) {
                vision.current.disableCamera();
                setCameraOn(false);
                return;
              }
              const ok = window.confirm("Разрешить Атому включить камеру? Съёмка не сохраняется.");
              void vision.current.enableCamera(ok).then(() => setCameraOn(true)).catch(() => setCameraOn(false));
            }}
          >
            {cameraOn ? "Камера включена" : "Включить камеру"}
          </button>
          {cameraOn && <span role="status">Камера активна</span>}
        </section>
      )}
      <div className="atom-body">
        <section className="atom-stage">
          <AtomOrb size="studio" />
          <p aria-live="polite">
            {voice
              ? status[phase]
              : work
                ? "Напишите сообщение или добавьте фото"
                : "Голос временно недоступен"}
          </p>
        </section>
        <div
          className="atom-log"
          role="log"
          ref={log}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
          }}
        >
          {lines.map((l, i) => (
            <div key={i} className={"atom-" + l.role}>
              {l.text}
            </div>
          ))}
          {pending && <div className="atom-user">{pending}</div>}
          {busy && partial && <div className="atom-assistant">{partial}</div>}
        </div>
        {current && (
          <section className="atom-editor" aria-label="Редактор фото">
            <div className="atom-photo">
              <Picture file={current.file} alt="Редактируемое фото" />
              <button aria-label="Скачать фото" title="Скачать фото" onClick={download}>
                <Download />
              </button>
            </div>
            <div className="atom-strip">
              {photos.map((p, i) => (
                <div key={i} className="atom-preview">
                  <button
                    onClick={() => setIndex(i)}
                    aria-pressed={i === index}
                    disabled={busy}
                    aria-label={"Выбрать фото " + (i + 1)}
                  >
                    <Picture file={p.file} alt="" />
                  </button>
                  <button aria-label={"Убрать фото " + (i + 1)} disabled={busy} onClick={() => remove(i)}>
                    <X />
                  </button>
                </div>
              ))}
              {photos.length < 4 && (
                <button disabled={busy} aria-label="Добавить ещё фото" onClick={() => input.current?.click()}>
                  <ImagePlus />
                </button>
              )}
            </div>
            <div className="atom-tools">
              {(Object.keys(edits) as Edit[]).map((k) => {
                const Icon = symbols[k];
                return (
                  <button
                    disabled={busy}
                    key={k}
                    title={edits[k]}
                    aria-label={edits[k]}
                    onClick={() => void edit(k)}
                  >
                    <Icon />
                  </button>
                );
              })}
              <button
                title="Отменить"
                aria-label="Отменить"
                disabled={busy || !current.undo.length}
                onClick={() => void edit("undo")}
              >
                <Undo2 />
              </button>
              <button disabled={busy || current.file === current.original} onClick={() => void edit("reset")}>
                Сброс
              </button>
            </div>
          </section>
        )}
      </div>
      <footer>
        {alert && <p role="alert">{alert}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) cancel();
            else void submit();
          }}
        >
          <input
            ref={input}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => {
              void add(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <button
            type="button"
            title="Добавить фото"
            aria-label="Добавить фото"
            disabled={busy || photos.length >= 4}
            onClick={() => input.current?.click()}
          >
            <Plus />
          </button>
          <textarea
            rows={1}
            ref={field}
            maxLength={5000}
            value={text}
            placeholder={current ? "Что изменить на фото?" : "Спросите Атома…"}
            aria-label="Сообщение"
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              if (e.clipboardData.files.length) {
                e.preventDefault();
                void add(Array.from(e.clipboardData.files));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!busy) void submit();
              }
            }}
          />
          <button
            type="submit"
            className="atom-send"
            aria-label={busy ? "Остановить" : "Отправить"}
            disabled={!busy && !text.trim()}
          >
            {busy ? (
              <>
                <LoaderCircle className="atom-spinner" />
                <Square size={10} fill="currentColor" />
              </>
            ) : (
              <ArrowUp />
            )}
          </button>
        </form>
      </footer>
    </main>
  );
}
