# RYDO — landing page & waitlist (v1.0)

React + Vite build of the new RYDO landing page (Customers / Partner switch) and the 4-step waitlist flow (name → roles → contact → pass). Designs: Figma "rydo-landing-page" (customers 27:140, partners 87:6626, waitlist 76:1641–76:1944).

## Run
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Routes
- `/` landing page (`/?as=partner` opens the partner view)
- `/waitlist` waitlist flow (`/waitlist?as=partner` preselects Drive)

## Waitlist submissions
Submissions go to a Google Sheet through a linked Google Form, and each person gets a confirmation email. Setup: `integrations/google-sheets/SETUP.md`. Set `VITE_WAITLIST_FORM` (see `.env.example`) in `.env.local` and in Netlify.

## Structure
- `src/data.js` landing copy and images for both audiences, plus FAQs
- `src/components/Sections.jsx` every landing section; `Phone.jsx` the iPhone frame
- `src/pages/Landing.jsx`, `src/pages/Waitlist.jsx`
- `src/lib/waitlist-api.js` sends a submission to the sheet
- `src/assets/` `figma/` (new design assets, WebP) and `screens/` (app screenshots); `index.js` is the single import point
- `src/styles/` global, landing and waitlist CSS

## Deploy (Netlify)
`netlify.toml` holds the settings: build `npm run build`, publish `dist`, every path served by the app (so `/waitlist` works), long caching for `/assets`.
1. Netlify → **Add new site → Import an existing project → GitHub** → pick `Rydo-Waitlist-1.0`.
2. Netlify reads the settings from `netlify.toml`; click **Deploy**.
3. **Domain management → Add a domain** → `getrydo.app`, then follow Netlify's DNS steps.

In Netlify → **Site configuration → Environment variables**, set `VITE_WAITLIST_FORM` to cell B2 of the sheet's **Website setup** tab, then redeploy. Locally it goes in `.env.local`. Env files are git-ignored (only `.env.example` is committed).

## City launch email

The backend sends a signed event to `/.netlify/functions/city-launch` after a city is genuinely
launched. Set the same random 32+ character secret in both services:

- Netlify: `CITY_LAUNCH_WEBHOOK_SECRET`
- Backend: `RYDO_WAITLIST_CITY_LAUNCH_TOKEN`
- Backend endpoint: `RYDO_WAITLIST_CITY_LAUNCH_URL=https://getrydo.app/.netlify/functions/city-launch`

The endpoint queues delivery through a Netlify background function. It emails consented waitlist
subscribers whose city matches, and skips contacts removed from the Brevo list or blacklisted for
email. It uses the existing `BREVO_API_KEY` and `BREVO_LIST_ID` (default `8`).

Every launch email has an unsubscribe link (and `List-Unsubscribe` headers for one-click). The link
is signed with `UNSUBSCRIBE_SECRET` if set, otherwise derived from `CITY_LAUNCH_WEBHOOK_SECRET`.
Unsubscribing sets the waitlist record's consent to "No" and removes the contact from the Brevo list.

`city-launch-retry` runs every 15 minutes and restarts launches that failed, stalled or never
started (backoff 15 min doubling to 6 h). After 6 attempts it stops and logs an error; re-sending the
launch event from Admin starts a fresh round.
