<p align="center"><img src="docs/banner.svg" alt="Sproutly: know exactly when each plant needs you" width="100%"></p>

# Sproutly

A plant care planner that knows what you grow. Tell it each plant's kind, the light where it sits and the size of its pot, and Sproutly works out when to water, feed, mist and turn it. The plan changes with the seasons, and it learns from you: water early and it waters sooner, say the soil is still damp and it waits longer next time. When you go away, it tells you what to water before you leave and when someone should come by.

No account, no server, no tracking. Everything stays in your browser and it works offline.

## Features

- **Today.** What needs water, food, misting or a turn today, what is late and by how many days, and what is coming in the next few days. Mark a task done with one tap, water every thirsty plant at once, or move a task to tomorrow. The tab shows how many plants need you.
- **25 plant kinds.** Monstera, pothos, snake plant, ZZ, spider plant, peace lily, fiddle-leaf fig, rubber plant, aloe, jade, cactus, orchid, basil, mint, rosemary, calathea, Boston fern, philodendron, Chinese evergreen, dracaena, succulents, geranium, jasmine, olive and lemon trees, each with its own watering, feeding, misting and turning rhythm, a care tip, and whether it is safe for cats and dogs.
- **Light and pot size.** A plant in low light or a large pot dries out more slowly than one in a sunny window or a small pot, so its waterings are spaced to match.
- **Seasons.** Waterings come a little sooner in summer and further apart in autumn and winter. Feeding stops for the winter rest and starts again in spring. Choose the northern or southern half of the world so winter falls in the right months.
- **It learns your home.** When a plant is due and the soil is still damp, tap **Still damp**: Sproutly asks again in two days and, when you do water, stretches that plant's rhythm. Watering before it is due shortens it. Watering late after a busy week teaches it nothing. The plant page says how far it has moved ("watered 20% more often"), and you can turn learning off or type your own days for any kind of care.
- **Each plant's page.** A thirst meter, its four kinds of care with the next and last dates, the care tip, notes, a growth chart from the heights you log, repotting, and a full history you can edit. Share a care sheet as plain text with whoever looks after it.
- **Plan.** The next two weeks, day by day, with every task on it. Add the next 60 days to any calendar app as an .ics file.
- **Going away.** Pick the day you leave and the day you come back. Sproutly lists what to water the day before, which plants will last with a good soak, and the days someone should visit, with the plants for each visit. Share that list with your plant sitter.
- **Insights.** Plants, care tasks done in the last 30 days, how often you were on time, days in a row, a 16-week heat map of your care, the thirstiest plants of the month, plants by room, and a reminder of how many are not safe for pets.
- **Rooms and search.** Filter by room and search by name, kind, room or notes. Plants you no longer have can be archived with their history kept.
- **Undo.** Every change can be undone from the message at the bottom of the screen, or with Ctrl+Z.
- **Your data, your files.** Save a full backup as JSON and open it on another device.
- **Three languages.** English, French and Arabic, with right-to-left layout and Arabic plural forms.
- **Light and dark.** Follows your device, or pick one.
- **Offline and installable.** A service worker caches the app; add it to your home screen and it opens like an app.

Want to look around first? On the first screen, tap **Try with sample plants** for six plants in four rooms with a few months of history.

## Keyboard

| Key | Action |
| --- | --- |
| Ctrl+Z | Undo the last change |
| Esc | Close a dialog |

## Run it

It's a static site with no build step and no dependencies.

```sh
npm start          # serves on http://localhost:8000
```

Or open `index.html` directly (the offline cache needs a server).

## Tests

```sh
npm test
```

The tests cover dates and seasons in both halves of the world, watering gaps by kind, light, pot and season, the winter feeding break, your own days, what is due and late, the two-week plan, "still damp" and early waterings and the limits on learning, the thirst meter, the trip planner and the sitter list, growth, the stats and heat map, the calendar file, loading saved data, the translations and the offline cache.

## How it's built

- `core.js`: plant kinds, care schedules, learning, the trip planner and the stats, with no access to the page so it can be tested in Node.
- `i18n.js`: the English, French and Arabic text.
- `app.js`: the screens, dialogs, drawings and storage.
- `sw.js`: the offline cache.

## License

MIT
