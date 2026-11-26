# SRM CARS

Car rental app for Erbil. Vite + React + React Router.

## Run it

```bash
npm install      # first time only
npm run dev      # opens at http://localhost:5173
```

To try it on your phone, connect it to the same Wi-Fi and open the **Network** address that `npm run dev` prints.

```bash
npm run build    # makes the deploy files in dist/
npm run preview  # checks the built app locally
```

## Where things are

- `designs/` – the design guide, Figma screens and canvas screens
- `src/styles/theme.css` – colours, fonts, sizes (black `#000`, lime `#DDF46E`, ink `#0B0C08`)
- `src/components/` – shared parts: Button, IconButton, Chip, GlassCard, CarCard, GlassNavbar, BrandMark, Glow
- `src/dev/ComponentsPreview.jsx` – temporary page that shows every component (until the screens are built)
- `src/lib/supabase.js`, `supabase/schema.sql` – database, connected in a later step
