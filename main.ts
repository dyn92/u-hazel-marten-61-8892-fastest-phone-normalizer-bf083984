// Entry point. The program itself is sol.mjs: Node strips types from
// main.ts at every start, so keeping main.ts to one import and the code in
// a plain .mjs file starts faster, which this fastest-entry bounty times.
// sol.mjs reads the one file in MAKEFUN_INPUT_DIR (fallback /input) and
// writes one E.164-or-INVALID line per input line to MAKEFUN_OUTPUT_DIR
// (fallback /output).
import "./sol.mjs";
