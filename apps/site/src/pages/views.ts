import type { PostSummary } from "./PostCards";

export interface PageLink {
  readonly slug: string;
  readonly title: string;
}

export interface DocSummary extends PageLink {
  readonly description: string;
}

export interface DocGroup {
  readonly id: string;
  readonly title: string;
  readonly docs: readonly DocSummary[];
}

export interface Heading {
  readonly depth: number;
  readonly id: string;
  readonly text: string;
}

export interface Doc extends DocSummary {
  readonly html: string;
  readonly headings: readonly Heading[];
  readonly editUrl: string;
}

export interface Post extends PostSummary {
  readonly html: string;
}

/** What a page shows. scripts/pages.js makes one for every address. */
export type View =
  | { readonly kind: "landing"; readonly posts: readonly PostSummary[] }
  | { readonly kind: "docs-index"; readonly groups: readonly DocGroup[] }
  | {
      readonly kind: "doc";
      readonly groups: readonly DocGroup[];
      readonly doc: Doc;
      readonly previous?: PageLink;
      readonly next?: PageLink;
    }
  | { readonly kind: "blog-index"; readonly posts: readonly PostSummary[] }
  | {
      readonly kind: "post";
      readonly post: Post;
      readonly newer?: PageLink;
      readonly older?: PageLink;
    };
