# ☕ Cafe Finder

Find cafes near you, or pick what you're craving and see the places most likely to serve it.
Built with plain HTML, CSS and JavaScript. No build step, no backend and no API key.

# Cafe Finder home screen<img width="1280" height="900" alt="home" src="https://github.com/user-attachments/assets/9e88c475-f14c-4a50-a976-48d1baf9a9b9" />

## Link: https://cafe-finder-swart.vercel.app/

## Features

- 📍 **Find your location**, search an area by name, click the map or drag the "You" pin
- 📌 **Remember your spot** so the app starts there next time
- 🔎 **Automatic search radius:** 5 km, widening to 10 km when there are fewer than 10 cafes
- 🍰 **Cravings:** 20 foods and drinks, with map markers that change to match
- ⭐ **Top pick** with the reason it matched
- 📶 **Filters** for Wi-Fi, outdoor seating, takeaway and saved places
- ♥ **Save places** in your browser
- 🗺️ **Directions** through Google Maps, plus a link to report a wrong location
- 📱 **Responsive** layout for desktop and mobile

## Screenshots

### Nearby cafes
<img width="1280" height="900" alt="nearby-cafes" src="https://github.com/user-attachments/assets/95440df8-d622-4e67-afba-7150c7d9866d" />


### Cravings
<img width="1280" height="900" alt="cravings" src="https://github.com/user-attachments/assets/6e14e5c6-c377-41ba-a67a-f7e6a4a5ce86" />


### Mobile
<img width="1234" height="876" alt="mobile" src="https://github.com/user-attachments/assets/de910b83-9bef-44cf-ae42-a2a6819a9329" />


*Screenshots use made-up places and a placeholder map.*

## Run it locally

```bash
git clone https://github.com/<your-username>/cafe-finder.git
cd cafe-finder
python -m http.server 8000
```

Open <http://localhost:8000>. The VS Code **Live Server** extension works too.

> Don't open `index.html` by double-clicking it. OpenStreetMap blocks map tiles requested without a Referer header.

## Tech stack

| Purpose | Tool |
|---|---|
| UI and logic | HTML, CSS, JavaScript |
| Interactive map | [Leaflet 1.9.4](https://leafletjs.com/) |
| Place data | [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) |
| Area search | [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) |
| Map tiles | [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) |

## Project structure

```
cafe-finder/
├── index.html      # Page layout
├── style.css       # Styling
├── script.js       # Location, search, map and cravings
├── screenshots/    # Images used in this README
├── LICENSE
└── README.md
```

## Limitations

- The map services are free community servers with usage limits, not unlimited. They suit a student or portfolio project, not heavy traffic.
- Results depend on what OpenStreetMap contributors have added. Places, opening hours or features may be missing or out of date.
- "Top pick" means the best match for your craving, based on the place's listing or name. It is not a quality rating.
- Location accuracy depends on your device. Laptops without GPS can be kilometres off.
- Distances are straight-line, not road distances.

## Privacy

There is no account or backend. Saved places and your saved spot stay in your browser. To show results, your coordinates are sent to the Overpass API, the text you search goes to Nominatim, and map tiles are loaded from OpenStreetMap.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL.

## License

MIT License

Copyright (c) 2026 Advik

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


## Author
**Advik Pandey**
