// "Ask Okane": the website's assistant.
//
// It always works, even with no server: common questions are answered from the
// answers below, and the book checkup runs right here in the visitor's browser.
// When your Okane app is online (its address in config.js) and has an Anthropic
// API key in Settings, open questions go to the AI, which can diagnose a book,
// suggest next steps and, if you allow it, research on the web.
// The API key never comes near this file: the website only talks to your app.
(() => {
  const root = document.getElementById("ask-okane");
  if (!root) return;

  // ---------------------------------------------------------------- setup
  const dec = (c) => { try { return atob(c).split("").reverse().join(""); } catch { return ""; } };
  const EMAIL = dec(root.dataset.aMail || "");
  const API = (window.OKANE_API || "").trim();
  const AI_URL = API ? API.replace(/\/api\/apply\/?$/, "") + "/api/assistant" : "";
  const STORE = "okane-assistant-v1";
  let aiOnline = !!AI_URL;
  let busy = false;
  let state = { items: [], book: null, open: false };
  try { state = Object.assign(state, JSON.parse(sessionStorage.getItem(STORE) || "{}")); } catch { /* private mode */ }
  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch { /* ignore */ } };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mailLink = (label, subject, body) =>
    `<a href="mailto:${EMAIL}?subject=${encodeURIComponent(subject || "Question from your website")}${body ? "&body=" + encodeURIComponent(body) : ""}">${esc(label || EMAIL)}</a>`;

  const ICON = {
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" fill="currentColor"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" fill="currentColor" opacity=".7"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z" fill="currentColor"/></svg>',
    reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  // ---------------------------------------------------------------- markup
  root.hidden = false;
  root.innerHTML = `
<button class="ao-launch" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="ao-panel">
  <span class="ao-launch-ic">${ICON.spark}</span><span class="ao-launch-t">Ask Okane</span><span class="ao-badge">AI</span>
</button>
<div class="ao-tip" role="status"><button class="ao-tip-go" type="button">Book not selling? I can check your listing in a minute.</button><button class="ao-tip-x" type="button" aria-label="Dismiss">${ICON.close}</button></div>
<section class="ao-panel" id="ao-panel" role="dialog" aria-modal="false" aria-labelledby="ao-title" hidden>
  <header class="ao-head">
    <span class="ao-avatar">${ICON.spark}</span>
    <div class="ao-id"><h2 id="ao-title">Okane Assistant</h2><p class="ao-status"><i></i><span></span></p></div>
    <button class="ao-icon ao-reset" type="button" title="Start a new chat" aria-label="Start a new chat">${ICON.reset}</button>
    <button class="ao-icon ao-close" type="button" title="Close" aria-label="Close the assistant">${ICON.close}</button>
  </header>
  <div class="ao-log" role="log" aria-live="polite" aria-relevant="additions"></div>
  <form class="ao-compose" autocomplete="off">
    <label class="ao-sr" for="ao-input">Your message</label>
    <textarea id="ao-input" rows="1" maxlength="1500" placeholder="Ask about your book…"></textarea>
    <button class="ao-send" type="submit" aria-label="Send">${ICON.send}</button>
  </form>
  <p class="ao-fine">An AI assistant: it can make mistakes. Every project is reviewed personally by Michael.</p>
</section>`;

  const launch = root.querySelector(".ao-launch");
  const panel = root.querySelector(".ao-panel");
  const log = root.querySelector(".ao-log");
  const form = root.querySelector(".ao-compose");
  const input = root.querySelector("#ao-input");
  const status = root.querySelector(".ao-status span");
  const setStatus = () => {
    status.textContent = aiOnline ? "AI assistant · replies in seconds" : "Instant answers · always on";
    root.classList.toggle("ao-offline", !aiOnline);
  };
  setStatus();

  // ---------------------------------------------------------------- rendering
  function md(text) {
    // A small, safe Markdown subset for AI replies: paragraphs, lists, bold, links.
    const inline = (s) => esc(s)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener nofollow">$1</a>')
      .replace(/\[([^\]]+)\]\(((?:apply|services|work|contact|about|index)\.html(?:#[\w-]+)?)\)/g, '<a href="$2">$1</a>')
      .replace(/(^|[\s(])((?:apply|services|work|contact)\.html(?:#[\w-]+)?)/g, '$1<a href="$2">$2</a>');
    const out = [];
    let list = null;
    for (const raw of String(text).split("\n")) {
      const line = raw.trim();
      const ul = line.match(/^[-*•]\s+(.*)/);
      const ol = line.match(/^\d+[.)]\s+(.*)/);
      if (ul || ol) {
        const tag = ul ? "ul" : "ol";
        if (!list || list.tag !== tag) { if (list) out.push(`</${list.tag}>`); list = { tag }; out.push(`<${tag}>`); }
        out.push(`<li>${inline((ul || ol)[1])}</li>`);
        continue;
      }
      if (list) { out.push(`</${list.tag}>`); list = null; }
      if (!line) continue;
      const h = line.match(/^#{1,4}\s+(.*)/);
      out.push(h ? `<p><strong>${inline(h[1])}</strong></p>` : `<p>${inline(line)}</p>`);
    }
    if (list) out.push(`</${list.tag}>`);
    return out.join("");
  }

  function bubble(role, html, extraClass = "") {
    const el = document.createElement("div");
    el.className = `ao-msg ao-${role} ${extraClass}`.trim();
    el.innerHTML = html;
    log.appendChild(el);
    scrollDown(el);
    return el;
  }
  // Short messages: scroll to the end. Long ones (results, forms): show their top, so nothing is skipped.
  const scrollDown = (el) => requestAnimationFrame(() => {
    const end = log.scrollHeight - log.clientHeight;
    log.scrollTop = el && el.offsetHeight > log.clientHeight * 0.7 ? Math.min(end, el.offsetTop - 10) : end;
  });

  // Adds a message to the visible chat and to the saved history.
  // text: what the AI sees as history (plain). html: what the visitor sees.
  function add(role, text, html, opts = {}) {
    const item = { role, text, html: html ?? (role === "user" ? `<p>${esc(text)}</p>` : md(text)), chips: opts.chips || null };
    state.items.push(item);
    if (state.items.length > 60) state.items = state.items.slice(-60);
    save();
    renderItem(item);
  }
  function renderItem(item) {
    const el = bubble(item.role, item.html, item.cls || "");
    if (item.chips && item.role === "bot") chipsRow(item.chips, el);
  }
  function chipsRow(chips, after) {
    const row = document.createElement("div");
    row.className = "ao-chips";
    chips.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = c;
      b.addEventListener("click", () => { row.remove(); handle(c, true); });
      row.appendChild(b);
    });
    after.after(row);
    scrollDown(after);
  }

  function typing() {
    const el = bubble("bot", '<span class="ao-dots" aria-label="Typing"><i></i><i></i><i></i></span>', "ao-typing");
    return () => el.remove();
  }

  // ---------------------------------------------------------------- instant answers
  const CHIPS_START = ["Why isn't my book selling?", "Check my book listing", "What do you offer?", "How much does it cost?"];
  const ANSWERS = [
    { id: "hello", re: /^(hi|hello|hey|good (morning|afternoon|evening)|hiya|howdy)\b[!. ]*$/i,
      a: () => "Hello! I can help you work out why a book isn't selling, check your Amazon listing, or explain how Okane Creative works. What's on your mind?",
      chips: CHIPS_START },
    { id: "selling", re: /(not|isn'?t|aren'?t|no|low|poor|slow|zero|stopp?ed|bad|weak|few)\s+(sell|selling|sales)|why.*(sell|sales)|sales.*(dropp|stopp|low|bad|nothing)|nobody.*(buy|buying)|no one.*(buy|buying)/i,
      a: () => `There are usually four reasons a book doesn't sell, and they're fixable once you know which one it is:

1. **The book page doesn't convert.** People land on it but don't buy: a description that describes instead of hooks, few ratings, a cover that doesn't signal the genre, or weak categories.
2. **Readers never see it.** No promotion, no reader list, no ads, so Amazon has no sales to learn from and doesn't recommend it.
3. **The price is out of line** with similar books in the genre.
4. **Timing.** An older book with few ratings often needs a relaunch rather than more of the same.

The quickest way to find out which applies to you is a **book checkup**: tell me a few details from your Amazon page and I'll show what's holding it back and what to fix first.`,
      chips: ["Check my book listing", "What does a free review include?"] },
    { id: "checkup", re: /check.*(book|listing|page)|audit|review my (book|listing)|look at my (book|listing)|free (listing )?review|what does a free review/i,
      a: null, action: "checkup" },
    { id: "offer", re: /what (do|can) you (offer|do)|services|what.*help with|what is okane|who are you guys|your work/i,
      a: () => `Okane Creative helps authors reach the readers their books deserve. The main things we do:

- **Amazon listing optimisation:** description rewrite, categories, keywords, A+ Content, pricing.
- **Launches and promotion:** launch plans, price promotions with newsletters and deal sites, Amazon and social ads.
- **Reviews and outreach:** early-reader reviews, book bloggers, bookstagram, podcast guest spots.
- **Author websites, email lists and newsletters,** plus promotional graphics and short videos.
- **Publishing:** editing, cover design, formatting and publishing setup, with you keeping your rights and royalties.
- **Audiobook planning.**

Every client gets a private, live results page showing every action and its effect. See all services on services.html.`,
      chips: ["How much does it cost?", "Which package is right for me?", "How does it work?"] },
    { id: "publish", re: /publish(ing)? (my|a|packages?|services?)|do you publish|self-?publish|manuscript|isbn|editing|\beditor\b|formatting|cover design/i,
      a: () => "Yes, we publish books: editing by a person, cover design, formatting, ISBN and Amazon setup in your own account. You keep your rights and royalties, and packages start at $3,500. See [publishing packages](publishing.html), or tell us about your manuscript on apply.html." },
    { id: "price", re: /(how much|price|pricing|cost|costs|fee|fees|budget|charge|expensive|cheap|afford|rates?)\b/i,
      a: () => `**Publishing packages** start at $3,500, $6,000 and $10,000; see publishing.html.

Every project gets a **fixed quote**, so you know the full price before anything starts. It's written after your free listing review, because a book with 3 ratings needs something very different from one with 300.

Ad spend and third-party fees (like newsletter promotions) are always agreed with you separately; nothing is added without your yes.

The fastest way to a quote is to apply on apply.html, or run a quick checkup with me first.`,
      chips: ["Which package is right for me?", "Check my book listing", "Do you guarantee sales?"] },
    { id: "packages", re: /package|plan(s)?\b|which (one|option)|right for me|launch campaign|listing rescue|growth plan/i,
      a: () => `If you have a manuscript to publish, see publishing.html. If your book is already out or nearly out, there are three marketing packages:

- **Listing Rescue** (one-off): for a published book that isn't selling as it should. Listing review, description rewrite, 3 categories and 7 keywords, A+ Content, pricing advice and 30 days of tracking.
- **Launch Campaign** (6 to 8 weeks): for books on pre-order or launching in the next six months. A week-by-week plan, review campaign, newsletter features, outreach, ads and launch graphics.
- **Author Growth Plan** (monthly): for building a lasting readership or a series. Email list, a promotion every month, ongoing outreach and fresh content.

Already published and stuck? Start with Listing Rescue. Launching soon? Launch Campaign.`,
      chips: ["How much does it cost?", "How does it work?", "Apply now"] },
    { id: "process", re: /how (does|do) (it|this|you) work|process|get started|start|next step|how to begin|sign up|apply/i,
      a: () => `It's four steps, all by email:

1. **Free listing review.** You send your book; we reply with specific, useful findings.
2. **A written plan with a fixed quote.** You decide with everything in writing.
3. **The work,** with every action logged.
4. **Your live results page,** showing rank, ratings, readers sent and list growth over time.

To start, apply on apply.html (it takes about two minutes) or run a checkup with me now.`,
      chips: ["Apply now", "Check my book listing"] },
    { id: "apply", re: /^apply now$/i,
      a: () => "Great: the application takes about two minutes and Michael replies personally by email. [Open the application](apply.html)", },
    { id: "guarantee", re: /guarant|promise|bestseller|best seller|how many (sales|copies)|will (i|it) sell/i,
      a: () => "No honest marketer can guarantee sales, and it's worth being careful of anyone who does: sales depend on things nobody controls. What we guarantee is careful, well-planned work and complete openness. You see every action we take and its effect on your live results page.",
      chips: ["How soon will I see results?", "Check my book listing"] },
    { id: "time", re: /how (long|soon)|when will|results? (take|come)|timeline|weeks?|days?/i,
      a: () => "Listing improvements can show within days. Reviews, reader lists and outreach build over weeks. A launch campaign runs 6 to 8 weeks. Your results page tracks progress from day one, so you never have to guess." },
    { id: "pay", re: /pay(ment|ing)?|paypal|bank|transfer|currency|international|invoice|card/i,
      a: () => "We work with authors worldwide. Secure international payment options are agreed with you in writing, together with your quote, before any work begins." },
    { id: "call", re: /\bcall\b|phone|zoom|meeting|video chat|whatsapp/i,
      a: () => `No calls needed: we work by email, so you get everything in writing and can reply in your own time, from anywhere. You can email Michael at ${mailLink()}.` },
    { id: "trad", re: /traditional|publisher|hybrid|vanity|paid publisher|author ?house|xlibris|iuniverse|trafford|outskirts|archway|westbow|palmetto/i,
      a: () => "Yes, we work with traditionally published, hybrid and paid-publisher authors. Where your publisher controls the Amazon listing, we give you a clear list of changes to request from them, and focus our work on what you control: promotion, reviews, outreach, your website and your reader list.",
      chips: ["Check my book listing", "What do you offer?"] },
    { id: "reviews", re: /reviews?|ratings?|arc|advance (copies|readers)|goodreads/i,
      a: () => `Reviews matter more than almost anything else on the book page: under about 10 ratings, many browsers won't take a chance on an author they don't know.

We run **early-reader review campaigns**: advance or free copies to readers of your genre, book bloggers and bookstagrammers, all within Amazon's rules (no paid or swapped reviews, ever). It's often the first thing to fix before spending on ads.`,
      chips: ["Check my book listing", "How much does it cost?"] },
    { id: "ads", re: /\bads?\b|advertis|amazon ads|facebook|instagram|tiktok|bookbub|promotion|promo/i,
      a: () => "Ads and promotions work best once the book page converts and has some reviews; otherwise you pay to send people to a page that doesn't sell. We set up and manage Amazon Ads and Facebook/Instagram ads, and book price promotions with reader newsletters and deal sites. Ad spend is always agreed with you separately.",
      chips: ["Why isn't my book selling?", "Check my book listing"] },
    { id: "launch", re: /launch|pre-?order|release|coming out|new book/i,
      a: () => "For a new book, the best time to plan is 6 to 12 weeks before release: line up early reviews, a pre-order, newsletter features and outreach so launch week has real momentum. Our Launch Campaign covers all of it over 6 to 8 weeks. Tell me your release date and genre and I can suggest where to start.",
      chips: ["Which package is right for me?", "Apply now"] },
    { id: "listing", re: /description|blurb|categor|keyword|a\+|editorial|amazon (page|listing)|kdp/i,
      a: () => `The Amazon page is where browsers decide. The usual quick wins:

- Open the description with a **one-line hook**, not "This book is about…".
- Aim for **150 to 300 words**, with a reader or reviewer quote near the top.
- Use all **3 categories**, picking specific niches where similar books rank.
- Fill all **7 keyword** slots with phrases readers actually search.
- Add **A+ Content** and **Editorial Reviews**; both are free.

Want me to check yours?`,
      chips: ["Check my book listing"] },
    { id: "audio", re: /audio ?book|narrat|acx|audible/i,
      a: () => "We help plan and coordinate audiobooks: whether it's worth it for your book, choosing a narrator, the production route and how to promote the release. Ask for a quote on apply.html." },
    { id: "website", re: /website|site|domain|landing page/i,
      a: () => "We build hand-coded, fast author websites that Google can find: book pages with buy links, an about page and a newsletter sign-up, so readers who hear about you have somewhere to go. Want to see examples? Have a look at work.html." },
    { id: "email", re: /email list|newsletter|mailchimp|subscribers|mailing list|reader magnet/i,
      a: () => "A reader email list is the one audience you own: every new book can launch to people who already want it. We set up the list and sign-up, create a reader magnet, and write launch emails and newsletters." },
    { id: "results", re: /results? page|track|report|transparen|dashboard|show (me )?(the )?(work|progress)/i,
      a: () => "Every client gets a private, live results page: Amazon rank over time, every action we took and when, ratings, readers sent and list growth. Nothing hidden, no vague monthly summaries." },
    { id: "work", re: /portfolio|examples?|past (work|clients)|previous|case stud|who have you worked|clients/i,
      a: () => "You can see real covers, mockups and campaigns on work.html, including work for R. Janet Walraven's *Hector and Heloise in Paris*. We never publish client figures without permission, so ask us and we'll share what we can by email." },
    { id: "who", re: /who (is|are) (michael|you|behind)|founder|about (you|okane|michael)|ayanfe/i,
      a: () => "Okane Creative was founded in 2024 by Michael Okanlawon. We help independent and traditionally published authors reach readers, and we work entirely by email with authors around the world. Read more on about.html." },
    { id: "bot", re: /are you (a )?(bot|ai|human|real|robot|person)|am i talking to/i,
      a: () => `I'm an AI assistant, not a person. For anything important, or if you'd simply prefer a human, email Michael at ${mailLink()} and he'll reply personally.` },
    { id: "contact", re: /contact|email (you|address)|reach (you|michael)|talk to (a )?(human|person|someone|michael)|human/i,
      a: () => `You can email Michael directly at ${mailLink()}. He replies personally, usually within a day.` },
    { id: "thanks", re: /^(thanks|thank you|thx|cheers|great|ok(ay)?|cool|awesome|perfect)\b/i,
      a: () => "You're welcome! Anything else I can help with?", chips: ["Check my book listing", "Apply now"] },
  ];

  function localAnswer(text, strict) {
    const t = text.trim();
    for (const A of ANSWERS) {
      if (!A.re.test(t)) continue;
      if (strict && t.split(/\s+/).length > 9 && !["selling", "checkup"].includes(A.id)) continue;
      return A;
    }
    return null;
  }
  const FALLBACK = () => `I'm not sure I can answer that one properly here. I can explain our services, prices and process, run a book checkup, or help you work out why a book isn't selling. For anything else, Michael will answer personally at ${mailLink()}.`;

  // ---------------------------------------------------------------- the book checkup
  const FIELDS = [
    ["title", "Book title", "text", "Your book's title", true],
    ["link", "Amazon link", "url", "https://www.amazon.com/dp/…"],
    ["format", "Format you're checking", "select", ["Ebook", "Paperback", "Hardcover", "Audiobook"]],
    ["publishing", "Published by", "select", ["Self-published (KDP)", "Traditional publisher", "Hybrid / paid publisher"]],
    ["price", "Price ($)", "number", "e.g. 4.99"],
    ["rank", "Best Sellers Rank", "number", "e.g. 450000"],
    ["ratings", "Number of ratings", "number", "e.g. 12"],
    ["stars", "Average stars", "number", "e.g. 4.4"],
    ["categories", "Categories shown under the rank", "select", ["", "0", "1", "2", "3"]],
    ["published", "Publication date", "month", ""],
    ["description", "Your book description (paste it)", "textarea", "Paste the description from your Amazon page"],
  ];

  function checkupForm() {
    const b = state.book || {};
    const field = ([name, label, type, ph, req]) => {
      const id = `ao-f-${name}`;
      const v = esc(b[name] ?? "");
      let ctl;
      if (type === "select") {
        ctl = `<select id="${id}" name="${name}">${ph.map((o) => `<option value="${esc(o)}" ${String(b[name] ?? "") === o ? "selected" : ""}>${o === "" ? "Not sure" : esc(o)}</option>`).join("")}</select>`;
      } else if (type === "textarea") {
        ctl = `<textarea id="${id}" name="${name}" rows="4" placeholder="${esc(ph)}">${v}</textarea>`;
      } else {
        const extra = type === "number" ? ` inputmode="decimal" step="any" min="0"` : "";
        ctl = `<input id="${id}" name="${name}" type="${type}" placeholder="${esc(ph)}" value="${v}"${extra}${req ? " required" : ""}>`;
      }
      const wide = ["title", "link", "description", "categories"].includes(name) ? " ao-wide" : "";
      return `<label class="ao-field${wide}" for="${id}"><span>${label}${req ? " *" : ""}</span>${ctl}</label>`;
    };
    const el = bubble("bot", `
<p><strong>Book checkup.</strong> Copy what you can from your book's Amazon page. Fill in what you know: every detail makes the checkup sharper. It takes about a minute.</p>
<form class="ao-card ao-check" novalidate>
  <div class="ao-grid">${FIELDS.map(field).join("")}</div>
  <p class="ao-hint">Best Sellers Rank and categories are under "Product details" on your Amazon page.</p>
  <p class="ao-err" role="alert"></p>
  <button class="ao-btn" type="submit">Run my checkup</button>
</form>`, "ao-wide-msg");
    const f = el.querySelector("form");
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(f).entries());
      if (!data.title.trim()) { f.querySelector(".ao-err").textContent = "Please add the book title."; f.title.focus(); return; }
      state.book = data;
      save();
      el.remove();
      add("user", `Checkup for "${data.title.trim()}"`, `<p>Checkup for <strong>${esc(data.title.trim())}</strong></p>`);
      showResults(data);
    });
    setTimeout(() => f.querySelector("input,select")?.focus(), 50);
  }

  const num = (v) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? n : null; };
  const plural = (n, one, many) => (n === 1 ? one : many);

  // The same rules as the Okane app's listing review (leads.py: audit_lead).
  function audit(b) {
    const findings = [], strengths = [];
    const self = /self/i.test(b.publishing || "");
    const who = self ? "you can change this in KDP" : "your publisher can change this";
    const find = (sev, area, short, fix) => findings.push({ sev, area, short, fix });

    const desc = (b.description || "").trim();
    const ratings = num(b.ratings), stars = num(b.stars), rank = num(b.rank), price = num(b.price);
    if (desc) {
      const words = desc.split(/\s+/).length;
      if (words < 120) find(words < 70 ? 3 : 2, "Description", `Your description is only about ${words} words. Amazon allows up to 4,000 characters, and that space is where browsers decide whether to buy.`, "Expand it to roughly 150–300 words: a one-line hook, the stakes or the promise, then why readers love it.");
      const first = desc.split(/(?<=[.!?])\s/)[0];
      if (/^(this|in this|the book|book \d|a novel|from the author|written by|author)\b/i.test(first) || first.split(/\s+/).length > 40)
        find(2, "Description", `It opens with “${first.split(/\s+/).slice(0, 8).join(" ")}…”, which describes the book instead of hooking the reader.`, "Open with one short, bold line that makes a reader need to know more, ideally styled as a headline.");
      if (!/★|stars|praise|bestsell|award|winner|acclaimed|“|"/i.test(desc) && (ratings ?? 0) < 50)
        find(1, "Description", "The description has no praise, endorsements or awards in it.", "Add one or two short quotes from readers, reviewers or another author near the top.");
    }
    if (ratings !== null) {
      if (ratings < 10) find(3, "Reviews", `With ${ratings} ${plural(ratings, "rating", "ratings")}, many browsers will hesitate to try an author they don't know.`, "Run an early-reader review push (advance copies to genre readers and book bloggers) before spending on ads.");
      else if (ratings < 40) find(2, "Reviews", `With ${ratings} ratings, the book has some social proof, but not yet enough to convert most browsers.`, "A small review campaign aimed at your genre's readers lifts every other promotion you run.");
      else if (ratings >= 100) strengths.push(`${ratings.toLocaleString()} ratings: strong social proof.`);
    }
    if (stars !== null && stars > 0) {
      if (stars < 4.0) find(2, "Reviews", `The average rating is ${stars} stars.`, "Read the critical reviews for a pattern; often the cover or description promises a different book than the story delivers.");
      else if (stars >= 4.3) strengths.push(`${stars}-star average: readers who find it like it.`);
    }
    const cats = b.categories === "" || b.categories == null ? null : Number(b.categories);
    if (cats !== null && cats < 3) {
      if (cats === 0) find(2, "Categories", "Amazon isn't showing the book ranked in any category, so it's missing from the bestseller lists readers browse.", `Choose 3 specific categories where similar books rank; ${who}.`);
      else find(cats === 1 ? 2 : 1, "Categories", `Amazon shows the book ranked in only ${cats} ${plural(cats, "category", "categories")}. Books can be listed in 3, and well-chosen niche categories are easier to rank high in.`, `Choose 3 specific categories where similar books rank; ${who}.`);
    }
    if (rank) {
      if (rank > 1000000) find(3, "Sales", `At #${rank.toLocaleString()} in the store, the book is selling very rarely right now.`, "Fix the listing first, then drive a short burst of sales (newsletter features, a price promotion) to restart Amazon's recommendations.");
      else if (rank > 300000) find(2, "Sales", `At #${rank.toLocaleString()} in the store, the book is selling only occasionally, so a few extra sales a day would move it a long way.`, "A focused promotion, timed with listing fixes, is the fastest way to move the rank.");
      else if (rank < 20000) strengths.push(`Ranked #${rank.toLocaleString()}: selling steadily.`);
    }
    if (price && /ebook|kindle/i.test(b.format || "")) {
      if (self && price > 9.99) find(2, "Price", `At $${price.toFixed(2)}, the ebook earns you 35% instead of 70%, because KDP's 70% royalty only applies between $2.99 and $9.99.`, "Test a price between $2.99 and $5.99: you keep more per copy and look less risky to new readers.");
      else if (self && price < 2.99) find(1, "Price", `At $${price.toFixed(2)}, the ebook earns 35%; at $2.99 or more it would earn 70%.`, "Keep $0.99 for short promotions and set the regular price at $2.99 or above.");
      else if (!self && price > 9.99) find(2, "Price", `At $${price.toFixed(2)}, the ebook is likely priced above many of the books it competes with.`, "Ask your publisher about a lower ebook price or a limited-time discount around a promotion.");
    }
    if (b.published) {
      const d = new Date(b.published.length === 7 ? b.published + "-01" : b.published);
      const age = (Date.now() - d.getTime()) / 864e5;
      if (age >= 0 && age <= 90) strengths.push("In its first 90 days: the best time to build momentum.");
      else if (age > 540 && (ratings ?? 0) < 20) {
        const y = age / 365;
        find(2, "Timing", `The book came out about ${y >= 1.5 ? Math.round(y) + " years" : Math.floor(age / 30) + " months"} ago and has few ratings, which makes it a strong candidate for a relaunch.`, "Refresh the description and categories, then relaunch with a price promotion and review push.");
      }
    }
    findings.sort((a, b2) => b2.sev - a.sev);
    return { findings, strengths };
  }

  function showResults(b) {
    const { findings, strengths } = audit(b);
    const count = (s) => findings.filter((f) => f.sev === s).length;
    const sevName = ["", "Small", "Medium", "Big"];
    const known = ["rank", "ratings", "stars", "categories", "description", "price"].filter((k) => String(b[k] ?? "").trim()).length;
    const thin = known < 3;
    const list = findings.slice(0, 6).map((f) => `
<li class="ao-f ao-s${f.sev}"><span class="ao-tag">${sevName[f.sev]} · ${esc(f.area)}</span>
  <p>${esc(f.short)}</p><p class="ao-fix"><strong>Fix:</strong> ${esc(f.fix)}</p></li>`).join("");
    const good = strengths.map((s) => `<li>${ICON.check}<span>${esc(s)}</span></li>`).join("");
    const summary = findings.length
      ? `<div class="ao-sum"><span class="ao-pill ao-s3">${count(3)} big</span><span class="ao-pill ao-s2">${count(2)} medium</span><span class="ao-pill ao-s1">${count(1)} small</span></div>`
      : "";
    const head = findings.length
      ? `<p><strong>Here's what's holding <em>${esc(b.title)}</em> back,</strong> most important first.</p>`
      : `<p><strong>No clear problems in the details you gave.</strong> That's a good sign, though the checkup can only see what you entered.</p>`;
    const html = `
<div class="ao-card ao-results">
  ${head}${summary}
  ${list ? `<ol class="ao-flist">${list}</ol>` : ""}
  ${good ? `<p class="ao-sub">Working well</p><ul class="ao-good">${good}</ul>` : ""}
  <p class="ao-note">${thin ? "You left several details blank, so this is a partial picture. " : ""}This checkup uses only what you entered. Our free full review also looks at your cover, title, competing books and keywords.</p>
  <div class="ao-actions"><button type="button" class="ao-btn" data-act="lead">Get my free full review</button><button type="button" class="ao-btn ao-ghost" data-act="edit">Edit details</button></div>
</div>`;
    const text = `Checkup results for "${b.title}": ` + (findings.length
      ? findings.slice(0, 6).map((f) => `[${sevName[f.sev]} ${f.area}] ${f.short} Fix: ${f.fix}`).join(" ")
      : "no clear issues from the details given.") + (strengths.length ? " Working well: " + strengths.join(" ") : "");
    add("bot", text, html, { chips: aiOnline ? ["What should I fix first?", "How would you promote it?", "Research books like mine"] : ["What should I fix first?", "How much does it cost?"] });
  }

  // The free full review request: goes to your Okane app as a scored lead, or by email.
  function leadForm() {
    const b = state.book || {};
    const el = bubble("bot", `
<p><strong>Free full review.</strong> Michael will look at your whole book page and reply by email with specific fixes, usually within a day or two. No obligation.</p>
<form class="ao-card ao-lead" novalidate>
  <div class="ao-grid">
    <label class="ao-field"><span>Your name *</span><input name="name" autocomplete="name" required></label>
    <label class="ao-field"><span>Email *</span><input name="email" type="email" autocomplete="email" required></label>
    <label class="ao-field ao-wide"><span>Book title *</span><input name="book_title" value="${esc(b.title || "")}" required></label>
    <label class="ao-field ao-wide"><span>Anything we should know? <em>(optional)</em></span><textarea name="message" rows="2" placeholder="Your goals, a launch date, what you've tried…"></textarea></label>
    <label class="ao-hp" aria-hidden="true">Company website <input name="company_website" tabindex="-1" autocomplete="off"></label>
    <label class="ao-consent ao-wide"><input type="checkbox" name="consent" required> <span>Okane Creative may email me about my book and this review.</span></label>
  </div>
  <p class="ao-err" role="alert"></p>
  <button class="ao-btn" type="submit">Send my request</button>
</form>`, "ao-wide-msg");
    const f = el.querySelector("form");
    setTimeout(() => f.name.focus(), 50);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries());
      const err = f.querySelector(".ao-err");
      if (!d.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.email.trim()) || !d.book_title.trim()) { err.textContent = "Please add your name, a valid email and the book title."; return; }
      if (!d.consent) { err.textContent = "Please tick the box so we can email you the review."; return; }
      const { findings } = audit(b);
      const summary = findings.slice(0, 6).map((x) => `- ${x.short}`).join("\n");
      const payload = {
        via: "assistant", name: d.name.trim(), email: d.email.trim(), book_title: d.book_title.trim(),
        amazon_url: b.link || "", company_website: d.company_website || "",
        publishing: { "Self-published (KDP)": "Self-published", "Traditional publisher": "Traditional publisher", "Hybrid / paid publisher": "Hybrid / paid publisher" }[b.publishing] || "",
        services: ["Free listing review"],
        message: (d.message || "").trim() + (summary ? "\n\nAssistant checkup found:\n" + summary : ""),
        checkup: { rank: b.rank, ratings: b.ratings, stars: b.stars, price: b.price, format: b.format, categories: b.categories, description: b.description, published: b.published ? b.published + (b.published.length === 7 ? "-01" : "") : "" },
      };
      const btn = f.querySelector("button");
      btn.disabled = true; btn.textContent = "Sending…";
      let sent = false;
      if (API) {
        try {
          const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
          sent = r.ok;
        } catch { sent = false; }
      }
      el.remove();
      if (sent) {
        add("bot", "Request sent. Michael will email your full review, usually within a day or two.", `<p>${ICON.check.replace("<svg", '<svg class="ao-ok"')} <strong>Request sent.</strong> Michael will email your full review to ${esc(payload.email)}, usually within a day or two. Keep an eye on your spam folder just in case.</p>`, { chips: ["How does it work?", "Which package is right for me?"] });
      } else {
        const body = `Hi Michael,\n\nI'd like a free full review of my book.\n\nName: ${payload.name}\nBook: ${payload.book_title}\nAmazon link: ${payload.amazon_url || "-"}\n\n${payload.message}`.trim();
        add("bot", "Almost done: send the email to request the review.", `<p><strong>Almost done.</strong> Tap below to send the request from your own email; everything is already filled in.</p><p><a class="ao-btn ao-link" href="mailto:${EMAIL}?subject=${encodeURIComponent("Free full review: " + payload.book_title)}&body=${encodeURIComponent(body)}">Open the email</a></p>`);
      }
    });
  }

  // ---------------------------------------------------------------- AI
  async function askAI() {
    const history = state.items.filter((i) => i.text).map((i) => ({ role: i.role === "user" ? "user" : "assistant", content: i.text })).slice(-16);
    const r = await fetch(AI_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history, book: state.book || null, research: true }),
    });
    let data = {};
    try { data = await r.json(); } catch { /* not JSON */ }
    if (data.ok) return data;
    if (data.error && data.error !== "offline") return { limit: data.error };
    throw new Error("offline");
  }

  // ---------------------------------------------------------------- conversation
  const AI_FIRST = new Set(["What should I fix first?", "How would you promote it?", "Research books like mine"]);
  async function handle(text, fromChip = false) {
    text = text.trim();
    if (!text || busy) return;
    if (text === "Get my free full review") { add("user", text); leadForm(); return; }
    if (text === "Check my book listing" || text === "What does a free review include?") {
      add("user", text);
      if (text.startsWith("What does")) add("bot", "A free review looks at your whole book page: the description, cover and title against your genre, categories and keywords, reviews, price and how competing books present themselves. You get specific fixes, ranked by impact, by email. Let's start with a quick checkup.");
      checkupForm();
      return;
    }
    if (text === "Apply now") { add("user", text); add("bot", "The application takes about two minutes, and Michael replies personally.", '<p>The application takes about two minutes, and Michael replies personally.</p><p><a class="ao-btn ao-link" href="apply.html">Open the application</a></p>'); return; }
    add("user", text);

    // Short, common questions get an instant answer; everything else goes to the AI when it's online.
    const local = localAnswer(text, aiOnline);
    if (local && local.action === "checkup") { checkupForm(); return; }
    const useLocal = local && !(aiOnline && AI_FIRST.has(text)) &&
      (fromChip || !aiOnline || (text.split(/\s+/).length <= 9 && !state.book));
    if (useLocal || !aiOnline) {
      busy = true;
      const stop = typing();
      await new Promise((r) => setTimeout(r, 450 + Math.random() * 350));
      stop(); busy = false;
      if (local) add("bot", local.a(), null, { chips: local.chips });
      else if (text === "What should I fix first?" && state.book) fixFirst();
      else add("bot", FALLBACK(), null, { chips: CHIPS_START });
      return;
    }
    busy = true;
    form.classList.add("ao-busy");
    const stop = typing();
    try {
      const res = await askAI();
      stop();
      if (res.limit) add("bot", res.limit);
      else {
        let html = md(res.reply);
        if (res.sources && res.sources.length) {
          html += `<p class="ao-src-h">Sources</p><ul class="ao-src">${res.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.title || s.url)}</a></li>`).join("")}</ul>`;
        }
        add("bot", res.reply, html);
      }
    } catch {
      stop();
      aiOnline = false;
      setStatus();
      if (local) add("bot", local.a(), null, { chips: local.chips });
      else if (text === "What should I fix first?" && state.book) fixFirst();
      else add("bot", FALLBACK(), null, { chips: CHIPS_START });
    } finally {
      busy = false;
      form.classList.remove("ao-busy");
    }
  }

  function fixFirst() {
    const { findings } = audit(state.book || {});
    if (!findings.length) { add("bot", "From what you entered, nothing stands out as urgent. The free full review would look at the cover, title and competing books, which the checkup can't see.", null, { chips: ["Get my free full review"] }); return; }
    const f = findings[0];
    add("bot", `Start with the biggest one: **${f.area.toLowerCase()}**.\n\n${f.short}\n\n**What to do:** ${f.fix}\n\nFix the book page before spending money sending people to it: promotions and ads work far better on a page that converts.`, null, { chips: ["Get my free full review", "How much does it cost?"] });
  }

  // ---------------------------------------------------------------- open, close, restore
  function greet() {
    add("bot", "Hi! I'm Okane's assistant. I can help you work out why a book isn't selling, check your Amazon listing in about a minute, or answer questions about how we work. What would you like to do?", null, { chips: CHIPS_START });
  }
  function restore() {
    log.innerHTML = "";
    state.items.forEach((item, i) => {
      const el = bubble(item.role, item.html);
      if (i === state.items.length - 1 && item.chips && item.role === "bot") chipsRow(item.chips, el);
    });
  }
  function openPanel() {
    panel.hidden = false;
    root.classList.remove("ao-nudge");
    root.classList.add("ao-open");
    launch.setAttribute("aria-expanded", "true");
    state.open = true; save();
    if (!state.items.length) greet(); else if (!log.children.length) restore();
    scrollDown();
    if (matchMedia("(min-width: 721px)").matches) input.focus({ preventScroll: true });
  }
  function closePanel() {
    panel.hidden = true;
    root.classList.remove("ao-open");
    launch.setAttribute("aria-expanded", "false");
    state.open = false; save();
    launch.focus({ preventScroll: true });
  }
  launch.addEventListener("click", () => { root.classList.remove("ao-nudge"); panel.hidden ? openPanel() : closePanel(); });
  root.querySelector(".ao-tip-x").addEventListener("click", () => root.classList.remove("ao-nudge"));
  root.querySelector(".ao-tip-go").addEventListener("click", () => {
    root.classList.remove("ao-nudge");
    openPanel();
    handle("Check my book listing", true);
  });
  root.querySelector(".ao-close").addEventListener("click", closePanel);
  root.querySelector(".ao-reset").addEventListener("click", () => {
    state.items = []; state.book = null; save();
    log.innerHTML = ""; greet(); input.focus({ preventScroll: true });
  });
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  log.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b || busy) return;
    if (b.dataset.act === "lead") { add("user", "Get my free full review"); leadForm(); }
    if (b.dataset.act === "edit") checkupForm();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value;
    input.value = "";
    input.style.height = "";
    handle(v);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  });

  // Any link or button on the page with data-ask opens the assistant (with an optional question).
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-ask]");
    if (!t) return;
    e.preventDefault();
    openPanel();
    if (t.dataset.ask) handle(t.dataset.ask, true);
  });

  if (state.open && matchMedia("(min-width: 721px)").matches) openPanel();
  else if (!sessionStorage.getItem("okane-ao-seen")) {
    // A gentle nudge, once per visit, after the visitor has had time to look around.
    setTimeout(() => { if (panel.hidden) root.classList.add("ao-nudge"); }, 9000);
    try { sessionStorage.setItem("okane-ao-seen", "1"); } catch { /* ignore */ }
  }
})();
