// Prints what the shared modules give without the plugin. Runs under Node and Bun.
import { messages } from "./contract-errors.js";
import { card, references, tokens } from "./contracts.js";

console.log(JSON.stringify({ card, messages, references, tokens }));
