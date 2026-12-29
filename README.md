# Blocktime

A pilot logbook for single-pilot aeroplane flying under EASA or FAA rules,
with current METARs and TAFs from aviationweather.gov. It is a React web app
and an API on Bun, and it stores data in Postgres or, on one machine, in
PGlite files.

## What it does

- Logs flights by block time, off-block to on-block, with the pilot function
  (PIC, co-pilot or SIC, dual received, instructor), night, IFR or
  instrument time, cross-country time, day and night landings, and
  instrument approaches and holds.
- Lists the logbook with sums under the columns, filtered by dates, aircraft
  or text found in the airports, aircraft, PIC name and remarks, and prints
  it on landscape pages.
- Works out night time for a flight from the sun along the route, on
  request in the flight form, and whether the landing was a night landing.
- Adds up time, landings, approaches and holds for all time and for the last
  90 days and 12 months, and time per aircraft type with PIC time and the
  date the type was last flown.
- Shows recent experience for carrying passengers: EASA FCL.060(b) per class
  rating, or FAA 14 CFR 61.57(a) and (b) per category and class. Under FAA
  rules it also shows instrument currency, 61.57(c), from the approaches and
  holds logged in aeroplanes.
- Shows the latest METAR and TAF for an airport, decoded, with the flight
  category. The flight form shows them for the departure and arrival. The
  weather page also gives sunrise, sunset and civil twilight at the airport.
- Exports the logbook as a CSV file and imports such a file again, from the
  same or another installation. Flights already logged are skipped.
- Deletes an account with all its data, from the account page.

The EASA/FAA switch in the header changes how times are written (`1:30` or
`1.5`), the column names, and the units in weather reports (hPa or inHg,
metres or statute miles). The data is the same under both. The pages follow
the light or dark setting of the device. On a phone the site can be added to
the home screen, where it opens without the browser bars.

## What it does not do

It has not been reviewed by EASA, the FAA or any national authority, so keep
whatever record your licence requires. There are no signatures or
endorsements. Flight reviews, rating revalidation and medicals are not
tracked. Instrument currency is shown only under FAA rules. It counts
approaches and holds and takes course tracking to come with them. It does
not know about instrument proficiency checks, so after a check with fewer
than six approaches it shows the pilot as not current. Helicopters, seaplanes
and tailwheel full-stop landings are not modelled.

Worked-out night time assumes a straight great-circle track flown at an even
pace from off-block to on-block, so taxi time and detours near dusk or dawn
can put it a few minutes out. It needs the positions of both airports from
aviationweather.gov, which does not know many US identifiers that have no
ICAO code. The pilot can always type their own figure.

## Running it on your machine

You need [Bun](https://bun.sh) 1.4.4.

```sh
bun install
cp apps/api/.env.example apps/api/.env
bun run dev
```

That starts the API on port 3000 and the web app on http://localhost:5173.
The example settings turn sign-in off, so every request is one local pilot
and the data goes to `apps/api/.pglite`. Delete that folder to start over.

To run the site as one process, the way the image does:

```sh
bun run build
cd apps/api && WEB_DIST=../web/dist bun src/index.ts
```

## Tests and checks

```sh
bun run test          # everything, on PGlite in process
bun run lint
bun run format:check
bun run typecheck
```

The API tests can also run through the Postgres client. `bun run
test:postgres` in `apps/api` serves PGlite over the Postgres protocol, which
needs nothing installed. With `TEST_DATABASE_URL` set, each test gets a new
database on that server instead. The user in the URL needs permission to
create databases:

```sh
docker compose up -d db
cd apps/api
TEST_DATABASE_URL=postgres://blocktime:blocktime@localhost:5432/blocktime bun test
```

After changing a route, run `bun run openapi` in `apps/api` and then
`bun run api:types` in `apps/web`. CI fails when the committed
`openapi.json` or `schema.d.ts` is out of date.

CI runs on every push to main and every pull request. Besides the checks
above, it runs the API tests against a Postgres 17 server, builds the image,
and checks that the container answers and exits cleanly on `docker stop`.

## Settings

The API reads these from the environment, or from `apps/api/.env`.

| Variable               | Meaning                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `PORT`                 | Port to listen on. Default 3000.                                                           |
| `DATABASE_URL`         | Postgres connection string. When empty, PGlite files are used.                             |
| `PGLITE_DIR`           | Folder for the PGlite files. Default `.pglite`.                                            |
| `WEB_DIST`             | Folder with the built web app. When set, the API serves the pages too.                     |
| `AUTH_DISABLED`        | `true` runs without sign-in, as one local pilot. Only for a machine nobody else can reach. |
| `PUBLIC_URL`           | The address people open the app at, such as `https://logbook.example.org`.                 |
| `GITHUB_CLIENT_ID`     | With the secret below, offers sign-in with GitHub.                                         |
| `GITHUB_CLIENT_SECRET` |                                                                                            |
| `GOOGLE_CLIENT_ID`     | With the secret below, offers sign-in with Google.                                         |
| `GOOGLE_CLIENT_SECRET` |                                                                                            |

The server will not start without at least one sign-in provider unless
`AUTH_DISABLED=true`.

## Sign-in

Sign-in uses OAuth with GitHub, Google or both. Only the display name and
picture are read from the account. Each pilot sees only their own aircraft
and flights.

For GitHub, create an OAuth app under Settings, Developer settings, OAuth
Apps. Set the homepage URL to `PUBLIC_URL` and the authorization callback URL
to `<PUBLIC_URL>/api/auth/github/callback`.

For Google, create an OAuth client of type Web application in the Google
Cloud console, under APIs and Services, Credentials. Add
`<PUBLIC_URL>/api/auth/google/callback` as an authorised redirect URI. The
app asks for the `openid` and `profile` scopes.

Sessions last 30 days and are kept in the database, so a restart does not
sign anyone out.

## Hosting

The `Dockerfile` builds one image that serves the API and the web app:

```sh
docker build -t blocktime .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgres://... \
  -e PUBLIC_URL=https://logbook.example.org \
  -e GITHUB_CLIENT_ID=... -e GITHUB_CLIENT_SECRET=... \
  blocktime
```

`docker compose up --build` runs the image next to a Postgres server, with
sign-in off, on http://localhost:3000.

Things a host will want to know:

- Database migrations run when the server starts. With more than one
  instance, let the first finish starting before adding more.
- Connections to Postgres do not use prepared statements, so a pooler in
  transaction mode works.
- `GET /api/health` answers while the process runs. `GET /api/ready` also
  checks the database and answers 503 when it does not respond within three
  seconds. Neither needs a session.
- On SIGTERM the server finishes open requests, for up to ten seconds, then
  closes the database and exits.
- Each request is logged to standard output as one line, without the query
  string.
- Serve it over https. The session cookie is marked Secure when `PUBLIC_URL`
  starts with `https://`.
- Without `DATABASE_URL`, the image keeps PGlite files in `/data`. Mount a
  volume there, and run only one instance.
- Weather reports are cached in memory for two minutes, per instance.
- Each pilot can make 60 weather and night time lookups a minute. They are
  counted in memory, so with several instances the limit applies to each.

## Layout

- `apps/api`: the API, on Hono. Routes are in `src/routes`, logbook rules in
  `src/logbook`, sign-in in `src/auth`, and migrations in `drizzle`.
- `apps/web`: the web app, on React and Vite. Pages are in `src/pages` and
  the parts they are built from in `src/components`. Its API types are
  generated from `apps/api/openapi.json`.

The API describes itself at `/api/openapi.json`.
