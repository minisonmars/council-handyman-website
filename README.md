# Council Handyman website

The public website for Council Handyman: Home, Services (including what we don't do) and a Request a quote page.

This is the **basic static version**. Cloudflare serves the files in `public/` with no database or other setup.

The full version, with the online quote form (map pin and photos), the private admin area and printable job sheets, is on the [`website-draft`](../../tree/website-draft) branch. Its README explains the extra Cloudflare setup it needs.

## Deploying on Cloudflare

1. In the Cloudflare dashboard, go to **Workers & Pages > Create > Import a repository** and pick `council-handyman-website`.
2. Leave the build command empty, keep the deploy command as `npx wrangler deploy`, and deploy.
3. Open the new Worker, go to **Settings > Domains & Routes > Add > Custom domain**, and enter `handyman.minisonmars.co.uk`.

Every push to `main` then deploys automatically.

## Folder layout

```
public/          The website pages, styles and images
wrangler.jsonc   Cloudflare settings
```

## Working on the site locally

Needs Node.js 20 or later.

```
npm install
npm run dev
```

Then open http://localhost:8787.
