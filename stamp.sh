#!/bin/sh
# Gives this version its own mark, so open apps can see that a new one is out. Run by .git/hooks/pre-commit
cd "$(dirname "$0")" || exit 1
Z=000000000000
put() { sed -i '' -E "s/(const BUILD = ')[0-9a-f]{12}'/\\1$1'/" app.js && sed -i '' -E "s/(name=\"build\" content=\")[0-9a-f]{12}/\\1$1/" index.html; }
put $Z
V=$(cat index.html engine.js recipe.js play.js bake.js app.js app/*.js merge.js account.js | shasum -a 256 | cut -c1-12)
put "$V"; echo "build $V"
