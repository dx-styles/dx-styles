import { route } from "@react-router/dev/routes";

export default ["start", "eager", "lazy"].map((name) =>
  route(name, `routes/${name}.jsx`),
);
