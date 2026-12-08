# Council Handyman website

The public website for Council Handyman, plus a private area for managing quote requests and job sheets.

- **Public pages:** Home, Services (including what we don't do) and Request a quote.
- **Quote form:** councils describe the job, drop a pin on a map, add notes and upload up to 8 photos.
- **Private admin area** (`/admin`): see every request, change its status, fill in the job sheet, add before and after photos, and print or save the job sheet as a PDF to email to the council.

It runs on Cloudflare's free plan as a single Worker:

| Part | Cloudflare product | Free allowance (checked December 2026) |
| --- | --- | --- |
| Pages and API | Workers with static assets | 100,000 requests a day |
| Request and job data | D1 database | 5 GB |
| Photos | R2 storage | 10 GB |
| Private admin login | Zero Trust Access | Up to 50 users |
| Spam protection | Turnstile | Free |
| Notification emails | Email Service | Free when sending to your own verified address |
| Automatic deploys from GitHub | Workers Builds | 3,000 build minutes a month |

Maps use OpenStreetMap, and postcode search uses the free [postcodes.io](https://postcodes.io) service.

## Folder layout

```
public/          The website pages, styles, scripts and images
public/admin/    The private admin pages
src/             The Worker: API, admin login check and email notification
migrations/      Database tables
wrangler.jsonc   Cloudflare settings
```

## One-off setup in Cloudflare

You only need to do this once. All of it is in the Cloudflare dashboard.

### 1. Create the database

1. Go to **Storage & Databases > D1 SQL Database > Create**.
2. Name it `council-handyman` and create it.
3. Copy its **Database ID** and paste it into `wrangler.jsonc` in place of `REPLACE_WITH_YOUR_D1_DATABASE_ID` (or send it to Claude to do).

### 2. Create the photo storage

1. Go to **R2 Object Storage**. If it's your first time, Cloudflare asks you to enable R2, which may need a payment card on file. Usage stays free within the allowance above.
2. Create a bucket called `council-handyman-photos`. Leave it private (no public access).

### 3. Connect the GitHub repo

1. Go to **Workers & Pages > Create > Import a repository** and pick `council-handyman-website`.
2. Set the **Deploy command** to `npm run deploy`. This sets up the database tables, then publishes the site.
3. Leave the build command empty and deploy.

From now on, every push to `main` deploys automatically.

### 4. Add the subdomain

1. Open the new Worker, go to **Settings > Domains & Routes > Add > Custom domain**.
2. Enter `handyman.minisonmars.co.uk`.

When you move to `councilhandyman.co.uk`, add that domain here too and update `SITE_URL` in `wrangler.jsonc`.

### 5. Lock down the admin area (Cloudflare Access)

The admin area refuses everyone until this step is done.

1. Go to **Zero Trust**. If asked, choose a team name (for example `councilhandyman`) and the **Free** plan.
2. Go to **Access > Applications > Add an application > Self-hosted**.
3. Add two destinations on `handyman.minisonmars.co.uk`, with the paths `admin` and `api/admin`.
4. Add a policy: **Allow**, with the rule **Emails** set to your email address.
5. For the login method, use **One-time PIN** (Cloudflare emails you a code; no password to remember).
6. Save, then open the application's **Overview** and copy the **Application Audience (AUD) Tag**.
7. In the Worker, go to **Settings > Variables and Secrets** and add these as plain text variables:
   - `ACCESS_TEAM_DOMAIN`: your team domain, for example `councilhandyman.cloudflareaccess.com`
   - `ACCESS_AUD`: the AUD tag you copied
   - `ADMIN_EMAILS`: your email address (comma-separate several if you take on staff)

### 6. Notification emails (optional but recommended)

New requests are always saved. This step makes the site email you as well.

1. In the dashboard for `minisonmars.co.uk`, go to **Email > Email Service** and follow the steps to set the domain up for sending.
   - **Important:** if you already receive email at an address on `minisonmars.co.uk`, check before changing any MX records, or that email could stop arriving.
2. Add and verify your own email address as a destination address.
3. In the Worker's **Variables and Secrets**, add:
   - `NOTIFY_TO`: the address to receive notifications
   - `NOTIFY_FROM`: a sending address on your domain, for example `website@minisonmars.co.uk`
4. In `wrangler.jsonc`, remove the `//` from the three `send_email` lines and push.

### 7. Spam protection (optional but recommended)

1. Go to **Turnstile > Add widget**, name it, and add the hostname `handyman.minisonmars.co.uk`. Choose **Managed** mode.
2. In the Worker's **Variables and Secrets**, add:
   - `TURNSTILE_SITE_KEY` (plain text): the site key
   - `TURNSTILE_SECRET` (secret): the secret key

The form shows an "I am human" check once the site key is set.

## Using the admin area

1. Go to `https://handyman.minisonmars.co.uk/admin/` and sign in with the emailed code.
2. Click a request to open it. You can call or email the contact, get directions, and change the status as the job moves on (New, Quote sent, Accepted, Scheduled, Completed, Declined).
3. On site, fill in the job sheet and add before and after photos from your phone or tablet. Photos are resized automatically.
4. Click **Job sheet (print or save PDF)**, then **Print or save as PDF**, and choose **Save as PDF**. Email the PDF to the council.

Private notes are never shown on the job sheet. **Delete this request** removes the request and all its photos, for example if a council asks you to delete their data.

## Working on the site locally

Needs Node.js 20 or later.

```
npm install
echo 'DEV_ALLOW_ADMIN="true"' > .dev.vars   # lets you open /admin locally without Access
npm run db:migrate:local
npm run dev
```

Then open http://localhost:8787. Never set `DEV_ALLOW_ADMIN` in Cloudflare.
