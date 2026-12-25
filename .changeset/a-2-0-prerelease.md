---
"dx-styles": major
---

pr: 67

Start the 2.0 prerelease line. `npm install dx-styles@next` installs it. `latest` stays on 1.x, which gets patches from the `release/1.x` branch.

Coming from 1.x, read [Migrating from dx-styles 1.x](https://github.com/dx-styles/dx-styles/blob/main/docs/migration/from-1.x.md). It lists the messages of the type check and the build, with what to write. These changes give no message:

- Classes, `createVar()` properties and keyframes have new hashed names.
- `$rtl: true` writes logical properties, in place of a second rule. With build targets for older browsers, left-to-right pages can change too.
- A list or an object as the value of a variant selects nothing.
- `css(base).concat(" is-open")` keeps `is-open`, which 1.x lost.
- In a build without stylis, an `@media` key or another nested key wins over a declaration after it.
- An application on 1.7.1 or older loses the values that it gives to tokens with a default in a library on 2.0. It needs 1.7.2 or 2.0.

This version has every change of 1.7.2.
