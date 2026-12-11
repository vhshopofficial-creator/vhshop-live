# VH SHOP live set — v1.3.3

v1.3.3 (11 Dec 2026) — bug fixes only (details: CHANGELOG.md in the handoff zip):
- **Extension:** after "Firebase busy" (HTTP 429) it really waits 2 minutes · Ctrl+Enter right after changing the search no longer sends the old card ("Not sent: the search changed" → press again) · a new tab with a part search (4D37) no longer cuts the other sizes from the stream · Send writes the picture and text lists together (never in both) · a busy moment with other PCs never overwrites their cards · colour lists aren't saved twice on reload and don't retry non-stop on errors · Refresh stock writes only what changed · stock updates aren't held back by a busy page · runs only on the Vrich Sale page (`vhshop.vrich619.com/sale`).
- **Host:** a price or label that failed to save goes back to the saved value (no false "price → …$") · Send changes both lists in one step.
- **Overlay + host:** if every photo of a code is a sold-out colour, the card shows as a text card instead of the sold-out photo.
- **Prep:** two admins saving at the same time both stay in the list · the List reads each thumbnail once.

v1.3.2 (11 Dec 2026):
- **Firebase HTTP 429 fixed:** the extension saved the colour list (`vhshop_vc:{CODE}`) of **every code shown on the Vrich page**, from every PC; v1.3 also reset its memory, so every PC re-saved everything. That used up the 20K free writes/day on vhm-catalog (VHM shares it). Now it saves the colour list **only for the code whose card is open**. Prep shows Vrich colours for a code once it has been searched in Vrich at least once.
- On HTTP 429 (Firebase "too many requests") background saves pause 2 minutes instead of retrying non-stop.
- Only the extension changed. The web pages are the same as v1.3.1.

v1.3.1 (11 Dec 2026):
- **Card didn't pop up for big stock (U949):** Vrich writes QTY as `1,554`; the comma made the extension skip the row. Fixed.
- **⚖ Weight:** the pop-up card has a weight box for each size in stock (2XL `60-70kg`, 3XL `70-80kg`), or one box for items without sizes (`500g`). Type it, then Send. It is remembered per code (kv `vhshop_w:{CODE}`) and filled in next time. On stream: text cards get a ⚖ line per size, picture cards a small ⚖ tag on the photo. A size that sells out drops its weight from the stream. Leave the boxes empty for no weight.

v1.3 (10 Dec 2026):
- **Shoes / any code whose search also shows other codes:** typing `4D` in Vrich shows 4D and 14D. The card now opens for the code typed exactly (4D), with an **Also on this page** button for the others. `4D37` opens 4D. If nothing matches exactly (e.g. `D3`), a pick list shows the codes.
- **Stock on stream updates by itself:** when the Vrich page's numbers change (a sale), every card on stream for that code updates within ~2 s: sold-out colours/sizes leave the card, picture cards stop showing their photos. Every colour sold → the card shows **អស់ស្តុក** (overlay + host). Switch: VH SHOP button → "Update stock on stream by itself". Only codes shown on that Vrich page update — keep one Vrich tab with an empty search to follow everything. A search that shows part of a code (4D37) never drops the other sizes.
- **Colour names:** product words in English are dropped (`X847 POWER BANK សរ` → `សរ`, was `BANK សរ`).
- Writes check that nobody (host, another tab/PC) wrote in between, so a card just sent is never lost.
- **Banners:** Host → Look → **Banner size (top)** now goes down to 50%; new **Banner size (bottom)** 100% / 75% / 50% / **Off**. With the bottom one smaller or off, the picture cards move down to use the space.

v1.2: the extension saves every code's colour list from Vrich (`vhshop_vc:{CODE}`) whenever the code shows on the Sale/Monitor page. Prep shows those colours to pick from, marks each photo ✓ connected / ⚠ not a Vrich colour, and warns before saving if a photo won't connect to stock.

v1.1: extension works on the Vrich **Sale** page as well as Monitor · shoe sizes written in the code (14D36 …) are read as one code (14D) with sizes · picture cards slide only through colours still in stock (photo names must match Vrich colour names, e.g. ខ្មៅ) · new **Banner size** option on the host screen.

| File | Who | When | Job |
|---|---|---|---|
| `prep.html` | Admin | Before the live | Save photos, price, label and photo names per code |
| `host.html` | Host / admin | During the live | Send codes, position/label, price edits, banner Promo/Normal, overlay design and look, small live preview |
| `overlay.html` | OBS | During the live | The stream overlay (1080 × 1920, transparent) |
| `txt.json` | — | — | 5,834 codes from txt_live (price, label, colour rows) |
| `extension/` | Admin on Vrich | During the live | Chrome extension: search a code in Vrich → card pops up → Ctrl+Enter sends it |

