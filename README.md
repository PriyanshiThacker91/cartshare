# CartShare

A collaborative shopping cart web app built for shared living and group orders. Multiple people can join the same room using a code, add items to a shared cart, see updates across browser tabs, track activity, and print a group receipt.

Built as a frontend-only project using **HTML5**, **CSS3**, **Bootstrap 5**, and **Vanilla JavaScript** with **LocalStorage** for persistence.

---

## Features

### Core
- **Create or join a room** with a unique room code and your display name
- **Shared cart** — add, edit, delete items and update quantities
- **Room isolation** — each room code has its own cart and activity log
- **LocalStorage persistence** — data survives page refreshes
- **Cross-tab sync** — changes in one tab appear instantly in other tabs (same room) via the `storage` event
- **Activity log** — tracks joins, additions, edits, deletions, and quantity changes with timestamps
- **Free delivery threshold** — configurable minimum with progress bar and remaining amount
- **Printable receipt** — professional layout with room code, participants, items, and totals

### Extras
- Dark mode toggle
- Search items in the cart
- Sort by name or price
- Active member counter (heartbeat-based)
- Copy room code button
- Empty cart and activity states
- Toast notifications
- Loading states on login

---

## Project Structure

```
CartShare/
├── index.html          # Login page + dashboard UI
├── css/
│   └── style.css       # Custom styles, dark mode, print layout
├── js/
│   ├── auth.js         # Login, session, dark mode, app bootstrap
│   ├── room.js         # Room CRUD, LocalStorage, cross-tab sync
│   ├── cart.js         # Cart operations, activity log, delivery bar
│   └── receipt.js      # Receipt generation and printing
├── assets/             # Images and static assets (optional)
└── README.md
```

---

## Setup (Local)

No build step or dependencies to install. Just open the app in a browser.

1. **Clone or download** this repository:
   ```bash
   git clone https://github.com/your-username/cartshare.git
   cd cartshare
   ```

2. **Run a local server** (recommended — some browsers restrict LocalStorage on `file://`):
   ```bash
   # Option A: Python
   python -m http.server 5500

   # Option B: Node (npx)
   npx serve .

   # Option C: VS Code Live Server extension
   # Right-click index.html → "Open with Live Server"
   ```

3. Open `http://localhost:5500` (or the port your server uses).

4. Enter your name, create a room or join with a code, then open the same room code in another tab to test sync.

---

## How to Use

1. **Create a room** — enter your name, leave the room code blank, click *Create Room*. Share the generated code with your group.
2. **Join a room** — enter your name and the room code, click *Join Room*.
3. **Add items** — fill in name, quantity, and price, then click *Add*.
4. **Collaborate** — open the app in multiple tabs with the same room code; edits sync automatically.
5. **Free delivery** — adjust the threshold in the sidebar and watch the progress bar.
6. **Print receipt** — click *Generate Receipt* when the order is ready.

---

## Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Page structure and forms |
| CSS3 (Flexbox + Grid) | Layout and responsive design |
| Bootstrap 5 | UI components, grid, modals, toasts |
| Vanilla JavaScript | App logic, no frameworks |
| LocalStorage | Data persistence |
| `storage` event | Cross-tab collaboration simulation |
| `@media print` | Clean printable receipt |

---

## Deployment

Deploy as a static site — no backend required.

### GitHub Pages
1. Push the repo to GitHub.
2. Go to **Settings → Pages**.
3. Set source to `main` branch, folder `/ (root)`.
4. Your site will be at `https://your-username.github.io/cartshare/`.

### Netlify
1. Sign in at [netlify.com](https://netlify.com).
2. Drag and drop the project folder, or connect your GitHub repo.
3. Build command: *(leave empty)* | Publish directory: `/`

### Vercel
1. Sign in at [vercel.com](https://vercel.com).
2. Import the GitHub repository.
3. Framework preset: **Other** — no build command needed.

---

## Testing Cross-Tab Sync

1. Tab A: Create a room and note the code.
2. Tab B: Join with the same code (can use a different name).
3. Add an item in Tab A — it should appear in Tab B within a second.
4. Change quantity or delete in Tab B — Tab A updates the same way.

> Sync works via `window.addEventListener('storage', ...)` which fires when LocalStorage changes in another tab on the same origin.

---

## Submission Format

When submitting via your course portal, use:

```
BatchID_FullName_CartShare
```

Include both the **GitHub repository link** and the **live deployment URL**.

---

## Author

Internship Studio — CartShare Project  
Frontend-only collaborative shopping cart challenge.
