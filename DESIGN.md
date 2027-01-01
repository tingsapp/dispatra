# Dispatra web design system

One light, quiet look for the dispatcher workspace, Shipper and Driver portals and admin. Detailed component rules live in [`src/components/ui/README.md`](src/components/ui/README.md); this page is the short version. The driver app mirrors it in [`../driver/DESIGN.md`](../driver/DESIGN.md).

## Tokens (`src/styles/theme.css`)

| Group | Tokens | Use |
| --- | --- | --- |
| Neutrals | `app-canvas` #fcfcfc, `app-surface` #fff, `app-text` #0d0d0d, `app-muted` #6b6b6b, `app-border` #e5e5e5, `app-hover`, `app-selected`; `slate-*` is remapped to the same greys | Page canvas, cards/fields/menus, text, secondary text, field borders |
| Accent | `app-accent` #4285F4, `app-accent-soft` | Links, selected tabs/nav, "in progress", info |
| Status | `app-success`, `app-warning`, `app-danger`, each with `-soft` (fill), `-line` (border) and `-dot`; `app-info` is accent text for the soft accent fill | Status chips, feedback messages, inline errors. Never raw `red-*`/`green-*`; never colour alone |
| Type | `text-xs` 12px · `text-sm` 13px (body default) · `text-base` 14px (controls) · `text-lg` 16px (section titles) · `text-xl` 18px (dialog titles) · page titles 24/28px | No arbitrary 9–11px text outside map markers |
| Radius | `--app-radius-control` 10px (fields, menu rows) · `--app-table-radius` 12px (tables, summary cards) · `--app-radius-card` / `--app-radius-dialog` 16px · pill for actions and chips | |
| Size | `--app-control-height` 40px, compact 36px, `--app-action-height` 44px | 44px touch targets on coarse pointers |
| Elevation | `shadow-sm` … `shadow-xl`, `--app-surface-shadow` | Floating surfaces only; cards and tables stay flat |

## Base components

| Need | Use |
| --- | --- |
| Action | `Button` (`default`, `outline`, `secondary`, `ghost`, `destructive`, `warning`, `link`) or `app-action` + `app-primary`/`app-secondary`/`app-danger` |
| Field | `app-input`, `app-label`, `Select`, `MultiSelect`, `SearchInput`, `PasswordInput`, date/time pickers |
| Status chip | `StatusBadge` (`neutral`, `success`, `warning`, `danger`, `info`; `dot` for live states). Order lifecycle: `OrderStatusBadge`. Monitor menus: `MonitorBadge` (same tones, compact). Freight screens: `Chip` in `src/freight/ui.tsx` maps green/amber/red/blue/grey onto these tones |
| Feedback | `FeedbackMessage` (popups/lists), `Notice` (portal forms); both use the status tokens |
| Empty / loading line | `app-empty` (menus, threads), `app-empty app-empty-lg` (page lists); `PageLoading` for startup |
| Surfaces | `app-panel`, `app-panel-plain`, `app-table` + `app-table-shell`, `ListSummary`, `Dialog` / `app-dialog-surface`, `FloatingPanel`, `DropdownMenu` |
| Confirmation | `confirmDialog`, never `window.confirm` |

## Status tones

| Tone | Means | Examples |
| --- | --- | --- |
| neutral | Waiting or closed, nothing to do | New, Assigned, Cancelled, Draft, Off duty, Inactive |
| info | Moving now | In progress, Vehicle in use, Driver on route |
| success | Done or available | Completed, Order created, On duty, Active |
| warning | Needs a look soon | Waiting for driver, Maintenance |
| danger | Failed or late | Not delivered, Could not read, Late pickup, Unread driver messages |

## Rules

- Change the shared definitions, not single pages: no per-page hex colours, shadows, focus rings or timings.
- Separate sections with spacing; borders only for fields and data-table rows.
- Sentence-case labels; status text is always visible next to any colour.
- Tables use `app-table-shell` + `app-table` (or `Table` in `src/freight/ui.tsx`); empty lists use `p-12 text-center` with an icon, a title and one line, never a bordered box.
- Load stage words and colours come from `loadStage` in `src/components/orders/OrderStatusBadge.tsx` (Not dispatched, Dispatched, On the road, Delivered); never write them per page.
- Phones (under 768px): list counts and stage tabs are one swipeable row each; list tables stack each row as a card, and cells of the freight `Table` show their column name above the value. In tables, `font-medium` marks the main text of a row (load number, carrier, broker).

## Pages, not popups (2026-12-30)

