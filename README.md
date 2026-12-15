# Joliday

Joliday is a mobile-first group trip planner. The sample trips recreate the supplied Home, itinerary, arrivals, Plans, You, recap board, and story mockups. The Explore tab includes a five-day Guatemala itinerary split between Antigua and Lake Atitlán.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run dev
```

Vite runs on port 5173 by default. Run `npm run build` for type checks and a production build. Serve `dist/` with an SPA fallback to `index.html` so direct links to trips, templates, and invitations work. The production build registers an offline service worker.

By default the app opens in demo mode. Changes stay in the browser. Demo invitation links open at the app’s main URL and carry the scheduled activities and notes in the part after `#`. Copy the entire link when sharing. Friends can preview the plan and save a local copy with an RSVP. Read-only itinerary links share a limited activity snapshot. Create a new link after editing the itinerary to share the latest snapshot. Both links can be opened by anyone who has the URL. Private budget and booking confirmation fields are excluded. Demo photos are generated illustrations of the destinations and food shown in the mockups.

### Personal Guatemala 2027 test trip

To create a personal browser-local copy, run `VITE_ENABLE_PRIVATE_GUATEMALA_TEST=true npm run dev -- --host 127.0.0.1` in demo mode and open `/private-test/guatemala-2027` on the local development server. The public Explore catalog includes the generic Guatemala itinerary.

## Build for GitHub Pages

In **Settings → Pages**, use **Deploy from a branch** and select `gh-pages` with `/ (root)`. The `main` branch also contains a prebuilt root for that publishing source. Both builds expect the `/JOYDEMO/` site path.

For an updated build, run `npm ci` and `npm run build:pages`. Publish the contents of `dist/` to the `gh-pages` branch. To refresh a site deployed from `main`, run `npm run sync:pages` and commit the generated root files on `main`. Edit `src/app.html` for changes to the Vite HTML template. Vite uses that template for local development and production builds.

## Host on a custom domain

In GitHub Pages settings, configure a domain you control and point its DNS records at GitHub Pages. For a custom domain served at the root, build the publishing branch with `VITE_PUBLIC_BASE=/ VITE_PUBLIC_ORIGIN=https://your-domain.example npm run build:pages`. Publish the resulting `dist/` files on the Pages branch and use the same origin in the Supabase Auth settings.

## Connect Supabase

1. Apply the SQL migrations in order under `supabase/migrations` to a Supabase project. The migration enables row-level security, Realtime, owner-only budgets, individual ballots, trip membership, and limited invite and itinerary previews.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL and public anon key. Keep the server and service-role keys out of Vite variables.
3. Configure the site URL and auth redirect allowlist in Supabase. Enable email magic links, and configure phone SMS, Google, or Apple if you want those sign-in options.
4. For place search, deploy the `places` Edge Function, add the `GOOGLE_PLACES_API_KEY` secret in Supabase, and set `VITE_ENABLE_PLACES_SEARCH=true`. Enable the Places API (New) for that key. The function requires an authenticated user and limits them to 30 searches an hour.

In connected mode, Supabase Auth supplies the account ID. Postgres stores profiles in `profiles`, trips and itineraries in `trips`, and roles and RSVPs in `trip_members`. Row-level security limits full trip access to members. An invite URL contains only a random trip code. It opens a limited preview and returns the guest to the same invite after sign-in. The RSVP adds that account to the trip, so the trip appears on other devices using the same account. Individual budgets stay in a separate owner-only table. The group’s rounded ceiling is returned after three attending members submit budgets.

Demo trips stay in the browser where they were created. Connected mode starts with the account’s trip list and does not automatically import existing demo trips.

## Integrations

Google Maps directions, Google Flights searches, Google Calendar event links, and `.ics` downloads work without credentials. Reservations, tours, stays, and Beli open in the provider’s own site. Food ideas link to reservation searches on Resy and OpenTable. Joliday shows reminders about upcoming travel and vote deadlines when travelers open the app. The group can also send a reminder from a text message draft. The template budgets are estimates and the flights link opens a search for the user's departure city.

With a FlightAware AeroAPI account, deploy the `flight-status` Edge Function, set `FLIGHTAWARE_API_KEY` as a Supabase secret, and rebuild with `VITE_ENABLE_FLIGHT_STATUS=true`. Connected trips refresh flight status and local times for nearby travel dates when a flight number is saved. Demo mode provides a flight-status search link.

Location suggestions use a bundled, compact index derived from [city-timezones](https://github.com/kevinroberts/city-timezones) under the MIT License and [airport-data-js](https://airportdata.dev/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The index keeps city, region, country, and population fields, and filters airports to those with scheduled service.

### Extract recommendations from trip links

Ideas automatically reads supported links after import. Review the suggested stops under Reference itineraries before shuffling them into the itinerary. The browser demo supports recognizable place links and lists pasted from captions. For authenticated AI extraction, apply the migrations, deploy `idea-recommendations`, set the server-side `GEMINI_API_KEY`, and rebuild with `VITE_ENABLE_AI_IDEAS=true`. The default model is `gemini-2.5-flash`. To use a compatible model, set `GEMINI_IDEA_MODEL` in the Edge Function environment.

The Edge Function uses Gemini URL Context for readable public articles, direct video analysis for public YouTube videos and short uploaded clips, and public caption metadata for TikTok. For automatic TikTok transcripts, set `APIFY_TOKEN` and `APIFY_TIKTOK_ACTOR` to an actor that accepts `postURLs` and `shouldDownloadSubtitles` and returns the transcript as text or timed subtitle segments. If a provider hides its source, use **Add source details** on the reference to paste its caption or transcript. Review extracted suggestions against the source before adding them to the itinerary.

### Weather and travel recaps

On a dated trip, Overview shows forecast days from Open-Meteo starting ten days before travel. Forecasts require an internet connection and a recognizable destination. The supplemental U.S. index comes from GeoNames via cities.json. See [location data attribution](public/location-data-notices.txt).

Rewind uses photos from completed trips with optional photo-level location labels. The sample uses photo tiles recreated from the supplied screenshot. Its six destinations also appear in Explore. Trip covers use bundled generated photos matched to the destination and selected vibes. In Trip look, replace an individual photo, upload a new one, or shuffle the collage. Trip and annual story exports are 1080 × 1920 PNGs.

### Stay confirmations, places, and travel

The stays page reads confirmation screenshots locally in the browser. Review the extracted check-in, check-out, and address before saving. A trip can have multiple stays. Saved stays, arrivals, and departures appear automatically on its itinerary.

Overview opens a trip-named list of itinerary places. Each opens in Google Maps. Itinerary pages continue to offer ready-to-open routes. Google Maps consumer saved lists are managed inside Google Maps. Activity suggestions use known trip places and the configured Google Places service. The public demo can also query Photon, powered by [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Explore ranks the itinerary catalog by your search, optional trip vibes, and home city. Drive times are approximate for the displayed departure city, and flight links open a roundtrip search. The app’s published budget estimates are for ground costs where shown.
