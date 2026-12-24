# Free Cloud Hosting Guide (Multi-Device Phone + Laptop Testing)

Is guide se aap **free server** par app host karke multiple phones aur laptops se test kar sakte hain.

## Architecture Note (Subdomain Multi-Tenancy)
Har school ko apna isolated subdomain milta hai (`<slug>.<ROOT_DOMAIN>`), isliye host platform par **wildcard subdomain** ya **Cloudflare DNS** / **`sslip.io`** use hota hai:

1. **Recommended Free Setup (Custom Domain + Cloudflare + Render/Koyeb Free):**
   - **Database:** MongoDB Atlas Free M0 (already configured via `MONGO_URI`).
   - **Backend + Built Web App (Ek hi Free Service):** Render (`Web Service` — Free tier) ya Koyeb par repo connect karein:
     - **Build Command:** `npm run build`
     - **Start Command:** `npm start`
     - **Environment Variables:** Root `.env` ke saare keys Render Environment me paste karein (`NODE_ENV=production`, `FRONTEND_PROTOCOL=https`, `ROOT_DOMAIN=yourdomain.in`).
     - *(Redis optional hai — agar free Redis na ho to server automatically in-process scheduler fallback use karta hai.)*
   - **Wildcard Subdomains & Free SSL:** Cloudflare (Free plan) me domain add karke `*` (CNAME -> Render URL) aur `@` records add karein, SSL mode **Full** rakhein. Ab `admin.yourdomain.in`, `app.yourdomain.in`, aur `<school>.yourdomain.in` har phone/laptop par chalega.

2. **Without Buying Any Domain (Instant Free Testing via Cloudflare Tunnel on Your PC):**
   - Agar domain nahi kharidna hai aur aapke paas free subdomain/Cloudflare Zero Trust ya `cloudflared` hai, ya Oracle Cloud Always Free VPS IP (`1.2.3.4`) par **`1.2.3.4.sslip.io`** ko `ROOT_DOMAIN` bana dein (`*.1.2.3.4.sslip.io` automatically har phone/browser me resolve hota hai!).

3. **Mobile App (Expo Go on Multiple Phones):**
   - `mobile/app.json` ke `extra.rootDomain` me apna hosted `ROOT_DOMAIN` set karein (e.g. `yourdomain.in` ya `1.2.3.4.sslip.io`).
   - `mobile/` me `npx expo start --tunnel` chalayein aur kisi bhi phone par **Expo Go** app se QR code scan karein.

4. **Photo & Logo Storage (Cloudinary Optional):**
   - Free PaaS servers (Render free tier) par restart hone par local disk reset ho sakta hai. Permanently photos/logos save rakhne ke liye free **Cloudinary** account banakar `.env` me `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` bhar dein (system automatic old photo delete karke naya Cloudinary par save karega).
