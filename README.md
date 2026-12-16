# Big Red — unofficial fan scoreboard

Pick a school (Nebraska, Iowa Western or NIACC), open a sport, see the next game and a live countdown, predict scores, and track your points.
Unofficial fan site, not affiliated with the University of Nebraska, Iowa Western Community College or North Iowa Area Community College. No official logos.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The whole website (HTML, CSS and JavaScript in one file). |
| `data.json` | All schedules, results, times, TV and records. The page loads it when opened and whenever you come back to the tab. |
| `scripts/update.mjs` | Refreshes `data.json` from the data sources. GitHub runs it every 30 minutes. |
| `scripts/seed.mjs` | Built the starting `data.json` from the Dec 14, 2026 snapshot. You won't need it again. |
| `scripts/serve.mjs` | Runs the site on your own computer for previewing. |
| `tests/update.test.mjs` | Automatic checks (scoring, bad input, failed source, rescheduled game…). |
| `.github/workflows/update.yml` | Tells GitHub to run the update every 30 minutes and publish the site. |

## Where the data comes from

| Sport | Source | How it updates |
|---|---|---|
| Football | [CollegeFootballData.com](https://collegefootballdata.com) (free API key) | Automatically |
| Men's basketball | [CollegeBasketballData.com](https://collegebasketballdata.com) (same key) | Automatically |
| Women's basketball, volleyball, baseball, softball | No free source whose terms clearly allow automated use was found | By hand (see "Editing a schedule by hand") |
| Iowa Western baseball | The school's published schedule on goreivers.com, loaded once in December 2026. We don't poll their site, because we couldn't confirm it allows that. | By hand |
| NIACC baseball | Typed in from photos of the schedule page on niacctrojans.com (December 15, 2026). Their site refuses automated visits. | By hand |

**API call budget.** The free key allows 1,000 calls a month, shared by football and basketball, and each check uses up to 3 calls per sport.

The script checks each sport:
- every 12 hours while games are coming up;
- on every run (every 30 minutes) from 30 minutes before to 4 hours after a game starts;
- only every 48 hours when no game is in the next 30 days.

A busy basketball month works out to about 500 calls in total. If you ever see "HTTP 429" (too many calls), either raise `everyHours` in `scripts/update.mjs`, or move to the $1/month tier (5,000 calls).

**Terms of use.** You must keep the API key secret (it lives only in GitHub Secrets, never in the page), not scrape their sites, and not republish their raw data as a download. Displaying schedules on a fan site is fine.

**Safety nets.** Before anything is saved, the new data is checked:
- Every game needs an opponent, a real date and a valid time.
- Scores must be whole numbers with no ties, and the score has to agree with W/L.
- The list can't suddenly shrink by half.

If a source fails, times out, returns nothing or returns bad data, that sport keeps its last good data. The page then shows a warning once the data is more than 24 hours old.

**Permanent game IDs.** Every game has an `id` like `mbb27-iowa-1` that never changes. When a game moves to a new date or time, the updater matches it to the same game in this order:
1. The source's own game number.
2. The same opponent on the nearest date.
3. The same date, for names spelled differently (for example "FDU" vs "Fairleigh Dickinson").

Your saved picks are attached to the `id`, so they survive reschedules.

---

## Setup, step by step (beginner friendly)

Do these one at a time. Nothing here costs money.

### Step 1 — Make a GitHub account
Go to <https://github.com/signup> and create a free account. Remember your username.

### Step 2 — Create an empty repository
1. Go to <https://github.com/new>.
2. Repository name: `big-red`.
3. Choose **Public**. Free GitHub Pages sites need a public repository.
4. Leave every other box unticked. Click **Create repository**.

### Step 3 — Upload the files
First, tell Git who you are. This is a one-time setup.
1. On GitHub, go to **Settings → Emails**. Tick **Keep my email addresses private** and copy the `...@users.noreply.github.com` address it shows. Using that address keeps your real email off the public repository.
2. Run these two commands, using your username and that address:
   - `git config --global user.name "YOUR-USERNAME"`
   - `git config --global user.email "THE-NOREPLY-ADDRESS"`

Then open PowerShell in this folder (`C:\Users\rcbun\GBR`) and run these one at a time. Replace `YOUR-USERNAME` with your GitHub username.

```powershell
git init -b main
```
```powershell
git add .
```
```powershell
git commit -m "First version of Big Red"
```
```powershell
git remote add origin https://github.com/YOUR-USERNAME/big-red.git
```
```powershell
git push -u origin main
```
The first push opens a browser window asking you to sign in to GitHub. That's normal.

### Step 4 — Get the free API key
1. Go to <https://collegefootballdata.com/key>.
2. Enter your email address. The key arrives by email. It is a long string of letters and numbers.
3. Don't paste the key into any file in this folder.

### Step 5 — Store the key as a GitHub Secret
1. On your repository page, click **Settings**. Then, in the left menu, click **Secrets and variables → Actions**.
2. Click **New repository secret**.
3. Name: `CFBD_API_KEY`
4. Secret: paste the key from the email.
5. Click **Add secret**.

### Step 6 — Turn on GitHub Pages
1. Go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

### Step 7 — Run it for the first time
1. Click the **Actions** tab. If GitHub asks, click the button to enable workflows.
2. Click **Update scores and publish site** on the left, then **Run workflow → Run workflow**.
3. Wait about a minute for the green check mark.
4. Click into the run to see a table saying which sports updated or failed.

### Step 8 — Open your site
Your site is at `https://YOUR-USERNAME.github.io/big-red/`. It's also shown under **Settings → Pages**.
Add it to your phone's home screen: in Safari use **Share → Add to Home Screen**. In Chrome use **⋮ → Add to Home screen**.

From now on GitHub refreshes the data every 30 minutes by itself. GitHub sometimes runs scheduled jobs a few minutes late. If a public repository goes 60 days with no activity, GitHub pauses the schedule and emails you. Click **Enable workflow** on the Actions tab to turn it back on.

---

## Editing a schedule by hand

On GitHub, open `data.json` and click the pencil icon to edit. Find the sport (`"womens"`, `"volleyball"`, `"baseball"`, `"softball"`, `"iwbaseball"` for Iowa Western, `"niaccbaseball"` for NIACC).

- **Add a result:** add a `"result"` to the game:
  `"result": { "wl": "W", "us": 81, "them": 54 }`
- **Change a time:** times are in UTC. Central Standard Time is UTC−6 until Mar 14, 2027, then Central Daylight Time (UTC−5).
  - Example: 7:00 PM CT on Jan 20 is `"2027-01-21T01:00:00.000Z"`.
  - Use `"time": null` for Time TBA.
- **Update the record:** change `"record": "10-1"`.
- **Never change a game's `"id"`**, even when the date changes. Picks are attached to it.
- **When you're done**, set that sport's `"updated"` to the current time, for example `"2027-01-21T04:00:00.000Z"`. Otherwise the page warns that the data is old.
- Click **Commit changes**. The site republishes in about a minute.

## Preview on your own computer

```powershell
node scripts/serve.mjs
```
Then open <http://localhost:8080>.

Testing helpers:
- Add `?now=2027-01-01T00:00:00Z` to the address to pretend it's a different time, for example to see picks lock.
- Add `?data=tests/fixtures/rescheduled.json` to load a test data file where one game was moved.

## Run the checks

```powershell
node --test tests/*.test.mjs
```

## Scoring

- Correct winner: **10 points**.
- Plus **10 minus the combined score error**, never below 0. The error is how far off your score for our team was, plus how far off your opponent score was.
- Example: you predict 80-70 and the final is 78-71. That's 10 + (10 − 3) = **17 points**.
- Volleyball scores are sets won (3-0, 3-1 or 3-2). Baseball and softball scores are runs.

Picks lock at game time. For a game with no time yet, they lock at the start of game day. After that you can enter the final score yourself, until the official result arrives. Multi-day series don't take predictions.