- Outside the Monitor, every modal `Dialog` (new and edit forms, details) opens as a page in the workspace content area: Back link, page title, actions in a sticky bar at the bottom. `App` provides the area through `DialogPageHost`; the Monitor provides none, so its dialogs stay popups over the map. Confirmation prompts and anchored menus stay small popups.
- Key numbers use `app-list-summary`: one flat strip with thin dividers, no boxed cards, so it matches the table under it.
- List toolbars: search, date and filter controls are the same white pill at `--app-control-height`. Field triggers (date pickers, selects) are 40px like text inputs.
- Table cells act quietly: "Assign driver" is an accent text link, paper chips use `STATUS_TONES` with a check icon, never a text ✓.

## Record pages and tables (2026-12-30, later)

- Every list row opens its record as a page: loads, invoices, carriers, trucks (`CarrierTrucks`) and brokers (`BrokersPage`). freight `Table` takes `onOpen`; clicks on links and buttons inside a row don't open it.
- A record page has a named way back above the title ("All trucks", "All brokers"; `DialogHeader backLabel`, `PageHeader back`), the status next to the title, key-number tiles, label · value rows (`Row`) and a table of the related loads.
- Key numbers are soft filled tiles (`app-list-summary`): no border, bold number, label above.
- Tables start and end flush with the page edge. Row icons are quiet grey; delete turns red only on hover. A row's small action is `.app-row-button`.
- The load page is plain sections with a thin rule above each, with no boxes and no title icons.

## Cards and spacing (2026-12-31)

- No divider lines. Detail info sits in `.app-detail-panel` cards (load-page sections get the same look): soft grey `--app-soft-surface`, 16px radius, no border, 20px padding (16px on phones). Rows inside are plain label/value lines (`Row`, no borders).
- Number tiles (`.app-list-summary`) use the same surface and radius, so tiles and cards read as one family.
- One spacing scale: 16px between cards (`gap-4` / `space-y-4`), 24px between page parts (tiles → cards → tables: `space-y-6`), 24px under the tile row.
- Tables keep only a faint row line (`--app-table-divider: #f2f2f2`) and hover tint; long text wraps in two lines (`line-clamp-2 whitespace-normal`) instead of scrolling the table sideways.
- Status chips in every table use `StatusBadge` (no bordered badges).
- Record pages (`Dialog` pages) start at the same height as list pages: header top padding 16px.
- Load chat: one white card at reading width (44rem); the input is a rounded pill inside it with a blue send button.

## Monitor and other accounts (2026-12-31)

- Monitor popups use the same pieces as pages: soft cards for load details (`Card` in `LoadDetails.tsx` is `.app-detail-panel` everywhere), shared `.app-tab` with `.app-tab-count` (selected = soft blue pill), no divider lines, notes under the list rather than above the title.
- Compact tabs in floating panels: `.app-tab.app-tab-compact`; a row that overflows fades at its right edge and hides its scrollbar.
- Send buttons stay black like every primary button; only "my" chat bubbles are blue.
- Settings, Profile and carrier Settings forms sit in `.app-settings-cards` (48rem column of soft cards). Integration and Help use `.app-detail-panel` cards too; neutral badges turn white inside soft cards.

## Freight-only screens (2026-12-31)

- The dispatcher workspace is freight only. Loads are added and edited only with the rate-con form (`FreightLoadDialog`); there is no local-delivery order form, quote, rebook, accessorial, email draft or spreadsheet import.
- Settings tabs: see "Invoices and ELD". No rate cards, zones, service levels or fuel surcharge.
- Forms are soft `.app-detail-panel` sections with an h2 title each, inside a `max-w-3xl` page (`PAGE_SIZE.form`); the Back link names the list ("All loads", "All carriers", "Settings").
- Integration cards: real provider logos on a white tile with no border; a provider that is not live says "Connecting soon" in the footer instead of a status chip.
- Removed and not to be brought back without a new decision: the /freight sample previews, the external-TMS workspace plan, the admin TMS providers page and the public /docs/integrations guide.

## Invoices and ELD (2026-12-31)

