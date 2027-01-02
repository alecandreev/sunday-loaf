# Sunday Loaf

A sourdough app: the starter, the recipe step by step, and The Bread Community. Plain HTML and JavaScript, no build step.
The same files run as a website with accounts and as a private page in Claude. The app is in English.
This folder is public. Names, emails, saved data, tests and backups never go in here. NOTES.md (not in git) has the history and why things are as they are; read it before changing a part.

## Rules that never change
- Never delete or overwrite anything a baker has saved, photos too. Only add or copy. Make a backup before touching storage, login or merging.
- Old saved bakes, settings and recipes must keep opening (`older()` in app/state.js).
- Changes to `firestore.rules` need the owner's yes every time. No paid Firebase plan without asking.
- Nothing may jump on the page, nothing opens by itself, and no correction may stop a timer.
- Keep what the iPhone does by itself: the bounce at both ends, and tapping the clock to go to the top.
- Short, human words. No bare numbers or labels one has to guess. Everything baked is "bread", never numbered. No percentages or mm of rise. "?" only where it is needed.
- No extra buttons or settings without telling the owner.

## Where things are
- `engine.js` the calculations, `recipe.js` the steps, `play.js` the jar, `bake.js` the dough pictures. Each is closed around itself.
- `app.js` starts it all, loaded last. It also fetches new versions.
- `app/state.js`: What the app remembers: the settings, the bakes in progress and the finished breads
- `app/storage.js`: Reading and saving: the database in Claude, or this browser
- `app/ui.js`: Small building blocks used on every page: folds, rows, messages with Undo
- `app/words.js`: Times, dates, grams and the jar, as text and picture
- `app/starter.js`: The starter: what to do now, how to feed it, and the names of breads in progress
- `app/routine.js`: The first questions, bake days, and moving the jar between counter and fridge
- `app/starter-page.js`: The Starter page with its settings
- `app/once.js`: One dough at another time, and whether there is starter enough
- `app/amounts.js`: The recipe that is chosen and how much of everything it takes, for a bread or a plain list (Other)
- `app/own-recipes.js`: The list of recipes, and the form for making your own: Bread or Other
- `app/recipe-page.js`: The Recipe page: before the start, and step by step
- `app/draw.js`: Drawing the page again so only what changed is touched
- `app/timers.js`: Choosing a time, the clock on the iPhone, and the bell
- `app/photos.js`: Photos: making them small, keeping them, showing them
- `app/results.js`: Bread Results: the list and the form for one bread
- `app/dialogs.js`: The forms in the Diary and for ending a recipe, and the step bar
- `app/actions.js`: What every button does
- `app/changes.js`: A bake that changes on the way: odd turns, temperature, amounts used, next time, start and end
- `app/community.js`: The Community: what is fetched and sent
- `app/reactions.js`: The reactions: hold Like and pick a bread
- `app/comments.js`: The comments, in a sheet over the page
- `app/community-page.js`: The Community page, and the forms for posts and recipes
- `app/login.js`: Account, login, moving in, logging out and copies of everything
- `account.js` login and online storage, `merge.js` how changes from two phones are put together (modules, loaded when needed).
- `recipes.json` is written by a job every morning at 7.

## When changing something
- Look for it first: search app/ before writing something new.
- One job per file, and under 300 lines. A new file goes in app/ and gets its own line in index.html, in the right order; the update finds it from there.
- The files in app/ share their names, so a name can only be used once in all of them. What runs while loading may only use files before it.
- `import()` counts from the file it stands in: `../account.js`.

## Testing and going live
- The tests are in `../Sunday loaf tests`: `bash up.sh`, `bash run.sh` (or only some, `bash run.sh bs bt`), `bash down.sh`. Everything must say 0 failed, and look at the pages at 390 and 320 wide, light and dark.
- Never test on a real account.
- `git pull --rebase` first, then commit (the hook stamps the version), then push. Then check that the live files are the same as these.
- After the commit, update the page in Claude with the same files.
