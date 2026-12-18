# Lakbay

A trip planner that runs in the browser: itinerary by day, route map, budget, bookings, checklist, saved places and notes.

No build step. It is plain HTML, CSS and JavaScript.

## Run it on your computer

Open a terminal in this folder and start any static server:

```
npx serve .
```

or

```
python3 -m http.server 8080
```

Then open the address it prints (for example `http://localhost:8080`).

Trips are saved in the browser you use. Without Supabase they stay on that device.

## Sync between phone and computer (Supabase)

1. Create a project at supabase.com.
2. In the project, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it.
3. Open **Project Settings → API**. Copy the **Project URL** and the **publishable (anon) key**.
4. Paste both into `config.js`.
5. Reload Lakbay, tap the round button at the top right, tick "create the account", and sign in with an email and password. Use the same login on every device.

Use only the publishable (anon) key in `config.js`. The `service_role` / secret key bypasses row level security, so it must never be put in this file or pushed to GitHub.

The publishable key is safe to commit because `schema.sql` turns on row level security: each account can read and write only its own trips.

If you prefer no email confirmation step while testing, turn off **Confirm email** under **Authentication → Sign In / Providers → Email**.

## Use it on a phone

A phone cannot open `localhost` on your computer. Host the folder as a static site (GitHub Pages, Netlify or Cloudflare Pages all serve it as is), then open that address on the phone and sign in.

## Map

- Tiles come from OpenStreetMap through Leaflet. No API key.
- "Find" in the stop and place forms looks up coordinates with OpenStreetMap's Nominatim search. It is meant for light personal use.
- "Open in Google Maps" hands the day's stops to Google Maps for directions.

## Files

```
index.html          page shell
config.js           Supabase URL and publishable key
css/app.css         styles
js/icons.js         inline icons
js/store.js         data, local save, Supabase sync
js/app.js           the eight tabs and their forms
supabase/schema.sql table and security policies
vendor/             Leaflet, SortableJS, supabase-js
```
