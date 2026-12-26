// Themes over the contracts of `later-kit.d.ts`, in one copy of dx-styles.
import { functionDefault, groupKey, nestedFunctionDefault, ownValue, today } from "acme-kit";
import { createTheme } from "dx-styles";

createTheme(today, { color: { bg: "white" } });
createTheme(today, { color: { fg: "red" } }); // error

// Two later forms that the types of this version do not read: a `$` key on a
// group is a leaf that needs a value, and a contract without groups whose
// default is a function is not checked.
createTheme(groupKey, { surface: { bg: "black", fg: "white" } }); // error
createTheme(functionDefault, {});

// In a group, such a leaf needs a value, or a partial theme.
createTheme(nestedFunctionDefault, { color: { bg: "black", fg: "white" } });
createTheme(nestedFunctionDefault, { color: { fg: "white" } }); // error
createTheme(nestedFunctionDefault, { color: { fg: "white" } }, { partial: true });

// The value of a group itself is a leaf of the group.
createTheme(ownValue, { accent: { $root: "red", hover: "blue" }, brand: { $root: "red" }, gap: {} });
createTheme(ownValue, { brand: { $root: "red" } }, { partial: true });
createTheme(ownValue, { brand: "red" }, { partial: true }); // error
createTheme(ownValue, { accent: { hover: "blue" }, brand: { $root: "red" }, gap: {} }); // error
