# Flights Wrapped

Turns a year of flights into a map and a shareable recap image. Everything runs in the browser; flight data is never sent to a server.

## Run it

Serve this folder with any static web host, or locally:

    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` straight from disk will not read PDFs.

## Adding flights

Enter them by hand, upload a CSV or PDF, or paste the activity list from the United, Delta or American website.

## Credits

- Nonstop routes: [WhatFliesWhere](https://whatflieswhere.com/data/routes), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), reduced to airport pairs. Non-commercial use only. To refresh, download its `routes.csv` and run `python3 make_routes.py routes.csv`.
- Airport data: [airportsdata](https://github.com/mborsetti/airportsdata)
- Map outlines: [Natural Earth](https://www.naturalearthdata.com/)
- Font: [Poppins](https://fonts.google.com/specimen/Poppins) (SIL Open Font License)
- PDF reading: [PDF.js](https://mozilla.github.io/pdf.js/) (see `pdfjs-LICENSE.txt`)
