import "../global.css";
import "../kit.js";
import Link from "next/link";
import { useEffect } from "react";

export default function App({ Component, pageProps }) {
  useEffect(() => {
    document.body.dataset.hydrated = "yes";
  }, []);
  return (
    <>
      {["eager", "lazy"].map((route) => (
        <Link
          key={route}
          id={`to-${route}`}
          href={`/${route}`}
          prefetch={false}
        >
          {route}
        </Link>
      ))}
      <Component {...pageProps} />
    </>
  );
}
