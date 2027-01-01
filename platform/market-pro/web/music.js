(() => {
  const button = document.getElementById("musicBtn");
  if (!button) return;
  const word = button.querySelector(".music-word");
  const symbol = button.querySelector(".music-ico");
  const status = document.getElementById("musicStatus");
  const audio = new Audio();
  audio.preload = "none";
  audio.loop = true;
  audio.volume = 0.38;

  function paint() {
    const on = !audio.paused && !audio.ended && !audio.error;
    button.setAttribute("aria-pressed", String(on));
    button.classList.toggle("on", on);
    symbol.textContent = on ? "❚❚" : "♪";
    word.textContent = on ? "Играет" : "Музыка";
    button.setAttribute("aria-label", on ? "Поставить музыку на паузу" : "Включить музыку");
    button.title = on ? "Витрина · Пауза" : "Витрина · Включить музыку";
  }

  let hideError;
  function failed() {
    paint();
    if (!status) return;
    status.hidden = false;
    clearTimeout(hideError);
    hideError = setTimeout(() => { status.hidden = true; }, 4000);
  }

  button.addEventListener("click", async () => {
    if (status) status.hidden = true;
    if (!audio.paused && !audio.error) {
      audio.pause();
      paint();
      return;
    }
    // Do not request the track before a user gesture, even on clients ignoring preload.
    if (!audio.src || audio.error) audio.src = "/assets/vitrina-market.mp3";
    try {
      const playing = audio.play();
      paint();
      await playing;
    } catch (error) {
      // A quick second tap can interrupt the pending play request.
      if (error.name !== "AbortError") failed();
    }
    paint();
  });
  for (const event of ["play", "playing", "pause", "ended"]) audio.addEventListener(event, paint);
  audio.addEventListener("error", failed);
  paint();
})();
