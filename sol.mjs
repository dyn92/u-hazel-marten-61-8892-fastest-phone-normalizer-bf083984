// Fastest Phone Normalizer — Node 22, standard library only, no dependencies.
//
// One pass over the input bytes. Each line is read by the seven steps of the
// brief, in order, and answered with its E.164 form or INVALID:
//
//   1. An extension tail (x / ext / ext. / extension / #, then blanks, then
//      1-6 digits, then blanks) is dropped; any other letter/# tail is
//      INVALID.
//   2. The number part may hold digits, one leading +, and noise (space,
//      tab, hyphen, dot, slash, round brackets). Anything else, a second +,
//      a + after a digit, or no digit at all is INVALID.
//   3. Prefix: + as-is; else 00 or 011 dropped; else a leading 0 is
//      INVALID; else exactly ten digits starting 2-9 are a North American
//      national number (+1 ...); else the digits are code + national part.
//   4. The calling code must be one of the 46 in the table.
//   5. A trunk 0 after the code is dropped where the table gives one.
//   6. The national number's length must be one the table gives, it must
//      not begin with 0 (Italy, +39, keeps its 0), and under +1 it must
//      begin with 2-9.
//   7. The answer is +, the calling code and the national number.
//
// The table is encoded as one integer per calling code: bit L set when a
// national number of L digits is allowed, bit 0 set when the country has
// trunk prefix 0, bit 1 set for Italy (a national number may begin with 0).
// TWO is indexed by the two-digit code (0 = not in the table); the eleven
// three-digit codes and code 1 are spelled out in the lookup below.
//
//   code trunk lengths        code trunk lengths
//      1 none  10                61 0     9
//     20 0     8,9,10           64 0     8,9,10
//     27 0     9                65 none  8
//     30 none  10               66 0     8,9
//     31 0     9                81 0     9,10
//     32 0     8,9              82 0     8,9,10
//     33 0     9                84 0     9,10
//     34 none  9                86 0     10,11
//     39 none  6-11 (keeps 0)   90 0     10
//     40 0     9                91 0     10
//     41 0     9                92 0     9,10
//     44 0     9,10             94 0     9
//     45 none  8               212 0     9
//     46 0     7,8,9           234 0     8,10
//     47 none  8               254 0     9
//     48 none  9               351 none  9
//     49 0     6-11            353 0     7,8,9
//     51 0     8,9             380 0     9
//     52 none  10              420 none  9
//     55 0     10,11           852 none  8
//     56 none  9               886 0     8,9
//     60 0     8,9,10          966 0     9
//                              971 0     8,9
//                              972 0     8,9
//
// Input is the only file in MAKEFUN_INPUT_DIR (fallback /input); answers go
// to the same name with .out in MAKEFUN_OUTPUT_DIR (fallback /output).

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const TWO = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  1793, 0, 0, 0, 0, 0, 0, 513, 0, 0, 1024, 513, 769, 513, 512, 0, 0, 0, 0, 4034,
  513, 513, 0, 0, 1537, 256, 897, 256, 512, 4033, 0, 769, 1024, 0, 0, 3073, 512, 0, 0, 0,
  1793, 513, 0, 0, 1793, 256, 769, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 1537, 1793, 0, 1537, 0, 3073, 0, 0, 0, 1025, 1025, 1537, 0, 513, 0, 0, 0, 0, 0,
];

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir)[0];
const b = readFileSync(inDir + "/" + name);
const N = b.length;

// Worst case per input byte is an empty line: 1 byte in, "INVALID\n" (8)
// out, so 8*N+16 always holds every answer.
const out = Buffer.allocUnsafe(N * 8 + 16);
const d = new Uint8Array(128); // digits of the current line (a line is <= 64 chars)
let o = 0;
let i = 0;

