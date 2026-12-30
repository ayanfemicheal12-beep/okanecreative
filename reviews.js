// CLIENT REVIEWS. This is the only file you edit to add a review.
// Only add real reviews, in the client's own words, once they have said yes to publishing.
// Copy the example (between the /* and */), paste it between the [ and ], and fill it in.
// Put a comma after each closing } when there is more than one review.
/*
  {
    name: "Client name",
    book: "Book title",
    service: "Author website",      // what we did for them
    quote: "Their exact words.",    // leave as "" for a video-only review
    video: "",                      // a YouTube link, or a file such as "client-review.mp4"
    note: "",                       // e.g. "Received a discount" if they got anything in return
    permission: true                // stays hidden until this is true
  },
*/
window.OKANE_REVIEWS = [

];

{
  const list = window.OKANE_REVIEWS.filter((r) => r.permission === true && r.name && (r.quote || r.video));
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
  const card = (r) => {
    const f = el("figure", "rv");
    if (r.video) {
      const id = (r.video.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || [])[1];
      if (id) {
        const b = el("button", "rv-video", "Play " + r.name + "'s video review");
        b.type = "button";
        b.onclick = () => { const i = el("iframe", "rv-video"); i.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1"; i.allow = "autoplay; fullscreen"; i.title = r.name + "'s video review"; b.replaceWith(i); };
        f.append(b);
      } else if (/\.(mp4|webm)$/i.test(r.video)) {
        const v = el("video", "rv-video"); v.controls = true; v.preload = "metadata"; v.src = r.video; f.append(v);
      }
    }
    if (r.quote) f.append(el("blockquote", "", "“" + r.quote + "”"));
    const c = el("figcaption"); c.append(el("b", "", r.name), document.createTextNode([r.book, r.service, r.note].filter(Boolean).join(", ")));
    f.append(c); return f;
  };
  document.querySelectorAll("[data-reviews]").forEach((box) => {
    const max = Number(box.dataset.reviews) || list.length;
    list.slice(0, max).forEach((r) => box.append(card(r)));
  });
  document.querySelectorAll("[data-reviews-empty]").forEach((e) => (e.hidden = list.length > 0));
  document.querySelectorAll("[data-reviews-section]").forEach((e) => (e.hidden = list.length === 0));

  // The review form writes an email with the answers
  const form = document.getElementById("review-form");
  if (form) form.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form)), err = document.getElementById("rv-err");
    err.textContent = d.text.trim() || d.video.trim() ? "" : "Write a few words or add a video link.";
    if (err.textContent) return;
    const subject = "Review from " + d.name;
    const body = [`Name: ${d.name}`, `Book: ${d.book}`, d.text && `Review: ${d.text}`, d.video && `Video: ${d.video}`, "I agree that Okane Creative may publish this review with my name and book title."].filter(Boolean).join("\n\n");
    const out = document.getElementById("rv-out"); out.hidden = false;
    out.querySelector("pre").textContent = body;
    document.getElementById("rv-to").textContent = form.dataset.to;
    location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}
