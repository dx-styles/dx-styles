import { ink, press } from "./Mark.styles";

/** Three plates that meet in the middle, as in the picture on the landing page. */
export const Mark = ({ size = 28 }: { readonly size?: number }): JSX.Element => (
  <svg className={press} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
    <rect className={ink.yellow} x="0" y="0" width="19" height="19" />
    <rect className={ink.pink} x="9" y="5" width="19" height="15" />
    <rect className={ink.blue} x="5" y="9" width="17" height="19" />
  </svg>
);