while (i < N) {
  let e = b.indexOf(10, i); // LF
  if (e < 0) e = N;
  let end = e;
  if (end > i && b[end - 1] === 13) end--; // CR of a CR LF line end

  // Steps 1-2: collect the number part's digits; a letter or # starts the
  // extension tail, which must match the one allowed shape exactly.
  let n = 0;
  let plus = 0;
  let bad = 0;
  for (let j = i; j < end; j++) {
    const c = b[j];
    if (c >= 48 && c <= 57) { d[n++] = c; continue; } // digit
    if (c === 32 || c === 9 || c === 45 || c === 46 || c === 47 ||
        c === 40 || c === 41) continue; // noise: space tab - . / ( )
    if (c === 43) { // +
      if (plus || n) { bad = 1; break; }
      plus = 1;
      continue;
    }
    if (c === 35 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      // Extension tail from j to end: marker, blanks, 1-6 digits, blanks.
      let k;
      if (c === 35) {
        k = j + 1; // #
      } else if ((c | 32) === 120) {
        k = j + 1; // x
      } else if ((c | 32) === 101 && j + 2 < end &&
                 (b[j + 1] | 32) === 120 && (b[j + 2] | 32) === 116) {
        // ext, ext. or extension (letters in any case: |32 folds A-Z to a-z,
        // and no other printable byte folds onto a letter)
        if (j + 8 < end && (b[j + 3] | 32) === 101 && (b[j + 4] | 32) === 110 &&
            (b[j + 5] | 32) === 115 && (b[j + 6] | 32) === 105 &&
            (b[j + 7] | 32) === 111 && (b[j + 8] | 32) === 110) {
          k = j + 9; // extension
        } else if (j + 3 < end && b[j + 3] === 46) {
          k = j + 4; // ext.
        } else {
          k = j + 3; // ext
        }
      } else {
        bad = 1;
        break;
      }
      while (k < end && (b[k] === 32 || b[k] === 9)) k++;
      const digitsStart = k;
      while (k < end && b[k] >= 48 && b[k] <= 57) k++;
      if (k - digitsStart < 1 || k - digitsStart > 6) { bad = 1; break; }
      while (k < end && (b[k] === 32 || b[k] === 9)) k++;
      if (k !== end) bad = 1;
      break; // the number part ended where the tail began
    }
    bad = 1; // any other character
    break;
  }

  if (!bad && n > 0) {
    // Step 3: the international prefix.
    let s = 0; // where the calling code starts in d
    if (!plus) {
      if (n >= 2 && d[0] === 48 && d[1] === 48) {
        s = 2; // 00
      } else if (n >= 3 && d[0] === 48 && d[1] === 49 && d[2] === 49) {
        s = 3; // 011
      } else if (d[0] === 48) {
        bad = 1; // trunk 0, no country named
      } else if (n === 10 && d[0] !== 49) {
        // Ten digits starting 2-9: a North American national number.
        out[o++] = 43; // +
        out[o++] = 49; // 1
        for (let k = 0; k < 10; k++) out[o++] = d[k];
        out[o++] = 10;
        i = e + 1;
        continue;
      }
    }

    if (!bad) {
      // Step 4: the calling code. No code begins with another, so at most
      // one of the 1-, 2- and 3-digit readings can be in the table.
      let info = 0;
      let codeLen = 0;
      const r = n - s;
      if (r >= 1 && d[s] === 49) {
        info = 1024; // code 1: no trunk, national length 10
        codeLen = 1;
      } else if (r >= 2) {
        const v2 = (d[s] - 48) * 10 + (d[s + 1] - 48);
        info = TWO[v2];
        codeLen = 2;
        if (!info && r >= 3) {
          const v3 = v2 * 10 + (d[s + 2] - 48);
          codeLen = 3;
          if (v3 === 212 || v3 === 254 || v3 === 380 || v3 === 966) info = 513;
          else if (v3 === 234) info = 1281; // Nigeria: 8 or 10, never 9
          else if (v3 === 351 || v3 === 420) info = 512;
          else if (v3 === 353) info = 897;
          else if (v3 === 852) info = 256;
          else if (v3 === 886 || v3 === 971 || v3 === 972) info = 769;
        }
      }

      if (!info) {
        bad = 1;
      } else {
        // Step 5: drop one trunk 0 where the table gives one.
        let nat = s + codeLen;
        if ((info & 1) && nat < n && d[nat] === 48) nat++;
        // Step 6: length and first digit of the national number.
        const natLen = n - nat;
        if (natLen < 6 || natLen > 11 || !((info >> natLen) & 1) ||
            (d[nat] === 48 && !(info & 2)) ||
            (codeLen === 1 && d[nat] === 49)) {
          bad = 1;
        } else {
          // Step 7: +, calling code, national number.
          out[o++] = 43;
          for (let k = s; k < s + codeLen; k++) out[o++] = d[k];
          for (let k = nat; k < n; k++) out[o++] = d[k];
          out[o++] = 10;
        }
      }
    }
  } else {
    bad = 1;
  }

  if (bad) {
    out[o++] = 73; // I
    out[o++] = 78; // N
    out[o++] = 86; // V
    out[o++] = 65; // A
    out[o++] = 76; // L
    out[o++] = 73; // I
    out[o++] = 68; // D
    out[o++] = 10;
  }
  i = e + 1;
}

const outName = name.endsWith(".in") ? name.slice(0, -3) + ".out" : name + ".out";
writeFileSync(outDir + "/" + outName, out.subarray(0, o));
