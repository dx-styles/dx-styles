// Themes over the contracts of `later-kit.d.ts`, in one copy of dx-styles.
import { functionDefault, groupKey, today } from "acme-kit";
import { createTheme } from "dx-styles";

createTheme(today, { color: { bg: "white" } });
createTheme(today, { color: { fg: "red" } }); // error

// Two later forms that the types of this version do not read: a `$` key on a
// group is a leaf that needs a value, and a contract without groups whose
// default is a function is not checked.
createTheme(groupKey, { surface: { bg: "black", fg: "white" } }); // error
createTheme(functionDefault, {});
