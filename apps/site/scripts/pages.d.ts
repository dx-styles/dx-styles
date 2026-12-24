import type { Highlight } from "../src/components/CodeBlock";
import type { View } from "../src/pages/views";

export interface Page {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly ogType?: string;
  readonly view: View;
}

export function loadPages(options?: { includeDrafts?: boolean }): Promise<readonly Page[]>;
export function renderPage(
  page: Page,
  template: string,
  render: (view: View, highlight: Highlight) => string,
): string;
