import "./global.css";
import "./kit.js";

const lazy = document.querySelector("#to-lazy");

lazy.addEventListener("click", (event) => {
  event.preventDefault();
  history.pushState({}, "", lazy.href);
  void import("./probe.js");
});

if (location.pathname === "/lazy") void import("./probe.js");
document.body.dataset.hydrated = "yes";
