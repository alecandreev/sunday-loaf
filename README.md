# Sunday Loaf

A small sourdough app for the phone: a starter tracker that says what to do now and tomorrow, and a bread recipe step by step.

- With an account, everything you enter is saved online (Google Firebase), photos too, and also kept on your phone, so it works without a connection. Without an account it stays in your own browser.
- Each account can reach only its own data (`firestore.rules`). The person who runs the project can see what is stored. There is no tracking.
- The Bread Community: with an account you can share a bread (photos and amounts) or a recipe (a name, a link and notes), and like, react and comment. Only what you choose to share is copied there, with your name, for everyone who is logged in. You can take it away again, and delete comments on your own posts.
- Under Settings you can save a file with everything and put it back.
- Plain HTML and JavaScript, no build step. `engine.js` holds the calculations, `recipe.js` the steps, `app/` the interface, one job per file, `app.js` the start, `account.js` login and online storage, `merge.js` how changes from two phones are put together.
- Based on [The Bread Code's recipe](https://youtu.be/msqU-ylXWUs), adapted to Danish kitchens. Times are estimates, so trust the dough.
- The jar pictures were made with AI.
