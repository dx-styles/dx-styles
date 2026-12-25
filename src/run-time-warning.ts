// Not Node's types: bundlers replace this expression and no other form of it.
declare const process: { readonly env: { readonly NODE_ENV?: string } };

let warned: Set<string> | undefined;

/**
 * Warns in development, once for each function, that a call which needs the build ran as it is
 * written. `call` is the name of the function, which calls this one itself: the third frame of the
 * stack is then the place of the call.
 */
export function warnAtRunTime(call: string): void {
  try {
    // First and alone, so that a production bundle drops the rest, the message included.
    if (process.env.NODE_ENV === "development") {
      warned ??= new Set();

      if (!warned.has(call)) {
        warned.add(call);
        // Chrome and Node begin the stack with a line that is no frame, Firefox and Safari do not.
        // `Error.prepareStackTrace` can make it something other than text.
        const frames = String(new Error().stack)
          .split("\n")
          .filter((line) => /:\d+:\d+/u.test(line));
        const place = frames[2]?.trim().replace(/^(?:at |@)/u, "");
        console.warn(
          `dx-styles: ${call}() ran at run time, so no CSS from the build backs what it returned. The build plugin did not process this call: add the plugin, such as @wyw-in-js/vite, to this build, or move the call into a file that the plugin processes (see "A class without CSS" in the dx-styles docs).${place ? ` Called at ${place}` : ""}`,
        );
      }
    }
  } catch {
    // Neither a bundler nor the host defines `process.env`: nothing tells that this is development.
  }
}
