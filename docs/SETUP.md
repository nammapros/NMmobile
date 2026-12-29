# Set up your computer

[Back to the handbook](README.md)

## What to install

| Tool | Version | Needed for |
|---|---|---|
| Git | Any recent | Everything |
| Node.js | 22 (CI for the apps uses 20) | Apps, website, admin |
| Python | 3.12 | Backend |
| Docker | Optional | Local PostgreSQL and Redis |
| A physical Android phone | Android 9 or later recommended | Testing sign-in and push |

You also need access to the accounts in [HANDOVER.md](HANDOVER.md#accounts-and-access) that match your work.

```bash
git clone https://github.com/nammapros/NMmobile.git
git clone https://github.com/dineshjadeja08/nmpro.git
git clone https://github.com/nammapros/nmfrontend.git
git clone https://github.com/nammapros/nm-admin.git
```

## Warning: the default API is the live one

Both apps point at the **production** API unless you override it. To use your own backend, create `.env.local` in
`customer/` or `partner/` (it is ignored by Git):

```text
EXPO_PUBLIC_API_BASE_URL=http://<your-computer-ip>:8000
```

A phone cannot reach `localhost` on your computer, so use the computer's network IP address. Add that IP to
`DJANGO_ALLOWED_HOSTS` on your local backend. Restart Expo after changing the file. `customer/.env` is committed and
holds only the public production address; don't put anything private in it.

## Backend

```bash
cd nmpro/services/api
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"     # Mac or Linux: .venv/bin/python
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py runserver 0.0.0.0:8000
```

- With no `DATABASE_URL`, development uses a local SQLite file. With no `REDIS_URL`, it uses memory.
- For PostgreSQL and Redis: `docker compose -f infrastructure/docker/compose.yml up -d` from the `nmpro` folder, then copy
  `services/api/.env.example` to `services/api/.env`.
- `.env` and `.env.local` are read automatically in development only.
- Seed commands (`seed_demo_catalog`, `seed_full_catalogue`, `seed_test_data`) are for local use. **Never run them against production.**
- Create a local admin user: `python manage.py create_admin +91XXXXXXXXXX --name "Your name"`.
- API reference while running: <http://localhost:8000/api/docs/>.

Checks:

```bash
.venv/Scripts/python -m pytest
.venv/Scripts/ruff check .
.venv/Scripts/python manage.py makemigrations --check --dry-run
```

## Customer app

```bash
cd NMmobile/customer
npm ci
npx expo start --dev-client
```

Phone sign-in uses a native Firebase module, so **Expo Go is not enough**. Install a development build once:
`npx eas-cli build -p android --profile development`.

For a quick look in a browser, run `npm run web:preview`. It also uses the production API.

Checks (the same ones CI runs):

```bash
npm run typecheck
npm run lint        # warnings are allowed, errors are not
npm test
```

## Partner app

```bash
cd NMmobile/partner
npm ci
npx expo start            # or: npx expo start --web
npx tsc --noEmit          # type check
```

It opens in Expo Go, but real SMS sign-in, push alerts, the custom ringtone and restore sign-in need an EAS build.
There are no automated tests or CI for this app yet, so test changes by hand.

If the type check reports a missing module such as `@react-native-community/netinfo`, your `node_modules` is out of
date. Run `npm ci`.

## Website

```bash
cd nmfrontend
npm install
cp .env.example .env.local
npm run dev               # http://localhost:3000
```

Checks: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## Admin panel

```bash
cd nm-admin
npm install
cp .env.example .env.local
npm run dev               # http://localhost:3002
```

Checks: `npm run typecheck`, `npm run build`. There are no automated tests.

The website and admin panel use Next.js 16. Read each repository's `AGENTS.md` first: some Next.js conventions differ
from older versions.

## Test sign-in without real SMS

In Firebase Console, project `nammapro-api`: **Authentication → Sign-in method → Phone → Phone numbers for testing**.
Add a fictional number with a fixed code. Don't write the number and code in this repository.
