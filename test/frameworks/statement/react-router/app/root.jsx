import "./global.css";
import "./kit.js";
import { useEffect } from "react";
import { Link, Links, Meta, Outlet, Scripts } from "react-router";

export function Layout({ children }) {
  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useEffect(() => {
    document.body.dataset.hydrated = "yes";
  }, []);
  return (
    <>
      {["eager", "lazy"].map((route) => (
        <Link key={route} id={`to-${route}`} to={`/${route}`}>
          {route}
        </Link>
      ))}
      <Outlet />
    </>
  );
}
