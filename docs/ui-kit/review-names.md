# Review public names like any other API

Keep a list of the public names of your kit in a file, and commit it. A review then shows each name that a change adds, renames or drops, before an application finds out.

## What happens without it

You rename a part from `item-indicator` to `check-mark`. TypeScript is happy, because you renamed it everywhere. The tests are happy too. An application still has this rule:

```css
.acme-select__item-indicator { color: crimson; }
```

It matches nothing now, and CSS has no error for that. You hear about it from a screenshot.

<!--demo review-names-->

## In plain CSS

Three patterns find most of the names in the built CSS:

```sh
grep -ohE -e '\.acme-[a-z_-]+' -e '--acme-[a-z-]+' -e '\[data-[a-z-]+(="[^"]+")?\]' \
  dist/*.css | sort -u > public-names.txt
```

Run it in CI and fail when the file differs from the committed one. It misses parts that have no styles of their own, so add those by hand.

What a change of the list means for the version:

| Change | Version |
| --- | --- |
| a new part, state or variable | minor |
| a renamed or removed one | major |
| a public class that moves to another element | major, and the list doesn't show it |
| a generated class | none, it isn't on the list |

A rename doesn't have to break anyone at once. Put both classes on the element for one major version. For a variable, read the new name first and the old one after it:

```css
background: var(--acme-button-fill, var(--acme-button-bg, blue));
```

## With dx-styles 2.0

The build knows the names already. `collectStylingManifest()` writes them to one JSON file, with the parts that have no styles, the selectors of states and variants, the defaults of the variables, and the themes:

```json
{
  "key": "popup",
  "className": "acme-select__popup",
  "states": [
    {
      "name": "open",
      "selector": "[data-state=\"open\"]",
      "attribute": "data-state",
      "value": "open"
    }
  ]
}
```

The file doesn't depend on the machine or on the order of the modules. Documentation pages and tests can read it too, and they don't need dx-styles for that. A new value of a variable also shows on every variable that falls back to it, even in a kit built on this one. The [format is experimental](../manifest.md), so an update of dx-styles may change the file too.

## Where the list surprises you

- A new value of a state is a minor change that can still show. An application that wrote `:not([data-side="top"])` and meant the bottom now styles the left side too.
- The list says what exists, not what it means. Keep the description of a variable next to its declaration, so that both change in one review.
