# @dx-styles/wyw

The [WyW](https://wyw-in-js.dev) processors of [dx-styles](https://github.com/dx-styles/dx-styles).

dx-styles comes in two packages of one version. `dx-styles` is what your code imports and runs;
this package holds the processors that extract its styles at build time. Only the build runs them,
so install it as a dev dependency, next to your WyW integration and at the version of `dx-styles`:

```sh
npm install dx-styles
npm install -D @dx-styles/wyw @wyw-in-js/vite
```

You do not import this package yourself: WyW finds it through the package metadata of
`dx-styles`. See [WyW Integration](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md)
for the options and for package managers with strict layouts.
