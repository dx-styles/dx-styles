---
"dx-styles": major
---

**Breaking** in the atomic output: `WebkitTextStroke` and its longhands `WebkitTextStrokeWidth` and `WebkitTextStrokeColor` have an order. A longhand after the shorthand wins, and one before it is a build error: put the shorthand first. In 1.x both orders built, and a style of another module with the same shorthand could take the colour or the width away without a message.

The atoms of the two longhands keep their names and repeat their class twice. So a rule of your own CSS with one class, such as `.title { -webkit-text-stroke-color: green; }`, no longer wins over them, without a message.

The error for a wrong order, of any property, now names the property that each model applies.
