# Put SRM CARS online

Three parts, in this order: **database (Supabase) → website (Cloudflare Pages) → your domain**.
Each part takes about 10 minutes.

---

## 1. Database: Supabase

1. In your Supabase project, open **SQL Editor → New query**.
   - Paste all of `supabase/setup.sql`, then click **Run**. That one file is the whole database
     (`schema.sql`, `schema-2.sql` … in the right order), for a new, empty project only.
   - The separate `schema-*.sql` files are the steps the live project got one by one; new ones are also added to `setup.sql`.
2. Go to **Project Settings → API** and copy two things:
   - the **Project URL**
   - the **anon / publishable key** (never the `service_role` key)
3. Put them in a file called `.env` in this folder. Copy `.env.example` to start:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_…
   ```
   With `.env` present, the app uses the real database. Without it, it runs on demo data.
4. **Email sign-in for customers' Gmail.** Supabase's free built-in mailer only sends to your own team, so add a sender:
   - **Authentication → Emails → SMTP Settings → Enable custom SMTP**.
   - For Gmail: host `smtp.gmail.com`, port `587`, username = your Gmail, password = a Google **App password** (Google Account → Security → 2-Step Verification → App passwords).
   - Sender name `SRM CARS`.
5. **Email code** (so the email shows a 6-digit code, not only a link):
   - Go to **Authentication → Emails → Magic Link**.
   - Make sure the message contains `{{ .Token }}`, for example: `Your SRM CARS code is {{ .Token }}`.
6. **Become the owner.**
   - Open the app and sign in once with your email.
   - Then run this in the SQL Editor, using your own email:
   ```sql
   update public.profiles set role = 'owner'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
   - From then on, add your staff from **Admin → Staff**. They sign in once first.
7. **Add your cars** in **Admin → Cars → Add a car**, with photos.
8. **Office details**: edit the phone, WhatsApp number and address in `src/lib/config.js`.

### Google sign-in ("Continue with Google")

1. In Google Cloud Console, open **APIs & Services → Credentials → Create OAuth client ID** and choose **Web application**.
2. Under **Authorised redirect URI**, enter `https://xxxx.supabase.co/auth/v1/callback`.
3. In Supabase, go to **Authentication → Providers → Google**, turn it on, and paste the Client ID and Secret.

---

## 2. Website: Cloudflare Pages

1. Put this folder on GitHub as a **private** repository. Customer data in the backups must stay private.
   ```bash
   git remote add origin https://github.com/<you>/srm-cars.git
   git push -u origin main
   ```
2. Go to Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**, then pick the repo.
3. Build settings:

   | Setting | Value |
   |---|---|
   | Framework preset | Vite |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (same values as `.env`) and `NODE_VERSION` = `22` |

4. Click **Save and Deploy**. You get an address like `srm-cars.pages.dev`.
   - Every push to `main` updates the site by itself.
   - `public/_redirects` makes links like `/bookings/12` work after a refresh.
   - `public/_headers` handles caching and basic security.

---

## 3. Your domain

1. In the Pages project, go to **Custom domains → Set up a custom domain**.
   - Enter `srmcars.com` or `app.srmcars.com`.
2. If the domain's DNS is already on Cloudflare, it connects by itself in a few minutes.
3. If it's elsewhere:
   - **For a subdomain** like `app.srmcars.com`: add a CNAME record pointing to `srm-cars.pages.dev`.
   - **For the main domain**: move the domain's nameservers to Cloudflare. This is easiest and also gives free SSL.
4. Back in Supabase, go to **Authentication → URL Configuration**:
   - Set **Site URL** to `https://your-domain`.
   - Under **Redirect URLs**, add both `https://your-domain/**` and `https://srm-cars.pages.dev/**`.

---

## Daily backup (GitHub Actions)

`.github/workflows/backup.yml` saves the database every night and keeps Supabase from pausing. To turn it on:
1. In the GitHub repo, go to **Settings → Secrets and variables → Actions**.
2. Add `SUPABASE_DB_URL` (Supabase → Connect → Session pooler string with your DB password).
3. Add `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

## Before you open to customers

- [ ] Office phone, WhatsApp and address set in `src/lib/config.js`
- [ ] Real cars with photos added in Admin → Cars
- [ ] Email template shows the code (step 1.4)
- [ ] You are owner; staff accounts added
- [ ] Test one booking end to end with a friend's account: book → approve → hand over → return

## GitHub Pages (current home of the app)

- Live app: https://suhaib11111.github.io/srm-cars/ · Demo (fake data): https://suhaib11111.github.io/srm-cars/demo/
- `.github/workflows/pages.yml` builds and publishes both on every push to `main` (about 2 minutes).
- Repo secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key only).
- Supabase → Authentication → URL Configuration → Redirect URLs must include `https://suhaib11111.github.io/srm-cars/**` (Google sign-in).
- The repo is PUBLIC, so `backup.yml` skips itself (its dumps hold customer data). Run backups from a private repo instead.
- Pictures and links go through `src/lib/asset.js` so the app works inside the `/srm-cars/` folder.