Everything is separate from VHM: only `vhshop_` keys in Firebase vhm-catalog / kv. VHM's `live_*` keys are never read or written.

Practice mode on every page: add `?demo=1` to the link. Nothing is sent to Firebase or OBS.

---

## 1. Put the pages online (once)
1. GitHub → **New repository** → name `vhshop-live` → Public → Create.
2. **uploading an existing file** → drag `prep.html`, `host.html`, `overlay.html`, `txt.json`, `README.md` (the `extension` folder does not need to go online) → **Commit changes**.
3. **Settings → Pages** → Source: Deploy from a branch → `main` / `(root)` → Save. Wait ~1 minute.
4. Links (replace YOUR-NAME with the name in your VHM page links):
   - `https://YOUR-NAME.github.io/vhshop-live/prep.html`
   - `https://YOUR-NAME.github.io/vhshop-live/host.html`
   - `https://YOUR-NAME.github.io/vhshop-live/overlay.html`

Updating later: **Add file → Upload files** with the new files (same names). Links stay the same.

## 2. OBS (once)
Sources → **+** → **Browser** → name "VH SHOP overlay":
- URL: the `overlay.html` link
- Width **1080**, Height **1920**
- Tick **Refresh browser when scene becomes active**
- Custom CSS: leave the default (keeps the background transparent)

Check it in Chrome first: `overlay.html?bg=dark&fit=1&guides=1` shows it on a dark background with the 2/6 and 3/6 lines.

## 3. Chrome extension (once per laptop that runs the live)
1. Copy the `extension` folder somewhere it will stay (e.g. Documents/vhshop-extension).
2. Chrome → `chrome://extensions` → turn on **Developer mode** (top right).
3. **Load unpacked** → choose the `extension` folder.
4. Open the VH SHOP Vrich **Sale** or **Monitor** page. A **VH SHOP** button appears bottom-right.

It only wakes up on the Vrich Sale page (`https://vhshop.vrich619.com/sale`) when it shows the stock list; on other websites and other Vrich pages it does nothing.
Updating later: replace the folder's files, then press ↻ on the extension in `chrome://extensions`.

## Daily use
**Before the live — Prep (admin):** first search the code once on the Vrich Sale page (extension on) so Prep gets its colours → type code → **ប្រើ · Use** → add photos (drag from Telegram Desktop / Ctrl+V) → tap the colour chips → **Save & next code**. Before the live open **List** and fix anything yellow.

**During the live:**
- **Vrich + extension (admin):** type a code in the Vrich search → the card pops up → choose position (Alt+1 Auto · Alt+2 លើខ្លួន · Alt+3 លើដៃ · Alt+4 ខាងក្រោយ · Alt+5 ADMIN) or pick a label → **Ctrl+Enter**. Colours come from Vrich stock (sold-out colours left off). Picture cards hide the photos of sold-out colours; after sales press **Refresh stock** to update. The VH SHOP button bottom-right: what's on stream, ✕ to remove, **Refresh stock**.
- **Host screen:** see every card, change price or label/position, 📌 notes (host only), remove cards, Promo/Normal banner, design, tint, card size, slide motion, seconds per colour. Codes can also be sent from here (colours then come from the txt data).

Rules: code with photos (saved on Prep) → picture card (max 3, newest on top, oldest drops off). No photos → text card. If text cards reach the picture cards, the oldest text card hides. Codes with more than 6 colour rows show them in 2 columns.

## Data (Firebase vhm-catalog, collection kv)
- `vhshop_code:{CODE}` `{code, price, desc, prefix, rows, photos:[{id,v}], status, updatedAt}` — Prep
- `vhshop_img:{CODE}:{id}` `{img}` — one photo (~40 KB) — Prep
- `vhshop_index` `{codes:{CODE:{price,desc,n,status,thumb,updatedAt}}}` — Prep
- `vhshop_overlay_pics` `{items:[{code,label,price,rows,at}]}` — host + extension
- `vhshop_overlay_text` `{items:[{code,label,price,rows,at}]}` — host + extension
- `vhshop_settings` `{theme,tint,size,bnSize,ftSize,motion,sec,banner,titles,badge}` — host
- `vhshop_w:{CODE}` `{code, w:{SIZE:text}, at}` — ⚖ weights typed on the extension card ('' = whole item) — extension
- `vhshop_vc:{CODE}` `{code, colors:[...], at}` — colours seen on Vrich — extension (read by Prep)
- `vhshop_host_notes` `{notes:{CODE:text}}` — host

Same document shape as VHM (`fields.data` = JSON string + `fields.updatedAt`).
