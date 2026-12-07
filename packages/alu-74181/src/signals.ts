// Canonical signal names for the 74181 ALU gate-level simulator.
// All values are Bit (0 | 1). Internal carries use the "active-high" convention
// (c = 1 means there is a carry). The external Cn / Cout pins follow the
// datasheet "complement" convention: Cn = 1 means NO carry in, Cout = 1 means
// NO carry out (both active low). The simulator translates between them.

export type Bit = 0 | 1;

export const BIT_SIGNALS = ["0", "1", "2", "3"] as const;
export type BitIndex = (typeof BIT_SIGNALS)[number];

const perBit = <T extends string>(prefix: T): `${T}${BitIndex}`[] =>
  BIT_SIGNALS.map((i) => `${prefix}${i}` as `${T}${BitIndex}`);

// Primary inputs
export const INPUT_SIGNALS = [
  ...perBit("a"),
  ...perBit("b"),
  ...perBit("s"),
  "m",
  "cn",
] as const;

// Primary outputs (pins)
export const OUTPUT_SIGNALS = [
  ...perBit("f"),
  "cout",
  "pOut",
  "gOut",
  "aeqb",
] as const;

// Internal nets. Every named signal here corresponds to the output of a
// specific gate in the 74181's gate-level implementation. Mapping an SVG
// wire id to one of these in wires.json (or via the inspector overrides)
// makes that wire light up based on the live signal value.
export const INTERNAL_SIGNALS = [
  ...perBit("nb"),              // NOT B_i (inverter output)
  ...perBit("na"),              // NOT A_i
  // Function-select stage, bit i:
  //   s0_bi = S0 · B_i
  //   s1_nbi = S1 · !B_i
  //   p = A_i | s0_bi | s1_nbi             (per-bit propagate)
  //   s3_bi = S3 · B_i
  //   s2_nbi = S2 · !B_i
  //   g = A_i · (s3_bi | s2_nbi)           (per-bit generate)
  ...perBit("s0_b"),            // S0 · B_i
  ...perBit("s1_nb"),           // S1 · !B_i
  ...perBit("pselect"),         // s0_bi | s1_nbi
  ...perBit("s3_b"),            // S3 · B_i
  ...perBit("s2_nb"),           // S2 · !B_i
  ...perBit("gselect"),         // s3_bi | s2_nbi
  ...perBit("p"),               // bit propagate (final)
  ...perBit("g"),               // bit generate (final)
  // Carry lookahead:
  "c0", "c1", "c2", "c3", "c4", // internal carry chain (active-high)
  "p0c0", "p1c1", "p2c2", "p3c3", // AND terms feeding each next carry
  // Sum stage, bit i: F_i = (P_i XOR G_i) XOR (C_i | M)
  ...perBit("pxg"),             // P_i XOR G_i
  ...perBit("ciOrM"),           // C_i | M (carry masked by mode)
  // Group P and G (for cascading / Cn+4 flag):
  "p01", "p23", "pGroup",       // P0·P1, P2·P3, full P
  "p3g2", "p3p2g1", "p3p2p1g0", // partial G terms
  "gGroup",
  "ncn",                        // NOT Cn (internal active-high c0)
] as const;

export const ALL_SIGNALS = [
  ...INPUT_SIGNALS,
  ...OUTPUT_SIGNALS,
  ...INTERNAL_SIGNALS,
] as const;

export type SignalName = (typeof ALL_SIGNALS)[number];
export type SignalMap = Record<SignalName, Bit>;
