# ShamrezPhotos

A compact Express app for Vercel with the full website and API contained in `index.js`.

## Files
- `index.js` — homepage, admin dashboard, login, media upload signing and delete API
- `package.json` — dependencies
- `.env` — local environment-variable template; replace placeholders locally
- `README.md` — setup notes

## Deploy to Vercel
1. Upload `index.js`, `package.json`, and `README.md` to your GitHub repository.
2. Import the repository into Vercel. Vercel supports Express app deployments; use the detected Node.js/Express setup.
3. Add all values from `.env` in Vercel → Project → Settings → Environment Variables. Do not rely on uploading `.env` to GitHub; Vercel does not load a committed `.env` file as project settings.
4. Redeploy after adding the variables.
5. Open `/` for the homepage and `/admin` for the admin dashboard.

## Cloudflare R2
1. Create an R2 bucket and an API token with Object Read & Write access to that bucket.
2. Connect your owned custom domain to the bucket and set `R2_PUBLIC_BASE_URL` to that public base URL.
3. Configure bucket CORS to allow your deployed Vercel origin with `PUT`, `GET`, and `HEAD`, and `AllowedHeaders: ["*"]`.

## Supported uploads
Images: JPG, PNG, GIF, WEBP. Videos: MP4, WEBM, MOV.

Uploads go directly from the browser to R2 using short-lived signed URLs. Anyone who has a generated public media URL can view that media.

**Security:** Do not commit real credentials or `.env` secrets to GitHub. The `.env` included in this ZIP contains placeholders only. Use Vercel Environment Variables for real values.
