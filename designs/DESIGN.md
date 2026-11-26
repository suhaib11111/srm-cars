# SRM CARS – Design guide (read this before building any screen)

The Figma screens are the MAIN design. Match them closely.
The `claude-canvas` files are extra screens (staff, admin, filters, reminders) in the same style —
open any `.dc.html` file to read its layout, text and behaviour, then rebuild it as React components.

Figma file: https://www.figma.com/design/AH0b44E1Kq1Qu5yAohWJsJ (page "V2 – Dark onboarding")

## Brand
- Company name: **SRM CARS** (car rental). The designs say "drivo" as a placeholder: replace it with SRM CARS everywhere.
- Logo: not final yet. Leave a placeholder (the word SRM CARS) where the logo goes.

## Look
- Background: pure black `#000000`
- Accent: lime `#DDF46E` (buttons, active tabs, prices, glows)
- Text on lime: `#0B0C08`
- Cards: white at 5–7% opacity, 1px white border at 12–14%, radius 20–30px ("glass")
- Glow: soft blurred lime circles (CSS `radial-gradient` or a blurred element) behind cars and at the bottom of screens
- Font: **Urbanist** (500, 600, 700, 800). Kurdish / Arabic / Persian text: **Noto Sans Arabic**
- Buttons: pill shaped (fully rounded), 54–58px tall; main action = lime fill + dark text
- Floating glass navbar: dark, blurred, rounded 34px; the active tab grows into a lime pill with icon + label
- Icons: simple 2px stroke line icons (e.g. lucide-react)
- Phone frame: 390 × 844. Admin also has a desktop layout with a left sidebar.

## Screens

### Figma (`designs/figma/`)
1. **01 Welcome** – car on black fading into lime glow, "Rent a car in minutes.", GET STARTED pill, globe + EN language button top-right
2. **02 Login** – phone number (+964), SEND CODE, Continue with Google
3. **03 Verify code** – 6 boxes, resend timer, VERIFY & CONTINUE
4. **04 Home** – Erbil location pill, globe language button, avatar, greeting, search with lime filter button,
   "Rent for" occasions (Wedding, Self-drive, With driver, Airport, Birthday, Business, Road trip),
   brand chips, featured car cards with lime glow, floating glass navbar
5. **04b Language menu** – dropdown: English, کوردی, العربية, Türkçe, فارسی, Deutsch, Français (selected = lime + check)
6. **05 Car details** – photo with 360° drag slider, thumbnails + "+6", type tag, tabs About/Gallery/Reviews, specs, floating Book now bar
7. **06 Choose dates** – calendar range, pick-up / return time, At the office vs Deliver to me (+$10), total bar
8. **07 Upload documents** – step 2 of 3, ID and licence front/back upload boxes, privacy note
9. **08 Booking sent** – lime check, booking ticket (ID, car, dates, pick-up, pay at pick-up), View my bookings
10. **09 My bookings** – Upcoming/Active/Past, cards with Pending/Confirmed/Completed status
11. **10 Profile** – avatar, documents verified, stats, menu (documents, payment, language, notifications, help, log out)
12. **11 Booking details** – status timeline, map + directions, call / WhatsApp, cancel
13. **14 Saved cars** – 2-column grid with lime hearts

### Claude canvas (`designs/claude-canvas/`)
- `Filters.dc.html` – **budget range slider (min/max)**: only cars inside the price range show; rented cars show "Rented · back <date, time>"
- `Reminder.dc.html` – return-time countdown, Extend 1 day, notifications list
- `staff/Today.dc.html`, `staff/Handover.dc.html`, `staff/Return.dc.html` – staff app (jobs, handover checklist, return check + deposit refund)
- `Occasions.dc.html` – Special occasions section: Wedding cars (packages, decoration colour, hall), Rent with a driver (hours, driver languages), Airport transfer (to/from, flight number, passengers, bags, fixed price), Birthday surprise, Business & monthly, Road trip. Linked from the “Rent for” row on Home.
- `Extras.dc.html` – booking step: add-ons (wedding decoration, child seat, extra driver, full insurance, delivery), promo code, loyalty free day, live total
- `Extend.dc.html` – “Need it longer?”: +1/+2/+3 days, new return time and price, request sent to admin for approval
- `Rewards.dc.html` – loyalty stamps (every 5th day free), promo codes to copy, invite a friend
- `Review.dc.html` – rate the trip after return: stars, quick tags, comment; shows on Car details
- `admin-m/Promos.dc.html` – admin: approve extensions, edit add-on prices, turn promo codes and loyalty on/off, hide or reply to reviews
- `admin-m/*.dc.html` – admin on phone: Dashboard, Bookings, Calendar, Monthly sales + reminders, Customers, Cars, Staff
- `admin/*.dc.html` – admin on desktop: same pages with a sidebar

## Data
All numbers, names and prices in the designs are examples. Real data comes from Supabase (`src/lib/supabase.js`, `supabase/schema.sql`).
