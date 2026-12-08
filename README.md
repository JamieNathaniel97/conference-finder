# Conference Finder

A small offline-capable web app (PWA) for finding and tracking ocean science conferences.

**Live:** https://jamienathaniel97.github.io/conference-finder/

- Filter by 18 topic groups (ocean and marine first, then natural sciences, space, medicine, psychology, social sciences, humanities, education, law, policy, engineering, agriculture, computer science, business) and their subtopics, plus region, reputation tier and date. Sort by date, deadline, name, reputation or your rating.
- Each listing shows dates, location, themes, price, abstract deadline, organiser and credibility.
- Track your own status (interested → submitted → registered → attended), star ratings, notes and deadlines. These are stored only on your device; use Export/Import to back up or move them.
- Known predatory organisers are flagged automatically.

## Updating the conference list

Edit `data/conferences.json` and bump `updated`. Conferences marked `"status": "provisional"` have unconfirmed dates or venues.

Reputation tiers: `flagship` (major society meeting, go if you can), `solid` (worthwhile), `niche` (specialist or trade), `avoid` (predatory or poor value).

When changing `index.html`, `app.js` or `styles.css`, bump `CACHE` in `sw.js` so installed copies update.

Suggestions and corrections: open an issue.
