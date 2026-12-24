# Food for No Thought

A home-screen web app for keeping track of places to eat: ones to try, ones we've been to, and help picking when nobody can decide.

- **Add** a place by typing its name. Apple Maps fills in the full name, address, phone and website.
- **Review** it afterwards. Each person rates separately, and Been is ranked by the average.
- **Decide** with filters for meal, cuisine, type, price, rating, attire, eating there or taking it home, and travel time (minimum, maximum or both) from here, home or any address. "Pick for us" chooses from what's left.
- Works offline. Syncs between two phones once Firebase is set up.

Add `?demo` to the address to try it with made-up places.

## Setup

Everything here is free. Steps 2 and 3 are independent, and the app runs without either.

### 1. Publish it

GitHub's free plan only publishes sites from **public** repositories. The code is public, but your places never go in it.

1. In the repository: **Settings > Pages > Source: GitHub Actions**.
2. Push to `main`, or run **Actions > Test and publish > Run workflow**.
3. The site appears at `https://<your-username>.github.io/<repo-name>/`.

### 2. Apple Maps (search and travel times)

Needs your Apple Developer account. The free allowance is 25,000 lookups a day.

1. Sign in at <https://developer.apple.com/account>. Under **Certificates, Identifiers & Profiles > Services**, find **Maps** and open its tokens.
2. Create a token: type **MapKit JS**, restriction **Domain**, website `<your-username>.github.io` (or your custom domain, if GitHub Pages redirects to one), validity **No Expiration**.
3. Paste it into `MAPKIT_TOKEN` in `src/config.ts` and push.

The token is visible to anyone who looks at the site. That's expected, and the domain restriction is what stops it being used elsewhere.

### 3. Firebase (sync between two phones)

Use the **Spark** plan, which has no card on file and so can't bill you.

1. Create a project at <https://console.firebase.google.com>. Analytics isn't needed.
2. **Authentication > Sign-in method**: turn on **Anonymous**.
3. **Firestore Database**: create one in production mode. In its **Rules** tab, paste in `firestore.rules` and publish.
4. **Project settings > Your apps**: add a web app and copy its config values into `FIREBASE` in `src/config.ts`. Push.
5. In the app: **Settings > Start a shared list**, then enter the code on the other phone.

The 24-character code is the key to the list. Anyone who has it can read and change the list, and it can't be looked up, so keep a copy somewhere safe.

### 4. Install on iPhone

Open the site in Safari, then **Share > Add to Home Screen**. Do this before adding places: the installed app and the Safari tab have separate storage.

## Development

```
npm install
npm run dev      # http://localhost:5173/?demo
npm test
npm run build
```

`src/decide.ts` has the filtering and picking, `src/records.ts` the data rules, `src/maps.ts` Apple Maps, `src/sync.ts` Firebase.
