// How it works: moves the animated book page from scene to scene as each step
// scrolls into the reading line. No work happens while scrolling except what the
// browser's IntersectionObserver reports, so it stays smooth on any phone.
(() => {
  const section = document.querySelector(".journey");
  if (!section) return;
  const stage = section.querySelector(".jr-stage");
  const scene = section.querySelector(".jr-scene");
  const steps = [...section.querySelectorAll(".jr-step")];
  const rail = section.querySelector(".jr-rail");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // Illustrative numbers for each scene: [ratings, rank]
  const NUMBERS = { 0: [6, 850214], 1: [6, 850214], 2: [6, 850214], 3: [9, 312540], 4: [54, 96210], 5: [54, 18406] };
  const counters = {
    ratings: { el: section.querySelector('[data-count="ratings"]'), value: 6, raf: 0 },
    rank: { el: section.querySelector('[data-count="rank"]'), value: 850214, raf: 0 },
  };
  function countTo(c, target) {
    cancelAnimationFrame(c.raf);
    const from = c.value, start = performance.now(), dur = still.matches ? 0 : 1100;
    const tick = (now) => {
      const t = dur ? Math.min(1, (now - start) / dur) : 1;
      c.value = from + (target - from) * (1 - Math.pow(1 - t, 3));
      c.el.textContent = fmt(c.value);
      if (t < 1) c.raf = requestAnimationFrame(tick);
    };
    c.raf = requestAnimationFrame(tick);
  }

  let current = -1;
  function setScene(n) {
    if (n === current) return;
    current = n;
    scene.dataset.scene = String(n);
    steps.forEach((s, i) => {
      s.classList.toggle("on", i + 1 === n);
      s.classList.toggle("done", i + 1 < n);
    });
    rail.style.setProperty("--p", n <= 1 ? 0 : (n - 1) / (steps.length - 1));
    const [ratings, rank] = NUMBERS[n];
    countTo(counters.ratings, ratings);
    countTo(counters.rank, rank);
  }

  // Start from the beginning: the page loads showing the finished scene for anyone without JavaScript.
  scene.dataset.scene = "0";
  counters.ratings.el.textContent = "6";
  counters.rank.el.textContent = fmt(850214);
  current = 0;

  // A step becomes active when it crosses a thin "reading line": mid-screen on
  // desktop, lower down on phones (where the animation sits at the top).
  let stepObserver;
  const narrow = matchMedia("(max-width: 900px)");
  function watchSteps() {
    if (stepObserver) stepObserver.disconnect();
    const margin = narrow.matches ? "-66% 0px -30% 0px" : "-44% 0px -52% 0px";
    stepObserver = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setScene(Number(e.target.dataset.step)); });
    }, { rootMargin: margin });
    steps.forEach((s) => stepObserver.observe(s));
  }
  watchSteps();
  narrow.addEventListener?.("change", watchSteps);

  // Before the first step reaches the line, show the untouched page.
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && e.boundingClientRect.top > 0) setScene(0);
  }).observe(section);

  // Looping details (readers travelling, review bubbles) only run while the stage is visible.
  new IntersectionObserver(([e]) => stage.classList.toggle("is-live", e.isIntersecting), { rootMargin: "60px" }).observe(stage);
  document.addEventListener("visibilitychange", () => stage.classList.toggle("is-live", !document.hidden && stage.getBoundingClientRect().bottom > 0));

  // Clicking a step jumps to it.
  steps.forEach((s) => s.addEventListener("click", () => s.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "center" })));
})();
