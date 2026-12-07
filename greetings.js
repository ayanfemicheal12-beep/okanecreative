// Season's greetings: shows from 1 December to 10 January, then hides itself.
// Opens on Christmas until 25 December and on New Year after that.
// Moves on every 7 seconds; pauses while someone hovers, focuses or swipes,
// and does nothing at all while it is off screen.
(() => {
  const section = document.getElementById("greetings");
  if (!section) return;
  const now = new Date();
  const m = now.getMonth(), d = now.getDate();
  const inSeason = (m === 11) || (m === 0 && d <= 10);
  if (!inSeason && !/[?&]greetings\b/.test(location.search)) { section.remove(); return; }
  section.hidden = false;

  const slides = [...section.querySelectorAll(".gr-slide")];
  const dots = [...section.querySelectorAll(".gr-dot")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TIME = 7000;
  section.style.setProperty("--gr-time", TIME + "ms");
  let index = (m === 11 && d >= 26) || m === 0 ? 3 : 0;
  let timer = 0, live = false, held = false;

  function show(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach((s, k) => {
      const on = k === index;
      s.classList.toggle("on", on);
      s.toggleAttribute("inert", !on);
    });
    dots.forEach((b, k) => b.setAttribute("aria-current", k === index ? "true" : "false"));
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    const running = live && !held && !still;
    section.classList.toggle("paused", !running);
    if (running) timer = setTimeout(() => show(index + 1), TIME);
  }

  section.querySelector(".gr-prev").addEventListener("click", () => show(index - 1));
  section.querySelector(".gr-next").addEventListener("click", () => show(index + 1));
  dots.forEach((b, k) => b.addEventListener("click", () => show(k)));

  const track = section.querySelector(".gr-track");
  track.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { held = true; schedule(); } });
  track.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { held = false; schedule(); } });
  // Keyboard users get a pause while they're in the carousel; a mouse click doesn't stop it.
  section.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) { held = true; schedule(); } });
  section.addEventListener("focusout", (e) => { if (!section.contains(e.relatedTarget)) { held = false; schedule(); } });

  // Swipe on phones.
  let x0 = null;
  track.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") x0 = e.clientX; });
  track.addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 45) show(index + (dx < 0 ? 1 : -1));
  });
  track.addEventListener("pointercancel", () => { x0 = null; });

  new IntersectionObserver(([e]) => {
    live = e.isIntersecting && !document.hidden;
    section.classList.toggle("is-live", live);
    schedule();
  }, { threshold: 0.25 }).observe(track);
  document.addEventListener("visibilitychange", () => {
    live = !document.hidden && track.getBoundingClientRect().bottom > 0 && track.getBoundingClientRect().top < innerHeight;
    section.classList.toggle("is-live", live);
    schedule();
  });

  section.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(index + 1);
    if (e.key === "ArrowLeft") show(index - 1);
  });
  requestAnimationFrame(() => show(index));
})();
