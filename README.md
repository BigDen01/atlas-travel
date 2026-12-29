# Atlas

[Open the travel planner](https://bigden01.github.io/atlas-travel/) · [Report a problem](https://github.com/BigDen01/atlas-travel/issues)

Plan a journey on a map, keep a travel journal and share an itinerary. Atlas is a noncommercial travel planner with private, invite-only cloud accounts. The public build can work entirely in a browser. People using separate browsers have separate local copies and no access to the owner's data. A private Supabase project enables sync and live links.

## Hide or restore trips

In **My trips**, select the crossed-out eye beside a trip. You can also use **Trip options → Hide trip** or the eye in **My world**. To restore it, open **My trips → Hidden trips** and choose **Unhide**. Hiding the active trip opens the next visible one. All trips can be hidden without creating a placeholder trip.

Hidden trips are excluded from your usual library, world map, counts, GPS paths and future travel wraps. Nothing is deleted. This is a personal display preference, so existing sharing links, other members' libraries and previously downloaded files are unaffected. Signed-in preferences sync across devices, including for trips shared with you. Sample and signed-out preferences stay in this browser.

## Appearance

Use the moon or sun in the header to switch themes. **Settings → Appearance** also lets you choose **System** to follow your device (the default). The choice stays in this browser and works offline. Printed itineraries, PDF maps and downloadable travel wraps keep the light paper palette.

## Plan a trip

1. Choose **Start your own** on the sample trip, or **My trips → New trip**. Name the trip, optionally choose dates, and search for the starting city.
2. Choose **Add stop**, search on the map, or click a location to drop a pin. Use **Search more places online** for stations, street addresses, and landmarks. Choose **Same day** to keep the next stop on the same day. A one-night stay moves the next stop to the following day. Set this on your starting point as well. Editing a stop updates day numbers across the trip. Choose a transport mode for each leg.
3. Select the transport label between stops. Choose a date and **Search departures** or **Calculate route**. Select an option to replace the estimate. Check travel dates with the operator. Departure times use the origin time zone when known. Changing the trip start clears selected departures. Recheck tickets after moving stops or changing the number of nights.
4. Select a stop to plan days, save ideas, reorder stops, and add notes. Open an activity or select **Add activity**. Fill in **Public notes** or paste a website or booking page under **Public links**. Choose **Add another link** for more. Clear a field or use the × beside a link to remove it, then choose **Save activity**. Everyone with the itinerary can see these notes and links in live views, snapshots, PDFs and printouts. Avoid URLs that let someone view or manage your reservation. Keep personal details in private stop notes or **Journal**, which accepts private text and compressed images. In **Trip options** (the three dots), choose **Mark trip complete** to add it to **My world**.
5. Check **Settings** for offline availability after the first online load. Install from your browser menu, or use Safari’s **Share → Add to Home Screen**. Stored trips, the overview map, rail estimates and journal work offline. Street detail, online searches and remote collaboration require internet. Reopen Atlas online to sync.
6. **Trip options → Export private backup** saves a JSON file with private data, photos and imported tracks. Keep it safe. Use **My trips → Import Atlas backup** to restore a separate copy. Export before changing browsers or clearing site data. Browser storage can be evicted. Signing out retains local copies, so use a trusted device.

## Travel wrap

**My world** shows routes across planned and completed trips. Filter to completed trips or include all. Select the postcard to enlarge it. **Download PNG** saves a 2000 × 1500 image with trip totals, visited places and a color key for transport. Route lengths are approximate. GPS traces are optional overlays and excluded from route distance. Keep them turned off if you do not want to disclose your path. The unedited sample is excluded once you have a personal trip.

## Photos

Open **Photos & shared album** from a trip or the journal. Choose up to 20 photos at a time from the device or journal. Atlas makes compressed JPEG copies up to 1280 pixels on the longest side. Keep the originals separately.

- **Save to synced folder** writes the selected copies to a directory you pick in a supported desktop browser. Select a shared Google Drive or OneDrive folder synced to the computer. The desktop client handles upload. On compatible devices, **Share to app** uses the system share sheet. **Download ZIP** works without either feature.
- **Upload to shared album** stores new photos in a private Supabase Storage bucket for a synced trip. Older photos remain in their original private table. The owner and editor link holders can upload. Everyone with a live trip link can see and download album photos. Only the owner can remove them. Refresh the album to see new contributions. Each album holds up to 100 photos, subject to available project storage. Photos are loaded six at a time. Deleting a cloud trip deletes its album. Album copies are separate from journal photos and excluded from trip backup files. Disabling a link stops future access through that link. Other people may already have copies.

## Share

**Share → Download itinerary PDF** creates a standalone A4 document with the map, day numbers, dates, transport details, activities, public notes and clickable activity links. It is generated on your device. No account is needed to open the PDF. Check the itinerary and links before sending. Private stop notes, booking reference fields, GPS tracks, photos and journal entries are excluded. The PDF stays as exported even when your trip changes.

**Share → Copy snapshot link** creates a view-only copy in the URL fragment. It omits photos, private notes, booking codes and recorded GPS tracks. It includes planned stops, dates, activities and ticket details. Anyone who receives it can read or forward it. A snapshot cannot be revoked. Copy a new one to send changes. For long trips use **Download itinerary PDF**. When printing a shared URL, disable browser headers and footers.

When cloud sync is configured, **Enable link** creates a live viewer or editor invitation. A viewer sees selected shared photos and saved itinerary updates. An editor can change the itinerary of that trip. Treat the unguessable editor link like a password. Only send it to collaborators you trust. Disable the link to revoke access for all holders of that link. Issue a new link to re-invite a smaller group. Owner-only notes and GPS are separate.

### Invite people and share trips

1. The original administrator opens **Settings → Invite people to Atlas**, enters an email and chooses **Create invitation**. Copy the link immediately and send it privately to that address yourself. Atlas sends no email and never displays that secret again. A new invitation to the same email invalidates the old one. Unused invitations can be canceled in Settings.
2. The recipient opens the link while signed out, enters the exact invited email and creates a password. A link works once for seven days. **Anyone holding both the link and email can claim the account.** There is no additional inbox verification step. Use a verified private channel. Keep your password in a password manager. The built-in email service generally only delivers to project team members.
3. Each member gets their own library, journal, travel wrap and GPS data. Under **Share → Share with Atlas members**, the trip owner grants or removes access by member email. Recipients open **My trips → Shared with me**. Account permissions and bearer links are independent. Disable links separately to fully revoke access. People may have saved copies.
4. Signing out switches to a separate local library. To bring a signed-out trip into an account, export a backup and import it under **My trips**. The original administrator can inherit the pre-upgrade library. Offline data is separated by account ID in IndexedDB, and remains on disk for offline use. Use separate browser profiles on a shared computer. The operator of the hosting project has database-level access.

### Plan together

Open a shared trip and select **Live** (the people icon on small screens) to see other sessions and choose a display name for this trip. Each open tab counts once. Names and presence labels are self-reported, so use the invitation controls to manage access. Changes appear after saving, with an editing indicator while a form is open. Drafts stay local. Snapshots and PDFs stay fixed.

Atlas compares changes with the version you started from. Different fields merge automatically, including separate edits to one activity. For conflicting values, incompatible stop orders, or deleting something another person changed, **Review overlapping edits** lets you choose each value. Keep your editor tab open until it syncs, especially offline. Owner changes are saved on this device. Invited editors have an in-memory queue for the current tab only.

A database trigger sends an empty refresh signal on commit. Clients re-read through the normal access-checked functions and check periodically (60 seconds for personal libraries, 20 seconds for shared views or active GPS) and on reconnect in case a signal was missed. The owner and valid link holders receive a random room ID separate from the trip ID and credentials. Revoking a link rotates the room. Supabase Broadcast and Presence use public topics with unguessable names, not authenticated identities. Anyone who knows the current topic could observe or imitate presence and request refreshes. No trip document, draft, GPS data, invitation key or email is sent in these messages. The presence payload includes a display name, role and editing target (a stop UUID or form type). Only validated database calls can read or change an itinerary.

## Run locally

Use Node.js 22.12 or newer and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for the offline router and isolated PostgreSQL access tests. Run `npm run build` and `npm run preview` to test the production app with offline support. The static release is in **docs**. Publish that directory over HTTPS using GitHub Pages on the main branch or Cloudflare Pages. Only publish Atlas files. Never commit owner data, real trip backups, credentials, or logs.

## Cloud setup

Use a new Supabase Free project. Avoid paid upgrades and turn off public signups in **Authentication**. Create exactly one confirmed user for the owner in **Authentication → Users**, using a unique password. Run [setup.sql](supabase/setup.sql) once in that project's SQL editor. It binds the application to that user. This is the only administrator. The private schema must stay outside the exposed schemas.

Run [collaboration.sql](supabase/collaboration.sql) after setup to enable live collaboration. Skip migrations already applied. It requires Supabase Realtime with Broadcast and Presence available on public topics. Do not add the private trips table to a public replication feed. Without Realtime the periodic sync still works.

Apply [accounts.sql](supabase/accounts.sql), [enrollment.sql](supabase/enrollment.sql) [media.sql](supabase/media.sql) and [visibility.sql](supabase/visibility.sql) in that order, once. Keep **Allow new users to sign up** off. Deploy both Supabase functions from this project using the dashboard or CLI.

```sh
supabase functions deploy atlas-join --no-verify-jwt
supabase functions deploy atlas-media --no-verify-jwt
```

These endpoints validate the single-use invitation or the caller's trip access internally. Keep service credentials exclusively in the function runtime. Atlas creates the private **atlas-albums** bucket on the first upload. Keep the bucket private with no public policies. Downloads use 90-second signed URLs. File removal queues cleanup, retried by later uploads if interrupted. The in-app meter shows the database size and registered album bytes, with a conservative 900 MB album budget. Check the Supabase dashboard for total storage, traffic and other quotas. No paid plan or external SMTP provider is required. The free tier has usage limits.

Set the Auth Site URL and an allowed redirect URL to the exact published address, including the trailing slash. The built-in email service must be able to reach your owner address. Create a local **.env.production.local** with the Supabase project URL and its browser-safe publishable key.

```
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_KEY
```

Never put a secret or service-role key in a Vite variable. Build and publish again. Open **Settings** and sign in with your Atlas owner email and password. Once signed in, choose **Set your Atlas password** to update it. For email access, choose **Use an email link instead** and open only the newest link in the same browser and profile that requested it. Repeated requests can invalidate old links and hit the email rate limit. Check **Synced**. Signed-out trips stay local. The sample stays local until edited. For a live test, use a fictional trip, open a viewer link in another browser, edit through a separate editor link, then disable both. Verify a private note never appears in the shared view. Journal photos remain compressed in personal trip records. Idle sync requests omit unchanged trip documents and GPS sync fetches only new fixes. Free project storage is finite, so keep images small, export backups, and monitor usage in Supabase. Inactive free projects can pause. Restore them in the Supabase dashboard if links stop updating.

## Recording

Use **Trip options → GPS tracking & GPX import** to import an existing GPX route or track. For background recording deploy the included Supabase Edge Function using the Supabase CLI from the project directory after logging in and linking your private project.

```
supabase functions deploy atlas-track --no-verify-jwt
```

The function accepts only location uploads using a revocable trip-specific device URL. The service-role key stays inside Supabase. Do not publish device URLs or put them in screenshots. With the function deployed, choose **Pair device** and paste the private server URL into [Traccar Client](https://www.traccar.org/client/) before starting recording. Avoid the default demo server. Allow background location, enable offline buffering and try a short walk with the screen locked. Check that a fresh timestamp appears in Atlas. Stop the phone app, let it upload remaining points, then choose **Stop and save path** in Atlas. Test this on your phone before depending on it. A loss of GPS reception can leave gaps. Deleting the cloud trip removes its stored GPS points.

## Data and limitations

- The bundled overview, rail graph, rivers and places come from [Natural Earth](https://www.naturalearthdata.com/) and [world-atlas](https://github.com/topojson/world-atlas). To refresh local rail, river and city data, run `node scripts/data.mjs` in a clean checkout. The estimated rail path follows a generalized European network and can differ from the route in service. Unsupported connections use an approximate line. Flight arcs are illustrative. For flights, choose a departure and arrival airport, check availability on Google Flights and save an airport route. Nearby airports are suggestions based on distance and size. To refresh the directory, download airports.csv from [OurAirports](https://ourairports.com/data/) and run `python scripts/airports.py path/to/airports.csv`.
- [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/) provide online street detail from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Atlas saves its own overview for offline use.
- Online place and transit queries use [Transitous](https://transitous.org/api/) and its [data sources](https://transitous.org/sources/). Searches disclose the requested places, dates or coordinates to the provider. Respect its policy, attribution, light usage, open-source and noncommercial requirements. Provide contact details on your fork. No service has guaranteed coverage. Estimated, scheduled, and GPS paths serve different purposes.
- Atlas requests published fare products with each timetable search. It displays simple fares when the feed provides them and skips ambiguous combinations. These are published fares, with no live inventory guarantee. There is no paid fare feed. Check current prices and availability on provider sites. Links to flight searches and ticket sellers open outside Atlas. Reservations are never made by Atlas.
- Code is MIT licensed. Data and third-party services have separate terms. Figtree and Lora are included under the SIL Open Font License in the public directory.
