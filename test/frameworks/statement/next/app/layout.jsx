import "./global.css";
import "./kit.js";
import Hydrated from "./hydrated";
import Nav from "./nav";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        {children}
        <Hydrated />
      </body>
    </html>
  );
}
