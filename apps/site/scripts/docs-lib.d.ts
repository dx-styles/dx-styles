export interface DocEntryGroup {
  readonly title: string;
  readonly docs: readonly (readonly [slug: string, path: string, description: string])[];
}

export const DOC_GROUPS: readonly DocEntryGroup[];
export const DOCS_WITHOUT_PAGE: readonly string[];
