// The four-step application form.
// Sends answers to your Okane app (see config.js); if that isn't set up or can't
// be reached, it opens an email with the same answers so nothing is ever lost.
{
  const form = document.getElementById("apply");
  if (form) {
    const steps = [...form.querySelectorAll(".step")];
    const bars = [...document.querySelectorAll(".progress div")];
    const back = document.getElementById("back");
    const next = document.getElementById("next");
    const send = document.getElementById("send");
    const err = document.getElementById("apply-err");
    const card = document.getElementById("apply-card");
    const launchWrap = document.getElementById("launch-wrap");
    let i = 0;

    // A package button elsewhere on the site links here as apply.html#launch etc.
    const packages = { publish: "Publish", "publish-launch": "Publish + Launch", authority: "Authority", listing: "Listing Rescue", launch: "Launch Campaign", growth: "Author Growth Plan" };
    const pre = packages[location.hash.slice(1)];
    if (pre) {
      const r = form.querySelector(`input[name="package"][value="${pre}"]`);
      if (r) r.checked = true;
      if (["publish", "publish-launch", "authority"].includes(location.hash.slice(1))) {
        form.querySelector('input[name="stage"][value="writing"]').checked = true;
        form.querySelector('input[name="publishing"][value="Not published yet"]').checked = true;
      }
    }

    form.addEventListener("change", (e) => {
      if (e.target.name === "stage") launchWrap.hidden = !["preorder", "launching"].includes(e.target.value);
      if (e.target.classList.contains("bad")) e.target.classList.remove("bad");
    });

    const show = (n) => {
      i = n;
      steps.forEach((s, k) => s.classList.toggle("on", k === n));
      bars.forEach((b, k) => { b.classList.toggle("on", k === n); b.classList.toggle("done", k < n); });
      back.hidden = n === 0;
      next.hidden = n === steps.length - 1;
      send.hidden = n !== steps.length - 1;
      err.textContent = "";
      if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ behavior: "smooth", block: "start" });
      const first = steps[n].querySelector("input:not([type=radio]):not([type=checkbox]), input[type=radio]");
      if (first) first.focus({ preventScroll: true });
    };

    const emailOk = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v);
    const valid = (n) => {
      let msg = "";
      steps[n].querySelectorAll("input[required]").forEach((inp) => {
        if (inp.type === "radio") {
          if (!form.querySelector(`input[name="${inp.name}"]:checked`)) msg = msg || "Please choose an answer for each question marked *.";
        } else if (inp.type === "checkbox") {
          if (!inp.checked) msg = msg || "Please tick the box so we can email you about your application.";
        } else {
          const v = inp.value.trim();
          const ok = v && (inp.type !== "email" || emailOk(v));
          inp.classList.toggle("bad", !ok);
          if (!ok) msg = msg || (inp.type === "email" && v ? "Please check your email address." : "Please fill in the fields marked *.");
        }
      });
      err.textContent = msg;
      return !msg;
    };

    next.addEventListener("click", () => { if (valid(i)) show(i + 1); });
    back.addEventListener("click", () => show(i - 1));
    form.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && i < steps.length - 1) { e.preventDefault(); next.click(); }
    });

    const stageNames = { published: "Published", preorder: "On pre-order", launching: "Launching soon", writing: "Still writing / editing" };
    const summary = (d) => [
      `Name: ${d.name}`, `Email: ${d.email}`, `Book: ${d.book_title}`,
      d.amazon_url && `Amazon: ${d.amazon_url}`, d.country && `Country: ${d.country}`, d.website && `Website: ${d.website}`,
      `Stage: ${stageNames[d.stage] || "-"}${d.launch_date ? ` (release ${d.launch_date})` : ""}`,
      `Publishing: ${d.publishing || "-"}${d.publisher ? ` (${d.publisher})` : ""}`,
      d.package && `Package: ${d.package}`, d.services.length && `Help with: ${d.services.join(", ")}`,
      d.goals && `Goals: ${d.goals}`, `Budget: ${d.budget || "-"}`, `Start: ${d.timeline || "-"}`,
      d.message && `Message: ${d.message}`,
    ].filter(Boolean).join("\n");

    const finish = (id) => {
      form.hidden = true;
      document.querySelector(".progress").hidden = true;
      document.getElementById(id).hidden = false;
      card.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const resetSend = () => { send.disabled = false; send.innerHTML = 'Send application <span class="arrow">→</span>'; };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!valid(i)) return;
      const fd = new FormData(form);
      const d = Object.fromEntries(fd.entries());
      d.services = fd.getAll("services");
      delete d.consent;
      const goals = [d.package && d.package !== "Not sure yet" ? `Interested in the ${d.package} package.` : "", d.goals || ""].filter(Boolean).join("\n");
      const payload = { ...d, goals };
      send.disabled = true;
      send.textContent = "Sending…";
      const api = (window.OKANE_API || "").trim();
      if (api) {
        try {
          const r = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.ok) { finish("apply-done"); return; }
          if (r.status === 400 && j.error) { err.textContent = j.error; resetSend(); return; }
        } catch (_) { /* fall through to email */ }
      }
      // Fallback: the same answers, as an email
      const subject = `Application: ${d.book_title}`;
      const body = `Hi Okane Creative,\n\nI'd like to talk about my book.\n\n${summary(d)}\n\nThank you,\n${d.name}`;
      const href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const panel = document.getElementById("apply-mail");
      panel.querySelector("pre").textContent = `To: ${form.dataset.to}\nSubject: ${subject}\n\n${body}`;
      document.getElementById("mail-link").href = href;
      finish("apply-mail");
      window.location.href = href;
    });
  }
}
