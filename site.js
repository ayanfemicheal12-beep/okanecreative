// Okane Creative website: small interactions. Everything works without this file too.
{
  // Email addresses are stored encoded so spam bots can't harvest them; rebuild them for people.
  const dec = (c) => { try { return atob(c).split("").reverse().join(""); } catch { return ""; } };
  document.querySelectorAll("[data-mail]").forEach((a) => {
    const e = dec(a.dataset.mail);
    a.href = "mailto:" + e + (a.dataset.q ? "?" + a.dataset.q : "");
  });
  document.querySelectorAll("[data-mail-text]").forEach((s) => (s.textContent = dec(s.dataset.mailText)));
  document.querySelectorAll("[data-copy-mail]").forEach((b) => (b.dataset.copy = dec(b.dataset.copyMail)));
  document.querySelectorAll("[data-to-mail]").forEach((f) => (f.dataset.to = dec(f.dataset.toMail)));

  // Images of client books: no right-click saving or dragging (a light deterrent)
  document.addEventListener("contextmenu", (e) => { if (e.target.closest(".mk, .book, .hh, .card-art, .lightbox")) e.preventDefault(); });

  // Mobile menu
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.getElementById("menu");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      menu.classList.toggle("open", open);
    });
    menu.addEventListener("click", (e) => {
      if (e.target.closest("a")) { toggle.setAttribute("aria-expanded", "false"); menu.classList.remove("open"); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("open")) { toggle.click(); toggle.focus(); }
    });
  }

  // Header gets a hairline once you scroll
  const header = document.querySelector(".site-header");
  const onScroll = () => header && header.classList.toggle("scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // Sections fade up as they come into view
  const items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach((el) => io.observe(el));
  } else {
    items.forEach((el) => el.classList.add("in"));
  }

  // Copy-email buttons
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copy;
      const label = btn.querySelector(".label") || btn;
      const old = label.textContent;
      try { await navigator.clipboard.writeText(text); label.textContent = "Copied"; }
      catch { label.textContent = "Select and copy"; }
      setTimeout(() => (label.textContent = old), 1600);
    });
  });

  // Contact form: writes the email for you, then opens your email app
  const form = document.getElementById("compose");
  if (form) {
    const out = document.getElementById("compose-result");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const name = (f.get("name") || "").toString().trim();
      const book = (f.get("book") || "").toString().trim();
      const link = (f.get("link") || "").toString().trim();
      const need = f.getAll("need").join(", ") || "Not sure yet";
      const msg = (f.get("message") || "").toString().trim();
      const subject = `${f.get("topic")}${book ? ": " + book : ""}`;
      const body = [
        `Hi Okane Creative,`, ``,
        `My name is ${name || "(your name)"}${book ? ` and my book is ${book}` : ""}.`,
        link ? `Amazon / book link: ${link}` : "",
        `I'm interested in: ${need}`, ``,
        msg, ``, `Thank you,`, name,
      ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
      const to = form.dataset.to;
      const href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      out.hidden = false;
      out.querySelector("pre").textContent = `To: ${to}\nSubject: ${subject}\n\n${body}`;
      out.querySelector("a").href = href;
      window.location.href = href;
    });
  }

  // Book covers: if a cover image isn't uploaded yet, show the designed cover underneath
  document.querySelectorAll("img[data-cover]").forEach((img) => {
    const drop = () => img.remove();
    if (img.complete && img.naturalWidth === 0) drop();
    else img.addEventListener("error", drop);
  });

  // Lightbox: click a card to see it large
  const lb = document.createElement("dialog");
  lb.className = "lightbox";
  lb.innerHTML = '<button type="button" aria-label="Close">×</button><img alt="">';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector("img");
  document.querySelectorAll("[data-lightbox]").forEach((btn) => {
    btn.addEventListener("click", () => {
      lbImg.src = btn.dataset.lightbox;
      lbImg.alt = btn.getAttribute("aria-label") || "";
      if (lb.showModal) lb.showModal();
    });
  });
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.tagName === "BUTTON") lb.close(); });

  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
}

// Social links in the footer (addresses are in config.js)
document.querySelectorAll("[data-social]").forEach((box) => {
  Object.entries(window.OKANE_SOCIAL || {}).forEach(([name, url]) => {
    if (!/^https:\/\//.test(url)) return;
    const a = document.createElement("a");
    a.href = url; a.textContent = name; a.target = "_blank"; a.rel = "noopener noreferrer";
    box.append(a);
  });
});
