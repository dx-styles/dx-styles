import Link from "next/link";

export default function Nav() {
  return ["eager", "lazy", "lazy-await"].map((route) => (
    <Link key={route} id={`to-${route}`} href={`/${route}`} prefetch={false}>
      {route}
    </Link>
  ));
}