- Two invoices, never mixed. **Fee invoice:** the dispatcher bills each carrier weekly for its fee. **Carrier invoice:** one per delivered load, in the carrier's name, for the agreed rate, because the broker owes the carrier, not Dispatra.
- A carrier invoice goes to the broker, or to the carrier's factoring company when the carrier profile names one (the factor bills the broker under its Notice of Assignment). It is sent from the dispatcher's own mailbox, copying the carrier, with the rate con, BOL and POD attached, as soon as the POD arrives. "Email invoice" stays disabled until the POD is marked received and the recipient has an email.
- The load's Papers card holds each paper's file (Upload / Replace, the file name opens it; "Received" still marks a paper without a file) and the carrier invoice: one status line, "View invoice" (the API's PDF) and "Send invoice". It is ready once the signed POD file is uploaded, and goes out from the company mailbox (Settings → Mailbox), never the platform address.
- Settings → Fee and invoices has two switches, both off by default: "Send fee invoices automatically" (`fee_invoice_auto_send`: each finished week goes out the day after it ends) and "Send carrier invoices automatically" (`carrier_invoice_auto_send`: the invoice goes out as soon as the POD file is uploaded). Off, the dispatcher reviews and sends.
- Settings has five tabs: Fee and invoices, Equipment, Taxes, Mailbox, Preferences. Mailbox only sends; incoming mail is not read.
- ELD: the company connects its ELD under Integrations (Samsara first). Driver matching then shows "ELD: 6 h 40 min driving left", ranks drivers who would need a rest break before delivery lower, and excludes a driver who cannot reach the pickup. Drivers are matched to ELD drivers by name.

## Dispatcher portal cleanup (2026-12-31, late)

- **Equipment types are one platform list.** The platform owner manages them in the admin console (Equipment: add, edit, retire). Settings has no Equipment tab; dispatchers and carriers only pick from the list. The API copies each platform type into the company's `catalog_entries` by code when the list is read (trucks keep referencing company rows). Company types made before this stay readable for the trucks that have them but are not offered again (`CatalogView.platform`, carrier `offered`).
- **The dispatch fee lives only on the carrier**, and is required on the carrier form. Carriers saved without one keep charging the company's former standard fee (`dispatch_fee_percent`, still readable), which prefills the form until the carrier is edited. Settings opens on **Invoices**: week end, due days and both auto-send switches.
- **Fee invoices are really emailed.** Send emails the carrier a PDF of the invoice from the company mailbox (no mailbox or no carrier email: it is refused, and automatic sending leaves the week as a draft). Statuses add "Sending…" and "Email failed" with Send again; a stored invoice opens its PDF. The carrier file's Invoices tab has the same Send / Send again / Mark paid action.
- **Edit only inside details, everywhere.** A list row opens the record's details on click, and its last column is a chevron details button (`components/ui/DetailsButton.tsx`), never a pencil or ellipsis. Edit sits in the details header. Applied to carriers, trucks, drivers (new details dialog), loads, brokers and admin companies. Admin equipment opens straight into its form, since the form is all there is to see.
- **Load lists look alike.** The carrier file's Loads tab uses the broker details' columns: Load (with the broker's load number), Lane (cities), Broker, Pickup, Rate, Status; a row opens the load.
- **Brokers** keep search and sort by most loads or last load; the status filter and PODs-missing card are gone (the Papers column still shows missing PODs).
- **Carrier documents**: "Request from carrier" asks for the required papers that are missing, expired or undated, as a portal notification (emailed when the carrier keeps email updates on); its link opens the carrier's Documents tab. Limited power of attorney is an optional kind, needed when the dispatcher signs rate cons for the carrier.

## Public website for freight (2027-01-02)

- Audience: the home page speaks to carriers (owner-operators and small fleets) that Dispatra dispatches; `/plans` is "Dispatra for dispatchers", one Dispatch workspace plan with the per-vehicle price and trial. Header: "For dispatchers" (hidden under 480px) and "Let’s talk".
- No fees, percentages or carrier pricing anywhere on the public site, in its meta, share image or the website chat. Carriers are sent to "Talk to a dispatcher" (/contact).
- Hero (`components/home/HeroDispatch.tsx`, `heroDispatch.css`): starts behind the header (negative top margin) so header and hero are one surface. Copy left; console right with a BC–Alberta map: static base layer (sea, lakes, rivers, SVG-filter relief, parks, highways, border, towns from real lon/lat) and a separate live layer. One requestAnimationFrame clock (18.4 s loop) drives the truck along Hwy 1/5 Calgary → Vancouver with eased motion, a riding "Truck 12" tag, the trail, and the stage; notes are stacked and crossfade (never remounted); the rail fills between dots; the run fades out and in at the loop reset. Pauses off-screen and in hidden tabs; reduced motion shows a still frame. Only opacity/transform animate (60 fps measured).
- Below: How it works (4 steps), carrier portal sample, the dispatcher band, carrier FAQs, closing. Sample data only; never screenshots of real workspaces.
- Share image: `public/og-image-20270101.jpg` (new name so caches refresh). JSON-LD: Organization, WebSite, Service (truck dispatch), SoftwareApplication (dispatch workspace); logo is apple-touch-icon-v3.png in git now.
- Terms and Privacy still describe the delivery software; they need a legal review, not edited here.
