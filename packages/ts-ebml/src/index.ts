// ts-ebml's implementation uses Node's Buffer throughout. In the
// browser that global doesn't exist, so install the npm polyfill as a
// side-effect of importing this entry - consumers don't need to think
// about it. No-op when Buffer is already defined (Node, or a parent
// polyfill).
import { Buffer as PolyfillBuffer } from "buffer";
const g = globalThis as { Buffer?: typeof PolyfillBuffer };
if (typeof g.Buffer === "undefined") g.Buffer = PolyfillBuffer;

export * from "./EBML";
import Decoder from "./EBMLDecoder";
import Reader from "./EBMLReader";
import * as tools from "./tools";

export { Decoder, Reader, tools };
