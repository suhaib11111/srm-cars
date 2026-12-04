# SRM CARS

Car rental app for Erbil: customers book cars, staff hand them over and check them back in, and the owner runs everything from the admin panel.
Built with Vite + React + React Router, and Supabase for the database.

## Run it

```bash
npm install      # first time only
npm run dev      # http://localhost:5173
```

- **Without a `.env` file** the app runs in **demo mode**: fake cars and bookings kept in your browser.
  - Any email and any 6 digits sign you in as the owner, so you can try every screen.
  - To start the demo over, clear the site's data in the browser.
- **With a `.env` file** (Supabase keys, see `DEPLOY.md`) it uses the real database.
- To use your phone on the same Wi-Fi, open the **Network** address that `npm run dev` prints.

```bash
npm run build    # files for the website, in dist/
npm run preview  # check the built site locally
```

## What's where

| Folder | What |
|---|---|
| `src/screens/auth` | Welcome, Login (email code + Google), Verify, About you |
| `src/screens/customer` | Home, Search & budget filter, Car details, Special occasions |
| `src/screens/booking` | Choose dates → Extras + promo → Documents → Booking sent |
| `src/screens/account` | My bookings, Booking details, Saved, Notifications, Extend, Rewards, Review, Profile |
| `src/screens/staff` | Today's jobs, Hand over car, Car return check (staff, driver, manager, owner) |
| `src/screens/admin` | Dashboard, Bookings, Calendar, Monthly sales, Customers, Cars, Staff, Extras & promos (manager, owner) |
| `src/components` | Shared parts: Button, IconButton, Chip, GlassCard, CarCard, GlassNavbar… |
| `src/data` | `real.js` (Supabase) and `demo.js` (fake data). Both have the same functions. |
| `src/lib` | Prices (`pricing.js`), office details (`config.js`), occasions, Supabase client |
| `src/i18n` | Languages. Edit the tables in `src/i18n/table/*.tsv`, then run `python scripts/build-i18n.py` |
| `supabase/` | `setup.sql`: the whole database in one file (new project); `schema-*.sql`: the same, step by step |

## Languages

English, کوردی, العربية, Türkçe, فارسی, Deutsch and Français.
- Kurdish, Arabic and Persian switch the layout to right-to-left.
- The customer app is fully translated.
- Staff and admin screens are in English for now; strings missing from the tables fall back to English.

## Put it online

See **DEPLOY.md**: Supabase → Cloudflare Pages → your domain.
