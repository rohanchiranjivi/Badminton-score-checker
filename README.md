# SmashBoard — Simple Badminton Tournament App

A clean, minimal badminton tournament management and live scoring web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **SQLite** (via Node's built-in `node:sqlite`), with live public score polling every 2 seconds.

---

## Features

1. **Public Scores Page (`/`, no login)**
   - Shows **Live**, **Upcoming**, and **Finished** matches with player names, court badges, games won, current game scores, and game-by-game scores.
   - Polls `/api/matches` every **2 seconds** so spectator screens update automatically when an umpire adds a point.

2. **Umpire Console (`/umpire`, Umpire Name + Unique Code login)**
   - Umpires log in using their **Umpire Name** and the **unique code** assigned by the Admin.
   - Displays a **Your Assigned Matches** section right at the top for the logged-in umpire.
   - Mobile-friendly scoring screen (`/umpire/[id]`) with two large `+1 Point` tap targets, games won counter, **Undo Last Point**, and **Finish match** button.
   - Implements official BWF rally-point rules (`src/lib/scoring.ts`): game to **21**, win by **2**, max cap **30** (`29–29` -> `30–29`), best of **3 games**.

3. **Admin Page (`/admin`, password login)**
   - Create tournaments.
   - Add, edit, and delete players.
   - Add, edit, and delete umpires with custom or auto-generated special login codes (`UMP-XXXX`).
   - Create matches (`Player A` vs `Player B`), assign each match to **Court 1 – Court 5** and an umpire, and edit or delete matches.

---

## Project Structure

```text
src/
  lib/
    scoring.ts             # Pure BWF scoring rules (21 pts, win by 2, max 30, best of 3, undo)
    scoring.test.ts        # Vitest unit tests
    db.ts                  # SQLite database initialization, auto-seed & queries
    auth.ts                # Signed cookie authentication for Admin & Umpire passwords
  components/
    Navbar.tsx             # Top navigation bar
    LoginCard.tsx          # Password login card
    PublicScoresClient.tsx # Live/Upcoming/Finished scoreboard (polls every 2s)
    UmpireHubClient.tsx    # Umpire match picker
    UmpireScorerClient.tsx # Mobile-first 2-button scoring screen
    AdminClient.tsx        # Tournament, player & match CRUD
  app/
    page.tsx               # Public Scores page (/)
    umpire/page.tsx        # Umpire match picker (/umpire)
    umpire/[id]/page.tsx   # Umpire scoring console (/umpire/[id])
    admin/page.tsx         # Admin page (/admin)
    api/
      auth/route.ts        # Login / logout / session check
      tournaments/route.ts # Create & fetch tournaments
      players/route.ts     # Add players
      players/[id]/route.ts# Edit & delete players
      matches/route.ts     # List & create matches
      matches/[id]/route.ts# Fetch, edit & delete match
      matches/[id]/score/route.ts # Add point, undo, finish match
```

---

## How to Run Locally

> Requires **Node.js 22.5+** (built-in `node:sqlite`). No external database server or Docker setup required.

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables** (optional — `.env` already includes local defaults):
   ```bash
   cp .env.example .env
   ```
   Authentication:
   - **Admin (`/admin`)**: Configured via `ADMIN_PASSWORD` in `.env` (default `admin 123`). Admin stays logged in independently across menu shifts.
   - **Umpire (`/umpire`)**: Umpires log in using the **Name** and **Unique Code** created by the Admin.

3. **Run tests**:
   ```bash
   npm test
   ```

4. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Visit `/admin` to create your tournament, add players, create umpires with unique login codes, and schedule matches across Courts 1–5.

5. **Production build & start**:
   ```bash
   npm run build
   npm start
   ```
