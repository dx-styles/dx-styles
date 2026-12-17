const { act, createElement } = require("react");
const { createRoot } = require("react-dom/client");

const { Button, button } = require("acme");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("renders the packed library's component", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);

  await act(async () => {
    root.render(createElement(Button, { label: "Save", tone: "muted" }));
  });

  const element = container.querySelector("button");
  expect(element.textContent).toBe("Save");
  expect(element.className).toBe(button({ tone: "muted" }));
  expect(element.className).toMatch(/\S/u);

  await act(async () => {
    root.unmount();
  });
});
