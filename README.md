# Prayer alerts

A web page that turns a mosque's monthly PDF timetable into a calendar file with an alert for each prayer. With no timetable, it calculates times for a city you choose. No app, no account, no location request. PDFs are read on your device and never uploaded.

- `docs/` is the whole page. It is static, so any web host works, including GitHub Pages.
- `docs/widget.js` is an iPhone widget for the free [Scriptable](https://scriptable.app/) app. The page fills in the person's timetable or city and copies it, ready to paste.
- `android/` is a small Android app with the same widget. It has no internet or location permission. `android/build.sh` builds it, and `docs/prayer-times.apk` is the finished app. Its settings screen is a copy of the page, so rebuild it after changing `docs/`.
- `npm install && npm test` checks the PDF reading against the made-up timetables in `test/pdf`, and draws the widget against a stand-in for Scriptable.
- After changing anything in `docs/`, run `npm run stamp`, so phones load the new version instead of a saved old one.
- PDFs that are scans or photos can't be read yet.

## Third-party parts

- [Adhan](https://github.com/batoulapps/adhan-js) (MIT), prayer time calculations
- [PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0), PDF reading
- [Readex Pro](https://github.com/ThomasJockin/readexpro) (SIL Open Font License 1.1)
- City list from [GeoNames](https://www.geonames.org/) (CC BY 4.0)
