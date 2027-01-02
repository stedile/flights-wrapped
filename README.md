# Flights Wrapped

A static web app that turns a list of flights into an interactive map and a 9:16 "year in review" image. It is plain JavaScript and canvas, with no framework, no build step to run it, and no server. Flight data never leaves the browser.

## Contents

- [Running it](#running-it)
- [Files](#files)
- [Data model and storage](#data-model-and-storage)
- [Inputs](#inputs)
- [Calculations](#calculations)
- [Outputs](#outputs)
- [Limits and security](#limits-and-security)
- [Known limitations](#known-limitations)
- [Reference data and credits](#reference-data-and-credits)

## Running it

Host these files on any static web server. Locally:

    python3 -m http.server 8000

Then open <http://localhost:8000>. Opening `index.html` from disk does not work fully: PDF import uses dynamic `import()`, which needs `http` or `https`.

## Files

| File | Contents |
|---|---|
| `index.html` | Markup, CSS and the Content Security Policy |
| `app.js` | All application logic |
| `data.js` | `DATA`: 7,964 airports with IATA codes, simplified country outlines, two embedded fonts |
| `routes.js` | `ROUTE_PAIRS`: 26,398 airport pairs with nonstop service, as of 2026-12-26 |
| `pdf.min.js`, `pdf.worker.min.js` | PDF.js 6.5.438, loaded only when a PDF is chosen |
| `airlines.js` | `AIRLINE_NAMES`: airline codes and names |
| `make_routes.py`, `make_airlines.py` | Rebuild `routes.js` and `airlines.js` |
| `_headers` | HTTP security headers for Netlify or Cloudflare Pages (ignored by GitHub Pages) |

## Data model and storage

Every input path produces the same flight record. One record is one leg flown once.

```js
{ o: "DEN",             // origin IATA code
  d: "SFO",             // destination IATA code
  date: "2026-03-14",   // ISO date, or "" if unknown
  y: "2026",            // year, used when there is no date
  al: "UA",             // airline code, free text, or ""
  batch: "manual" }     // "manual" or "file<timestamp>", used by the duplicate hint
```

- **Year of a flight:** taken from `date` if present, otherwise `y`, otherwise the default year.
- **Default year:** the current year, except January to March, when it is the previous year.
- **Year menu:** the last seven years plus any year found in the flights. The map, statistics, hints and image use only the selected year. The flight list and CSV export include all years.
- **Storage:** `localStorage` keys `flightsWrapped.v1` (flights), `.year` and `.airline` (last values used). On load, each record is validated field by field and records with unknown airports are dropped.
- **Undo:** up to 30 snapshots, kept in memory only.

## Inputs

### Manual entry

- **Airport search** starts at two characters, ignores case and accents, and shows seven results. Scores: exact code 200; city or nickname prefix 60; start of a word in the airport name 40; substring (queries of four or more characters) 20. Matches get +30 for airports on a built-in list of major hubs and +8 for "international" in the name, and −15 for heliports, air bases and similar. Nicknames such as "bali" or "galapagos" are in `ALIAS`.
- A typed three-letter code is accepted without picking a suggestion.
- **Stops:** up to three "Via" airports. Each consecutive pair becomes its own flight.
- **Roundtrip:** appends the same legs reversed.
- **Number of flights / trips:** repeats the whole set, 1 to 200 times.
- **Airline:** optional. Known names and codes are normalised ("United" and "UA" become `UA`). Anything else is kept as typed, up to 20 characters.
- Manual flights have no date and take the selected year.
- **Duplicate warning:** if a leg (same direction) is already on the list for the selected year, however it was added, the form shows how many times and asks you to confirm with "Add anyway". With "Roundtrip", return legs are checked too.

### Airline names

Two lists are combined:

- `AIRLINES` in `app.js`: a hand-written table of common carriers with short display names ("United"). It takes priority.
- `airlines.js`: 868 current, non-cargo airlines from [OpenTravelData](https://github.com/opentraveldata/opentraveldata). Where two airlines share a code, the one with more flights is kept. To refresh, download `optd_airlines.csv` and run `python3 make_airlines.py optd_airlines.csv`.

Typed or imported text is matched to a code or name, ignoring case, punctuation and a trailing "Airlines" or "Airways". `SWA` is read as Southwest (`WN`) and `UC` as LATAM (`LA`). Anything unmatched is stored and shown as typed. Suggestions while typing come from the short list only.

### Nonstop warning

Manual entry only. A leg triggers a warning if its airport pair, in either direction, is not in `ROUTE_PAIRS` and is not already in your flights (any year). "Add anyway" overrides it. If `routes.js` fails to load, the check is skipped.

### CSV upload

- The delimiter is the first of comma, tab or semicolon found in the first line, otherwise a space. Quoted fields are supported.
- Recognised headers (case-insensitive):

| Field | Accepted names |
|---|---|
| Origin | `origin`, `from`, `departure`, `orig` |
| Destination | `destination`, `to`, `arrival`, `dest` |
| Date | `date`, `flight date` |
| Airline | `airline`, `carrier` |
| Repeat count | `count`, `flights`, `times`, `number of flights` (1 to 200) |
| Year | `year` (four digits) |

- Without origin and destination headers, the first two columns are used. A single column such as `DEN-SFO` is split.
- Dates may be `YYYY-MM-DD` or US-style `M/D/YY` or `M/D/YYYY`. Other formats are treated as no date.
- Rows with an unknown code, or the same origin and destination, are reported as unreadable.
- Rows with neither a date nor a year count toward the year selected at import time.
- **United activity download:** detected by `Activity Type` and `Description` headers. Only rows of type `Airline` with a description like `UA 123 ABC - DEF` are used, dated by `Transaction Date`.

### Airline pages (PDF or pasted text)

PDFs (first 30 pages) are reduced to text with PDF.js, then follow the same path as pasted text. Whitespace is collapsed and the parsers look only for the shape of a flight entry, so page layout does not matter. Scanned or image-only PDFs will not work.

The United, Delta and American parsers are tried in that order. The first to find something wins, so import one airline's page at a time.

| | United | Delta | American |
|---|---|---|---|
| Entry matched | `UA 878 HKG - SFO` | `ROR TPE CI29` | `CAN-ICN` followed by `Flights` |
| Date | `M/D/YY` before the entry | `Mon D, YYYY` after it | Last `Mon D, YYYY` before it that is not the "Posted" date |
| Airline | From the flight number | From the flight number | Not available |
| Skipped | Entries with negative miles; lines without a route | Negative miles (award bookings) | Negative miles (award bookings) |

Notes shown after import:

- **All three** report ignored award redemptions.
- **Delta and American** also name routes booked with miles that have no matching flown entry.
- **Delta** compares its "N Results" line with the number of entries matched.
- **American** warns if "Showing X of Y transactions" says not everything was loaded.

Southwest is not supported.

### Merging imports

This applies to CSV, PDF and pasted imports. An incoming flight matches an existing one if origin and destination are the same (direction matters) and:

- both have dates no more than four days apart, or
- either lacks a date and they are in the same year.

Each existing flight can be matched once. Matches are skipped, but fill in a missing airline or date on the existing record. "Add them anyway" adds the skipped ones. Repeated rows within one file are all kept unless they match existing flights.

## Calculations

All statistics cover the selected year only.

| Statistic | Definition |
|---|---|
| Flights taken | Number of records |
| Miles flown | Sum of the distance of every record |
| Longest | Route with the greatest distance |
| Top route | Route with the most flights, **counting both directions together**. Prefixed "A" if tied |
| Home hub | Airport appearing most often as origin or destination, with that count |
| Countries and territories | Distinct ISO country codes of all endpoint airports. **Connections count** |
| Airlines | Flights per airline, sorted by count |

Ties for longest route, top route and hub go to the first one encountered. Route labels show an arrow (`LAX→HKG`) if flown in one direction only, and a dash (`DEN–IAH`) if flown both ways.

**Distance** uses Vincenty's inverse formula on the WGS84 ellipsoid, in statute miles, with at most 100 iterations. It is the shortest surface distance between airports, not the track actually flown, so it will differ from airline mileage credit.

**Drawn paths** are great circles on a sphere, interpolated about every 50 km (at least 20 segments), with longitude kept continuous across the ±180° line.

### Hints

Suggestions only; nothing is changed automatically. At most four are shown.

- **Possible double entry:** a flight of 500 miles or more from A to C, where another import batch has A→B and B→C and the detour through B adds less than 15%. This catches "through" flight numbers such as one listed LAX–BKK that stops in Hong Kong.
- **Possible missing flights:** only with more than five flights. Departures and arrivals are balanced per airport, pairs within 300 miles are cancelled (overland travel), and the hint appears if more than one departure or arrival is left over.

## Outputs

### Live map

- **Projection:** if the routes span no more than 90° east to west and 60° north to south, a local equirectangular projection scaled by the cosine of the middle latitude. Otherwise Natural Earth, with the map's seam placed in the middle of the widest band of longitude that no route crosses.
- **Framing:** fitted to the route paths, with padding.
- **Countries:** visited ones are coloured by continent.
- **Lines:** width grows with the number of flights on the route, up to 10.
- **Labels:** placed in priority order (hub, ends of the longest route, westmost, eastmost, southmost, then busiest). A label that would collide or leave the frame is omitted.
- **Interaction:** drag to pan, pinch or scroll to zoom (1× to 12×).

### Share image

A 2160×3840 PNG (a 1080×1920 layout drawn at 2×). The content sits in the central 4:5 area and decorations fill the top and bottom, which feed previews may crop.

- **Title:** up to 28 characters. The first word is large and the rest goes on a second line.
- **Style:** Light or Dark.
- **Airline strip:** top three airlines, then "Other" and "Not listed". It is hidden if no flight has an airline.
- **Cards:** flights, miles, countries (or airports, if only one country), longest, top route and home hub.

**Saving:** on touch devices that support the Web Share API for files, the system share sheet opens. Otherwise the file downloads. The Claude test page uses its own download function.

### Flight list and CSV export

The list groups records with the same origin, destination, date (or year) and airline, with controls to add, remove or delete. A search box appears once there are more than eight rows. Every search word must match the start of a word in the airport codes, cities, names, airline, year or month. A code already on your list matches only that airport.

**Download as CSV** writes `origin,destination,date,airline,year` for all years, and the file can be uploaded again. Airline values starting with a formula character (`=`, `+`, `-`, `@`, tab) get a leading apostrophe.

## Limits and security

- 3,000 flights in total. CSV or text files up to 2 MB, PDFs up to 10 MB and 30 pages, pasted text up to 500,000 characters.
- The Content Security Policy allows scripts from the same origin only and blocks network connections (`connect-src 'none'`).
- User input is written to the page with `textContent` or drawn on canvas, never parsed as HTML.
- PDF.js runs with `isEvalSupported: false`.
- Saved flights are readable by any page on the same origin. On `username.github.io`, that includes your other Pages projects.

## Known limitations

- The airline page parsers depend on how those sites word each entry. A change there can break an import.
- United award redemptions do not name a route, so an award flight with no flight entry has to be added by hand.
- Dates from airline activity pages are taken as shown and could be posting dates.
- The route list is a snapshot. Charter, private, seasonal or discontinued routes may trigger the warning.
- Flights are stored per browser. Use CSV export to move them between devices.
- There is no automated test suite in this repository.

## Reference data and credits

- **Airports:** [airportsdata](https://github.com/mborsetti/airportsdata).
- **Map outlines:** [Natural Earth](https://www.naturalearthdata.com/) 1:50m countries, simplified with Douglas-Peucker at 0.06°, with French Guiana coded separately from France. `data.js` was generated by a one-off script that is not in this repository.
- **Nonstop routes:** [WhatFliesWhere](https://whatflieswhere.com/data/routes), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), reduced to airport pairs. **This limits the app to non-commercial use.** To refresh, download `routes.csv` and run `python3 make_routes.py routes.csv`.
- **Airline names:** [OpenTravelData](https://github.com/opentraveldata/opentraveldata), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), reduced to codes and names.
- **Font:** [Poppins](https://fonts.google.com/specimen/Poppins), SIL Open Font License.
- **PDF reading:** [PDF.js](https://mozilla.github.io/pdf.js/). See `pdfjs-LICENSE.txt`.
