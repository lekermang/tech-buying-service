(function () {
  const tg = window.Telegram && window.Telegram.WebApp;
  const state = { session: null, quote: null, haptic: true, lastResult: "", attachments: [], hasPhoto: false, hasDocument: false };
  const tasks = [
    ["assistant", "Помощник"],
    ["image", "Фото"],
    ["video", "Видео"],
    ["music", "Музыка"],
    ["voice", "Озвучка"],
    ["marketplace", "WB/Ozon"],
    ["site", "Сайты"],
    ["academy", "Academy"],
  ];

  function haptic(type) {
    if (!state.haptic || !tg || !tg.HapticFeedback) return;
    tg.HapticFeedback.impactOccurred(type || "light");
  }

  function applyChrome() {
    if (!tg || !tg.initData) return;
    try {
      tg.ready();
      tg.expand();
      if (typeof tg.requestFullscreen === "function" && tg.isVersionAtLeast && tg.isVersionAtLeast("8.0")) {
        tg.requestFullscreen();
      }
      const theme = tg.themeParams || {};
      if (tg.colorScheme === "light") document.body.classList.add("light");
      if (theme.bg_color) document.documentElement.style.setProperty("--bg", theme.bg_color);
      const inset = tg.safeAreaInset || {};
      if (inset.top) document.documentElement.style.setProperty("--safe-top", inset.top + "px");
      if (inset.bottom) document.documentElement.style.setProperty("--safe-bottom", inset.bottom + "px");
      if (tg.setHeaderColor) tg.setHeaderColor("#050810");
    } catch {
      /* Вне Telegram часть методов WebApp недоступна. Кабинет всё равно должен открыться. */
    }
  }

  async function api(path, options) {
    const headers = { "content-type": "application/json", ...(options && options.headers) };
    if (state.session) headers.authorization = "Bearer " + state.session;
    const res = await fetch(path, { ...options, headers });
    return res.json();
  }

  async function boot() {
    applyChrome();
    const tasksEl = document.getElementById("tasks");
    tasksEl.innerHTML = tasks.map(([id, title]) => `<button type="button" data-tool="${id}">${title}</button>`).join("");
    tasksEl.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      haptic();
      document.getElementById("prompt").placeholder = "Задача для: " + button.textContent;
    });

    if (!tg || !tg.initData) {
      document.getElementById("hint").textContent =
        "Откройте ATOM Studio из Telegram. В браузере Mini App не подтверждает аккаунт. Полный кабинет сайта появится на atoq.ru после публикации.";
      return;
    }

    const session = await api("/miniapp/session", {
      method: "POST",
      body: JSON.stringify({ initData: tg.initData }),
    });
    if (!session.ok) {
      document.getElementById("hint").textContent = "Не удалось проверить Telegram. Поддельные данные отклонены.";
      return;
    }
    state.session = session.session.id;
    if (session.startParam) document.getElementById("prompt").value = "Сценарий: " + session.startParam;
    await refreshTab("projects");
  }

  async function send(text, extra) {
    if (!state.session) {
      document.getElementById("hint").textContent =
        "Смета появится после входа через Telegram. В браузере аккаунт не подтверждается.";
      return { ok: false, code: "no_session" };
    }
    window.AtomSphere.setState("think");
    const dialog = await api("/miniapp/dialog", {
      method: "POST",
      body: JSON.stringify({
        text,
        startParam: extra && extra.startParam,
        attachments: state.attachments,
        hasPhoto: state.hasPhoto,
        hasDocument: state.hasDocument,
        ...(extra || {}),
      }),
    });
    window.AtomSphere.setState(dialog.quote ? "speak" : "idle");
    if (dialog.quote) {
      state.quote = dialog.quote;
      document.getElementById("quoteBox").hidden = false;
      document.getElementById("quoteText").textContent = dialog.text;
    } else if (dialog.result) {
      document.getElementById("resultBox").hidden = false;
      document.getElementById("resultText").textContent = dialog.text;
      state.lastResult = dialog.text;
      window.AtomSphere.setState("success");
    } else {
      document.getElementById("hint").textContent = dialog.text || dialog.code || "Нет ответа";
    }
    if (dialog.quote || dialog.result || text === "подтверждаю" || text === "отказ") {
      state.attachments = [];
      state.hasPhoto = false;
      state.hasDocument = false;
    }
    return dialog;
  }

  document.getElementById("sendBtn").onclick = () => {
    haptic("medium");
    send(document.getElementById("prompt").value);
  };
  document.getElementById("confirmBtn").onclick = () => send("подтверждаю");
  document.getElementById("declineBtn").onclick = () => send("отказ");
  document.getElementById("siteBtn").onclick = () => {
    const note = "Сайт atoq.ru ещё не опубликован. Если функция зависит от браузера, откройте её на сайте после запуска.";
    if (tg && tg.showAlert) tg.showAlert(note);
    else alert(note);
  };
  document.getElementById("downloadBtn").onclick = () => {
    const blob = new Blob([state.lastResult || ""], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    if (tg && tg.downloadFile) tg.downloadFile({ url, file_name: "atom-result.txt" });
    else window.open(url, "_blank");
  };
  document.getElementById("shareBtn").onclick = () => {
    if (!state.lastResult) return;
    const share =
      "https://t.me/share/url?url=" +
      encodeURIComponent("https://t.me/AIStudio360Ultimate_bot") +
      "&text=" +
      encodeURIComponent(state.lastResult.slice(0, 200));
    if (tg && tg.openTelegramLink) tg.openTelegramLink(share);
    else window.open(share, "_blank");
  };
  document.getElementById("fileInput").onchange = async () => {
    const file = document.getElementById("fileInput").files[0];
    if (!file) return;
    if (!state.session) {
      document.getElementById("hint").textContent = "Файл можно приложить после входа через Telegram.";
      return;
    }
    if (file.size === 0 || file.size > 20 * 1024 * 1024) {
      document.getElementById("hint").textContent = "Файл не принят. Нужен размер до 20 МБ.";
      return;
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    const kind = file.type.startsWith("image/")
      ? "photo"
      : file.type.startsWith("audio/")
        ? "audio"
        : file.type.startsWith("video/")
          ? "video"
          : "document";
    const uploaded = await api("/miniapp/upload", {
      method: "POST",
      body: JSON.stringify({ name: file.name, kind, base64: btoa(binary) }),
    });
    if (!uploaded.ok) {
      document.getElementById("hint").textContent = "Файл не принят. Нужен размер до 20 МБ.";
      return;
    }
    state.attachments = [uploaded.file.id];
    state.hasPhoto = kind === "photo";
    state.hasDocument = kind === "document";
    document.getElementById("hint").textContent = "Файл сохранён локально. Теперь можно показать смету.";
  };
  document.getElementById("micBtn").onclick = async () => {
    haptic();
    window.AtomSphere.setState("listen");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      document.getElementById("hint").textContent =
        "Микрофон открылся на этом устройстве. Живую запись в Mini App нужно проверить на iPhone, Android и ПК. Платный запуск по голосу без сметы запрещён.";
    } catch {
      document.getElementById("hint").textContent =
        "Микрофон недоступен в этом клиенте. Напишите задачу текстом или откройте сайт после публикации.";
    }
    window.AtomSphere.setState("idle");
  };
  document.querySelectorAll(".tabs button").forEach((button) => {
    button.onclick = () => refreshTab(button.dataset.tab);
  });

  async function refreshTab(tab) {
    const body = document.getElementById("tabBody");
    if (tab === "academy") {
      const data = await api("/miniapp/content");
      body.textContent = (data.pack.lessons || []).map((item) => item.title + ": " + item.body).join("\n");
      return;
    }
    if (!state.session) {
      body.textContent = "Кабинет откроется после проверки Telegram.";
      return;
    }
    if (tab === "history") {
      const data = await api("/miniapp/history");
      const jobs = await api("/miniapp/jobs");
      const jobLines = (jobs.items || []).map((item) => (item.result && item.result.title) || item.toolId);
      const historyLines = (data.items || []).map((item) => item.text || item.kind);
      body.textContent = [...jobLines, ...historyLines].join("\n") || "История пуста.";
    } else if (tab === "projects") {
      const data = await api("/miniapp/projects");
      body.textContent = (data.items || []).map((item) => item.title + " — " + item.status).join("\n") || "Проектов пока нет.";
    } else if (tab === "settings") {
      body.innerHTML = '<label><input id="hapticToggle" type="checkbox" checked /> Тактильный отклик</label>';
      document.getElementById("hapticToggle").onchange = (event) => {
        state.haptic = event.target.checked;
      };
    } else {
      const data = await api("/miniapp/favorites");
      body.textContent = (data.items || []).map((item) => item.title + ": " + item.text).join("\n") || "Избранное пусто.";
    }
  }

  document.getElementById("favBtn").onclick = async () => {
    if (!state.session || !state.lastResult) return;
    const saved = await api("/miniapp/favorites", {
      method: "POST",
      body: JSON.stringify({ title: "Результат", text: state.lastResult }),
    });
    document.getElementById("hint").textContent = saved.ok ? "Сохранено в избранное." : "Не удалось сохранить.";
  };
  document.getElementById("galleryBtn").onclick = async () => {
    if (!state.session || !state.lastResult) return;
    const agreed = window.confirm("Отправить этот результат в галерею на модерацию? Без согласия публикация не выполняется.");
    if (!agreed) {
      document.getElementById("hint").textContent = "Для галереи нужно явное согласие.";
      return;
    }
    const submitted = await api("/miniapp/gallery", {
      method: "POST",
      body: JSON.stringify({ title: state.lastResult.slice(0, 80), consent: true }),
    });
    document.getElementById("hint").textContent = submitted.ok
      ? "Отправлено на модерацию. В общей галерее появится только после проверки сотрудника."
      : "Для галереи нужно явное согласие.";
  };

  boot();
})();
