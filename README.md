# Okane Creative

**Book marketing and author services for independent and traditionally published authors.**

Live site: https://ayanfemicheal12-beep.github.io/okanecreative/

Okane Creative helps authors reach the readers their books deserve: Amazon listings that convert, launches with momentum, steady promotion, and a live results page that shows every step. Founded in 2024 by Michael Okanlawon. All work happens by email, with authors worldwide.

---

## What's on the site

| Page | What it's for |
|---|---|
| `index.html` | Home: who we help, packages, process, recent work and FAQ |
| `publishing.html` | Publishing packages, prices, process and terms |
| `making.js` | The 3D manuscript-to-book opening (readable source in `making-source/`) |
| `services.html` | Every marketing service in detail |
| `reviews.html` | Client reviews and the form to leave one (edit `reviews.js` to add reviews) |
| `work.html` | Covers, mockups and campaigns, including *Hector and Heloise in Paris* by R. Janet Walraven |
| `about.html` | About Okane Creative and Michael Okanlawon |
| `contact.html` | Get in touch by email |
| `apply.html` | Apply for a campaign or a free listing review |
| `404.html` | Shown when a link is wrong or out of date |

Every page also has **Ask Okane**, an assistant that answers common questions and runs a free one-minute book checkup on an author's Amazon listing.

## How the site is built

- Plain HTML, CSS and JavaScript: no frameworks, no trackers, fast on any phone.
- Images are served as WebP with PNG/JPG fallbacks.
- Search-ready: page descriptions, structured data, social-media previews, and `sitemap.xml`.
- Contact details are protected from email-harvesting bots.
- Hosted free on GitHub Pages from the `main` branch.

## Folders

```
assets/
  styles.css      the design
  site.js         menu, animations, image viewer, protected email links
  assistant.js    the Ask Okane assistant and book checkup
  apply.js        the application form
  config.js       the address of the Okane app (leave empty until the app is online)
  covers/         book covers
  mockups/        book mockups
  work/           campaign graphics
sitemap.xml       the page list for Google
robots.txt        rules for search engines and crawlers
```

## Updating the site

1. Change or replace the files.
2. Commit to `main`.
3. The live site updates within a minute or two.

When the Okane app is online, put its address in `assets/config.js`. Applications then arrive in the app as leads, and the assistant can give full AI answers.

## Credits and rights

Book covers, illustrations and artwork belong to their authors and illustrators. They're shown here as examples of work done for them; please don't reuse them.

Website text and design © 2024–2026 Okane Creative. All rights reserved.
