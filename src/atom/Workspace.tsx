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
import { takeAtomHandoff } from "./commercial/handoff";
import { DIRECTIONS } from "./commercial/catalog";
import { useAtomPwa } from "./commercial/useAtomPwa";
import { localPrism } from "./sphere/signals";
import { Link } from "react-router-dom";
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

export default function Workspace({ commercial = true }: { commercial?: boolean }) {
  useAtomPwa(commercial);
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
  const [capture, setCapture] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const closeCapture = () => {
    vision.current.disableCamera();
    setCapture(null);
  };
  useEffect(() => {
    if (!capture || !video.current) return;
    const node = video.current;
    node.srcObject = capture;
    const end = () => setCapture(null);
    const hide = () => {if (document.hidden) closeCapture()};
    capture.getVideoTracks().forEach(track=>track.addEventListener("ended",end));
    document.addEventListener("visibilitychange",hide);
    return () => {
      node.srcObject = null;
      capture.getVideoTracks().forEach(track=>track.removeEventListener("ended",end));
      document.removeEventListener("visibilitychange",hide);
    };
  },[capture]);
  async function beginCapture(mode: "camera"|"screen") {
    if (!window.confirm(mode==="camera" ? "Открыть камеру для предпросмотра? Кадр добавляется отдельно." : "Выбрать окно для снимка? Проверьте, что в кадре нет личных данных.")) return;
    try {
      const feed = await (mode==="camera" ? vision.current.enableCamera(true) : vision.current.enableScreen(true));
      if(document.hidden) { vision.current.disableCamera(); return; }
      setCapture(feed);
    } catch (reason) {
      if (!(reason instanceof Error && reason.message === "capture-cancelled")) setAlert("Не удалось открыть источник. Проверьте разрешение или приложите снимок.");
    }
  }
  async function useFrame() {
    const v = video.current;
    if(!v || !v.videoWidth || !capture?.active || busy) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1,2048/Math.max(v.videoWidth,v.videoHeight));
    canvas.width = Math.round(v.videoWidth*scale);
    canvas.height = Math.round(v.videoHeight*scale);
    const ctx = canvas.getContext("2d");
    if(!ctx) return;
    ctx.drawImage(v,0,0,canvas.width,canvas.height);
    const source = capture;
    const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.92));
    if(!source.active || !blob) return;
    closeCapture(); setDnaOpen(false);
    await add([new File([blob],"frame.jpg",{type:"image/jpeg"})]);
  }
  const job = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const start = !lines.length && !photos.length && !partial && !pending;
  const append = (line: Line) => setLines((old) => [...old, line]);
  useLayoutEffect(
    () => () => {
      vision.current.disableCamera();
      atom.setTask(false);
      job.current?.abort();
      job.current = null;
    },
    [],
  );
  useEffect(() => {
    atom.bindMemory();
    setAddressAs(atom.dna.addressAs);
    const restored = atom.memory.all().map((turn) => ({ role: turn.role, text: turn.text }));
    if (restored.length) setLines(restored);
    const handoff = takeAtomHandoff();
    if (handoff.text) setText(handoff.text);
    if (handoff.files?.length) void add(handoff.files);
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
    atom.setTask(true);
    setBusy(true);
    setAlert("");
    stick.current = true;
    return ctrl.signal;
  }
  function finish(signal: AbortSignal) {
    if (job.current?.signal === signal) {
      atom.setTask(false);
      setBusy(false);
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
  useEffect(() => {
    const rebind = () => {
      const previous = atom.memory.account().id;
      atom.bindMemory();
      if (previous === atom.memory.account().id) return;
      atom.stop();
      closeCapture();
      session.current = {};
      cancel();
      setLines(atom.memory.all().map(t=>({role:t.role,text:t.text})));
      setAddressAs(atom.dna.addressAs);
      setPhotos([]); setIndex(0); setText(""); setAlert("");
    };
    window.addEventListener("storage",rebind);
    window.addEventListener("focus",rebind);
    return () => {
      window.removeEventListener("storage",rebind);
      window.removeEventListener("focus",rebind);
    };
  },[]);
  function clear() {
    closeCapture();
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
    const recalled = localPrism(prompt) ?? atom.memory.chronologyAnswer(prompt);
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
      className={"atom-desk" + (start ? " is-new" : "") + (commercial ? " is-commercial" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add(Array.from(e.dataTransfer.files));
      }}
    >
      <header>
        <a
          href={commercial ? "/reliseii" : "/"}
          aria-label={commercial ? "На платформу ATOM" : "На главную"}
          onClick={(e) => {
            if (commercial) return;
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
        <button type="button" onClick={() => { if (dnaOpen) closeCapture(); setDnaOpen((v) => !v); }} aria-pressed={dnaOpen}>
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
              atom.dna = loadDNA();
              clear();
              setAddressAs("");
            }}
          >
            Удалить данные
          </button>
          {!capture ? <>
            <button type="button" onClick={()=>void beginCapture("camera")}>Включить камеру</button>
            {typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
              <button type="button" onClick={()=>void beginCapture("screen")}>Снимок экрана</button>}
          </> : <div className="atom-capture">
            <video ref={video} autoPlay muted playsInline />
            <span role="status">{vision.current.state.cameraOn ? "Камера активна" : "Идёт показ экрана"}</span>
            <button type="button" disabled={busy || photos.length>=4} onClick={()=>void useFrame()}>Добавить кадр</button>
            <button type="button" onClick={closeCapture}>Остановить</button>
          </div>}
        </section>
      )}
      <div className="atom-desk__main">
      {commercial && (
        <aside className="atom-rail atom-rail--left" aria-label="Направления ATOM">
          <p className="atom-rail__title">Направления</p>
          <nav>
            {DIRECTIONS.map((item) => (
              <Link key={item.id} to={item.path}>
                {item.name}
              </Link>
            ))}
          </nav>
          <Link className="atom-rail__back" to="/reliseii">
            На платформу
          </Link>
        </aside>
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
      {commercial && (
        <aside className="atom-rail atom-rail--right" aria-label="Возможности рабочего пространства">
          <p className="atom-rail__title">Сейчас доступно</p>
          <ul>
            <li>Команды внешнего вида</li>
            {work && <li>Текстовый разговор</li>}
            {voice && <li>Голосовой диалог</li>}
            <li>Фото и локальные правки</li>
            <li>Контекст текущей беседы</li>
          </ul>
          <p className="atom-rail__title">Пока недоступно</p>
          <ul>
            <li>Генерация видео и музыки</li>
            <li>Создание сайтов</li>
            <li>Память между устройствами</li>
          </ul>
          <Link to="/reliseii/memory">Открыть MEMORY</Link>
        </aside>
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
            data-prism-attach="" onClick={() => input.current?.click()}
          >
            <Plus />
          </button>
          <textarea data-prism-target="prompt"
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
