# Customization

Everything a person can shape about the app is one validated object, the preferences. This page says where it lives, how it reaches the screen, and how to add to it.

## The pieces

| What | Where |
|---|---|
| Fields, defaults and limits | `src/lib/preferences/schema.ts` |
| Names of the choices, accents and the five looks | `src/lib/preferences/options.ts` |
| Preferences to attributes and variables on `<html>` | `src/lib/preferences/look.ts` |
| Start-up scripts, run before the first paint | `src/lib/preferences/boot.ts` |
| Live store: this browser, other tabs, the account | `src/lib/preferences/store.ts` |
| React hooks (`usePreferences`, `useTheme`) | `src/lib/preferences/react.tsx` |
| Export and import | `src/lib/preferences/file.ts` |
| Which tab is open, for its colour | `src/components/shell/tab-colour.tsx` |
| What each attribute and variable does | `src/app/preferences.css`, `tailwind.config.ts` |
| Settings, its search and its deep links | `src/components/settings/catalog.ts` |
| Menus after hiding and reordering | `src/components/shell/menu.ts` |
| What is on Home, and its shortcuts | `src/lib/preferences/home.ts`, `src/components/shell/home-shortcuts.ts` |
| Settings in the search window | `src/components/shell/setting-commands.ts` |
| Keyboard shortcuts | `src/lib/shortcuts/registry.ts` |

## Storage

- **In the browser:** `localStorage`, under `app.preferences.v1.u_<hash>`, one record for each account. The hash is of the user's id, so accounts sharing a browser stay apart.
- **In the account:** `user_settings.settings.preferences`, saved a moment after a change through `PUT /api/preferences`. No table of its own.
- **When they differ:** each save says what it started from, and only what changed since is put on top of what the account has by then. So two devices can change different things at the same moment. Where both changed the same one, the later change counts.
- **When a value is wrong or missing:** that field alone goes back to its default. Older and newer records both load.

A model choice, study settings and the reminder are not preferences: the server uses them, so they stay in their own columns.

## No flash

The record also holds its look ready-made: the attributes and variables for `<html>`. A small script at the top of `<body>` copies them on before anything is painted, and a second one, in the signed-in layout, does the same with the account's record if that is newer and everything here was saved. `look.test.ts` checks that the script and `applyLook` give the same result.

The server knows the account's preferences, so menus and Home are drawn in the right order from the start. It can't know light or dark when that follows the device, so anything drawn from `resolvedTheme` must cope with `undefined`.

In development, React reports a differing `data-theme` on Astryx's wrapper. It also reports differing generated ids on some loads. Neither appears in a production build.

## Tokens

Use these, never a fixed value.

| For | Use |
|---|---|
| Colour | `bg-background`, `bg-card`, `text-muted-foreground`, `bg-brand` with `text-brand-foreground`, `text-success`, `text-warning`… |
| The open tab's colour | The same `brand` tokens. Nothing else to do on a tab's own screens. |
| Another tab's colour, as on Home | `data-tab="money"` on the element, then `brand` inside it |
| A card in a pale shade of it | `tinted`, or `tinted-large` for one with a lot to read |
| Strength, Stamina, Knowledge | `var(--color-stat-strength)`, `-stamina`, `-knowledge` |
| A part of the body | `BodyFigure` and `PartDot` in `src/modules/body/components/body-figure.tsx` |
| Space | Tailwind's padding, margin and gap steps. They follow `--density`. |
| Buttons and fields | `h-control-xs` to `h-control-xl` |
| Room beside an icon in a field | `pl-icon-sm`, `pl-icon`, `pl-icon-lg`. Icons don't move with density, so this doesn't either. |
| Corners | `rounded-sm` to `rounded-xl`. They follow `--radius`. |
| Card shadow | `var(--elevation-card)` |
| Type | `--app-font-ui`, `--app-font-display` (`editorial-display`), `--app-font-body` (`prose-*`) |
| Text size | `rem`, or `text-2xs`, `text-note` and `text-body`. They follow `--app-font-scale`. |

`contrast.test.ts` reads the palettes from the CSS and fails if any text falls under 4.5:1, for every palette, light and dark, every card style and higher contrast. An accent of someone's own is made lighter or darker until it passes.

The four tab colours, Stamina's and the body's blues are in `globals.css`, one set for light and one for dark, shared by every palette. **Tab colours** in Settings turns the first five back into the accent. Home and Settings always use the palette's own accent.

The logo and the app icon mix the same four colours, a little brighter (`--logo-*` in `globals.css`), in every palette. After changing them or the shapes in `brand-shape.ts`, run `node scripts/make-icons.mjs`.

**Symbol art** (`src/components/symbols/`) is the one place that draws. `<SymbolArt art={…} className="h-44">` plays a picture, and its children stand there instead when the setting is off. Each picture is a function in `pictures.ts` with the second it comes to rest. It takes its colours from the tokens above, stops when it has settled or is off screen, and is still when motion is reduced. Never put it behind text, and always say in words what it shows. A new empty screen gets its tab's picture from `Blank`. For anything that keeps someone waiting use `Spinner` (`src/components/ui/spinner.tsx`), and for a service being connected `Connecting`; both know the setting.

Where someone reads a value off it, the shape itself stays solid and exact: bars (`Meter`), charts and Home's triangle keep their edges and lines, and symbols only fill them or pass through. CSS that draws symbols looks at `html:not([data-symbols="off"])`.

The parts of the body are never a tab's colour, and they were picked by measuring how far apart they look, for people who are colour-blind too. Always write the part's name or number of sets beside its colour.

## Adding things

**A setting**
1. Add the field, its default and its check to `SCHEMA` in `schema.ts`.
2. If it changes the look, set an attribute or variable in `look.ts` and use it in `preferences.css`.
3. Add it to `SETTINGS` in `catalog.ts`. Search, deep links and the search window then find it.
4. Draw its control in the matching file in `src/components/settings/`.
5. If it's worth changing without opening Settings, add it to `setting-commands.ts`.

Raise `PREFERENCES_VERSION` only when an existing field changes its meaning.

**A look:** add it to `LOOKS` in `options.ts`. It lists only appearance fields, and leaves light or dark alone.

**A palette:** add its light and dark blocks to `globals.css`, its id to `PALETTES` and its name to `PALETTE_CHOICES`. The contrast test picks it up.

**A keyboard shortcut:** add it to `SHORTCUTS` in `registry.ts`, then handle it with `useShortcuts` where it works. The dispatcher, the reference window and Settings all read that list.

**A card on Home**
1. Add its id to `HOME_SECTIONS`, in its usual place. For people with an order of their own it goes behind the card before it. Add it to `HOME_EXTRAS` too, unless everyone should see it from the start.
2. Add its name and a few words about it to `HOME_CHOICES`.
3. If it needs data of its own, read that in `loadExtras` (`src/modules/home/queries.ts`), which reads only for cards that are on Home. Read what is stored; never call an AI from here.
4. Draw it in `extras.tsx` and pass it in `home-screen.tsx`: `undefined` while its data wasn't asked for, so Home keeps its place and asks again, or `null` for nothing to show.

**A shortcut on Home:** add it to `HOME_SHORTCUTS` in `home-shortcuts.ts`. Screens in the menus are there already. The id is stored, so don't change it later.
