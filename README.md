# Atlas

[Open the travel planner](https://bigden01.github.io/atlas-travel/) · [Report a problem](https://github.com/BigDen01/atlas-travel/issues)

Plan a journey on a map, keep a travel journal and share an itinerary. Atlas is a single-owner, noncommercial web app. The public build can work entirely in a browser. People using separate browsers have separate local copies and no access to the owner's data. A private Supabase project enables sync and live links.

## Plan a trip

1. Choose **Start your own** on the sample trip, or **My trips → New trip**. Name the trip, optionally choose dates, and search for the starting city.
2. Choose **Add stop**, search on the map, or click a location to drop a pin. Use **Search more places online** for stations, street addresses, and landmarks. Set the number of nights and transport mode.
3. Select the transport label between stops. Choose a date and **Search departures** or **Calculate route**. Select an option to replace the estimate. Check travel dates with the operator. Departure times use the origin time zone when known. Changing the trip start clears selected departures. Recheck tickets after moving stops or changing the number of nights.
4. Select a stop to plan days, save ideas, reorder stops, and add notes. **Journal** accepts private text and compressed images. In **Trip options** (the three dots), choose **Mark trip complete** to add it to **My world**.
5. Check **Settings** for offline availability after the first online load. Install from your browser menu, or use Safari’s **Share → Add to Home Screen**. Stored trips, the overview map, rail estimates and journal work offline. Street detail, online searches and remote collaboration require internet. Reopen Atlas online to sync.
6. **Trip options → Export private backup** saves a JSON file with private data, photos and imported tracks. Keep it safe. Use **My trips → Import Atlas backup** to restore a separate copy. Export before changing browsers or clearing site data. Browser storage can be evicted. Signing out retains local copies, so use a trusted device.

## Share

**Share → Copy snapshot link** creates a view-only copy in the URL fragment. It omits photos, private notes, booking codes and recorded GPS tracks. It includes planned stops, dates, activities and ticket details. Anyone who receives it can read or forward it. A snapshot cannot be revoked. Copy a new one to send changes. For long trips use **Print or save as PDF**. When printing a shared URL, disable browser headers and footers.

When cloud sync is configured, **Enable link** creates a live viewer or editor invitation. A viewer sees selected shared photos and saved itinerary updates. An editor can change the itinerary of that trip. Treat the unguessable editor link like a password. Only send it to collaborators you trust. Disable the link to revoke access for all holders of that link. Issue a new link to re-invite a smaller group. Changes refresh while Atlas is open, normally within about 20 seconds. Owner-only notes and GPS are separate. Save a backup before resolving concurrent changes.

## Run locally

Use Node.js 22.12 or newer and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for the offline router and isolated PostgreSQL access tests. Run `npm run build` and `npm run preview` to test the production app with offline support. The static release is in **docs**. Publish that directory over HTTPS using GitHub Pages on the main branch or Cloudflare Pages. Only publish Atlas files. Never commit owner data, real trip backups, credentials, or logs.

## Cloud setup

Use a new Supabase Free project. Avoid paid upgrades and turn off public signups in **Authentication**. Create exactly one confirmed user for the owner in **Authentication → Users**, using a unique password. Run [setup.sql](supabase/setup.sql) once in that project's SQL editor. It binds the application to that user. No other user can create cloud trips. The private schema must stay outside the exposed schemas.

Create a local **.env.local** with the Supabase project URL and its browser-safe publishable key.

```
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_KEY
```

Never put a secret or service-role key in a Vite variable. Build and publish again. Open **Settings**, sign in on each trusted device, and check **Synced**. Existing local trips upload on sign-in. The sample stays local until edited. For a live test, use a fictional trip, open a viewer link in another browser, edit through a separate editor link, then disable both. Verify a private note never appears in the shared view. Photos are stored as compressed images in the database with trip records. Free project storage is finite, so keep images small, export backups, and monitor usage in Supabase. Inactive free projects can pause. Restore them in the Supabase dashboard if links stop updating.

## Recording

Use **Trip options → GPS tracking & GPX import** to import an existing GPX route or track. For background recording deploy the included Supabase Edge Function using the Supabase CLI from the project directory after logging in and linking your private project.

```
supabase functions deploy atlas-track --no-verify-jwt
```

The function accepts only location uploads using a revocable trip-specific device URL. The service-role key stays inside Supabase. Do not publish device URLs or put them in screenshots. With the function deployed, choose **Pair device** and paste the private server URL into [Traccar Client](https://www.traccar.org/client/) before starting recording. Avoid the default demo server. Allow background location, enable offline buffering and try a short walk with the screen locked. Check that a fresh timestamp appears in Atlas. Stop the phone app, let it upload remaining points, then choose **Stop and save path** in Atlas. Test this on your phone before depending on it. A loss of GPS reception can leave gaps. Deleting the cloud trip removes its stored GPS points.

## Data and limitations

- The bundled overview, rail graph, rivers and places come from [Natural Earth](https://www.naturalearthdata.com/) and [world-atlas](https://github.com/topojson/world-atlas). To refresh local rail, river and city data, run `node scripts/data.mjs` in a clean checkout. The estimated rail path follows a generalized European network and can differ from the route in service. Unsupported connections use an approximate line. Flight arcs are illustrative.
- [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/) provide online street detail from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Atlas saves its own overview for offline use.
- Online place and transit queries use [Transitous](https://transitous.org/api/) and its [data sources](https://transitous.org/sources/). Searches disclose the requested places, dates or coordinates to the provider. Respect its policy, attribution, light usage, open-source and noncommercial requirements. Provide contact details on your fork. No service has guaranteed coverage. Estimated, scheduled, and GPS paths serve different purposes.
- There is no paid fare feed. Check current prices and availability on provider sites. Links to flight searches and ticket sellers open outside Atlas. Reservations are never made by Atlas.
- Code is MIT licensed. Data and third-party services have separate terms. Figtree and Lora are included under the SIL Open Font License in the public directory.