## Staff desk (walk-in rentals, reminders, monthly sales)

- `/staff` is the staff desk for an iPad or laptop (sidebar ≥ 900px, tabs on smaller screens). The old phone list is at `/staff/today`.
- `supabase/schema-4.sql` (applied 27 Nov 2026) adds walk-in rentals: bookings with `source = 'walkin'`, a name + phone instead of an account,
  and `reminded_at` for the WhatsApp reminders. Staff rent a car out with the `staff_rent_out` function.
- Reminders: from 7 days before the return time, every 3 hours. App customers see them in Notifications (dot on the bell);
  walk-in customers get a WhatsApp message staff send from the desk, in the language picked on the rental form.
- Monthly sales on the desk: owner and managers only. Accounts need the staff/manager/owner role (see "make yourself owner" above).
- `supabase/schema-5.sql` (run it in the SQL Editor): desk rentals can be linked to a signed-up customer (their in-app reminders,
  the rental shows in their app) and a `notices` table for in-app messages staff send. Until it runs, the desk still works for walk-ins
  and shows "This needs the database update" for the new parts.
- Desk → Customers: everyone with an account, with their ID and licence photos (private bucket; only the customer and staff can open them).

## Staff page (staff.html) – one page for all staff, owner tools behind the owner password

- Live: https://suhaib11111.github.io/srm-cars/staff.html · Demo: …/srm-cars/demo/staff.html (owner password `123456`).
- The car menu (index.html) and the staff page are two pages of one Vite build (`vite.config.js` → `build.rollupOptions.input`).
  Same data, same sign-in. Old `/staff` and `/admin` links forward to the staff page.
- Installs as its own app ("SRM CARS Staff", `public/staff.webmanifest`): Edge/Chrome → the install icon in the address bar.
  It opens in its own window, with its own icon on the desktop, Start menu and taskbar.
- Run `supabase/schema-6.sql`: staff can add/edit cars (and photos); owner password (bcrypt, unreadable table, 5 tries → 15 min block);
  typing it on a staff account opens the owner tools for 4 hours (`is_manager()` is true while unlocked) or until Lock.
- Setup: make yourself owner once (`update public.profiles set role = 'owner' where email = 'you@…';`), open the staff page,
  Settings → set the owner password. Give the office email the staff role (Owner tools → Staff & roles), sign in with it on the iPad.

## Contracts (schema-13.sql)

- Every rental gets a numbered contract (SRM-2026-0001, counted again from 0001 each year) as soon as it is confirmed.
  It is "Awaiting signature" until the customer signs at hand-over, "Signed" while the car is out, "Closed" when it is back,
  "Voided" when cancelled or voided by the manager/owner (with a reason). Nothing is deleted; signed PDFs are never overwritten.
- Staff → Contracts: "Signed contracts" (search, filters, details, file name, Export list as CSV) and "Template & versions".
- The contract template can be a PDF or a **Word file (.docx)** with blanks like `{customer_name}`, `{car}`, `{plate}`, `{pickup}`.
  The app fills them at hand-over; any other blank (e.g. `{national_id}`) is typed by staff, and signing is blocked until none is empty.
  The list of blanks is under "Blanks you can use in Word" on the upload panel.
- Only the manager/owner uploads templates, voids contracts and renames closed ones. Files: private `contracts` bucket
  (`templates/`, `signed/<booking id>/`), opened with short signed links.

## Phone notifications (Web Push)

- Client: `public/sw.js` (shows notifications, opens the right screen), `src/lib/push.js`, `src/components/PushCard.jsx`
  (Notifications screen + a small card on Home). iPhone/iPad: only after "Add to Home Screen" (Apple's rule).
- Server: edge function `push` (`supabase/functions/push`, or the one-file copy `supabase/functions/push-single-file.ts`
  for the dashboard editor). Verify JWT must be OFF (the function checks sign-ins itself). Secret: `VAPID_PRIVATE_KEY`
  (kept outside the repo in `SRM cars/push-keys.json`). The public key is in `src/lib/push.js` and the function.
- `supabase/schema-7.sql`: phones table + a timer (pg_cron, every 30 min) that sends return reminders every 3 hours in the
  last week before the return; quiet 23:00–08:00 Erbil time. Staff "Send to their app now" also pushes.
