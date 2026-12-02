/**
 * Evaluation set: 20 exercises, each with a reference answer, a plain-JavaScript definition of the
 * language (`inLanguage`, the ground truth), at least 5 deliberately wrong answers modelled on common
 * student mistakes, and at least one correct but differently-written answer.
 */
export interface EvalExercise {
  readonly id: string;
  readonly title: string;
  readonly alphabet: readonly string[];
  readonly inLanguage: (w: string) => boolean;
  readonly reference: unknown;
  readonly correct: readonly { readonly label: string; readonly answer: unknown }[];
  readonly wrong: readonly { readonly label: string; readonly answer: unknown }[];
}

const AB = ["a", "b"];
const re = (regex: string, alphabet: readonly string[] = AB) => ({ type: "regex", alphabet, regex });
const cfg = (productions: string) => ({ type: "cfg", alphabet: AB, start: "S", productions });

/** "q0 a q1; q1 b q0" → machine JSON. The first listed state is the start state. */
function machine(type: "dfa" | "nfa", states: string, accept: string, edges: string, alphabet: readonly string[] = AB) {
  const names = states.split(/\s+/);
  return {
    type,
    alphabet,
    states: names,
    start: names[0],
    accept: accept ? accept.split(/\s+/) : [],
    transitions: edges
      .split(";")
      .map((e) => e.trim())
      .filter(Boolean)
      .map((e) => {
        const [from, symbol, to] = e.split(/\s+/);
        return { from, symbol: symbol === "eps" ? "ε" : symbol, to };
      }),
  };
}
const dfa = (states: string, accept: string, edges: string, alphabet: readonly string[] = AB) => machine("dfa", states, accept, edges, alphabet);
const nfa = (states: string, accept: string, edges: string) => machine("nfa", states, accept, edges);

const count = (w: string, c: string) => [...w].filter((x) => x === c).length;
const occurrences = (w: string, sub: string) => [...w].filter((_, i) => w.startsWith(sub, i)).length;
const PARITY = "E O";
const parityEdges = "E a O; O a E; E b E; O b O";

export const EXERCISES: readonly EvalExercise[] = [
  {
    id: "01",
    title: "Even number of a's",
    alphabet: AB,
    inLanguage: (w) => count(w, "a") % 2 === 0,
    reference: re("b*(ab*ab*)*"),
    correct: [
      { label: "regex (b+ab*a)*", answer: re("(b+ab*a)*") },
      { label: "2-state DFA", answer: dfa(PARITY, "E", parityEdges) },
    ],
    wrong: [
      { label: "forgot b's: (aa)*", answer: re("(aa)*") },
      { label: "no trailing b's: b*(ab*a)*", answer: re("b*(ab*a)*") },
      { label: "DFA accepts the odd state", answer: dfa(PARITY, "O", parityEdges) },
      { label: "DFA: b in O goes to E", answer: dfa(PARITY, "E", "E a O; O a E; E b E; O b E") },
      { label: "everything: (a+b)*", answer: re("(a+b)*") },
      { label: "only b's: b*", answer: re("b*") },
    ],
  },
  {
    id: "02",
    title: "Ends in abb",
    alphabet: AB,
    inLanguage: (w) => w.endsWith("abb"),
    reference: re("(a+b)*abb"),
    correct: [{ label: "4-state DFA", answer: dfa("0 1 2 3", "3", "0 a 1; 0 b 0; 1 a 1; 1 b 2; 2 a 1; 2 b 3; 3 a 1; 3 b 0") }],
    wrong: [
      { label: "ends in ab", answer: re("(a+b)*ab") },
      { label: "contains abb", answer: re("(a+b)*abb(a+b)*") },
      { label: "a*b*abb", answer: re("a*b*abb") },
      { label: "DFA restarts after 'aba'", answer: dfa("0 1 2 3", "3", "0 a 1; 0 b 0; 1 a 1; 1 b 2; 2 a 0; 2 b 3; 3 a 1; 3 b 0") },
      { label: "only abb", answer: re("abb") },
      { label: "needs a symbol before abb", answer: re("(a+b)(a+b)*abb") },
    ],
  },
  {
    id: "03",
    title: "Contains aba",
    alphabet: AB,
    inLanguage: (w) => w.includes("aba"),
    reference: re("(a+b)*aba(a+b)*"),
    correct: [{ label: "split differently", answer: re("(a+b)*ab(a(a+b)*)") }],
    wrong: [
      { label: "contains ab", answer: re("(a+b)*ab(a+b)*") },
      { label: "starts with aba", answer: re("aba(a+b)*") },
      { label: "ends with aba", answer: re("(a+b)*aba") },
      { label: "contains abba", answer: re("(a+b)*abba(a+b)*") },
      { label: "prefix without aa", answer: re("(b+ab)*aba(a+b)*") },
      { label: "subsequence a..b..a", answer: re("(a+b)*a(a+b)*b(a+b)*a(a+b)*") },
    ],
  },
  {
    id: "04",
    title: "Starts with a and ends with b",
    alphabet: AB,
    inLanguage: (w) => w.startsWith("a") && w.endsWith("b"),
    reference: re("a(a+b)*b"),
    correct: [{ label: "DFA with dead state", answer: dfa("s A B d", "B", "s a A; s b d; A a A; A b B; B a A; B b B; d a d; d b d") }],
    wrong: [
      { label: "starts with a", answer: re("a(a+b)*") },
      { label: "ends with b", answer: re("(a+b)*b") },
      { label: "ends with ab", answer: re("(a+b)*ab") },
      { label: "misses ab", answer: re("a(a+b)(a+b)*b") },
      { label: "ab*", answer: re("ab*") },
    ],
  },
  {
    id: "05",
    title: "Length divisible by 3",
    alphabet: AB,
    inLanguage: (w) => w.length % 3 === 0,
    reference: re("((a+b)(a+b)(a+b))*"),
    correct: [{ label: "3-cycle DFA", answer: dfa("0 1 2", "0", "0 a 1; 0 b 1; 1 a 2; 1 b 2; 2 a 0; 2 b 0") }],
    wrong: [
      { label: "no empty word", answer: re("((a+b)(a+b)(a+b))((a+b)(a+b)(a+b))*") },
      { label: "even length", answer: re("((a+b)(a+b))*") },
      { label: "(aaa+bbb)*", answer: re("(aaa+bbb)*") },
      { label: "exactly 3", answer: re("(a+b)(a+b)(a+b)") },
      { label: "length 1 mod 3", answer: re("((a+b)(a+b)(a+b))*(a+b)") },
      { label: "DFA accepts state 1", answer: dfa("0 1 2", "1", "0 a 1; 0 b 1; 1 a 2; 1 b 2; 2 a 0; 2 b 0") },
    ],
  },
  {
    id: "06",
    title: "No two consecutive a's",
    alphabet: AB,
    inLanguage: (w) => !w.includes("aa"),
    reference: re("(b+ab)*(ε+a)"),
    correct: [{ label: "DFA with dead state", answer: dfa("s0 s1 d", "s0 s1", "s0 a s1; s0 b s0; s1 a d; s1 b s0; d a d; d b d") }],
    wrong: [
      { label: "cannot end in a", answer: re("(b+ab)*") },
      { label: "must end in a", answer: re("(b+ab)*a") },
      { label: "everything", answer: re("(a+b)*") },
      { label: "b*(ab)*", answer: re("b*(ab)*") },
      { label: "(b+ba)*(ε+a)", answer: re("(b+ba)*(ε+a)") },
    ],
  },
  {
    id: "07",
    title: "Exactly two a's",
    alphabet: AB,
    inLanguage: (w) => count(w, "a") === 2,
    reference: re("b*ab*ab*"),
    correct: [{ label: "counting DFA", answer: dfa("0 1 2 d", "2", "0 a 1; 0 b 0; 1 a 2; 1 b 1; 2 a d; 2 b 2; d a d; d b d") }],
    wrong: [
      { label: "must end in a", answer: re("b*ab*a") },
      { label: "at least two", answer: re("(a+b)*a(a+b)*a(a+b)*") },
      { label: "adjacent a's only", answer: re("b*aab*") },
      { label: "exactly three", answer: re("b*ab*ab*ab*") },
      { label: "ab*a", answer: re("ab*a") },
    ],
  },
  {
    id: "08",
    title: "At least two b's",
    alphabet: AB,
    inLanguage: (w) => count(w, "b") >= 2,
    reference: re("(a+b)*b(a+b)*b(a+b)*"),
    correct: [{ label: "a*ba*b(a+b)*", answer: re("a*ba*b(a+b)*") }],
    wrong: [
      { label: "contains bb", answer: re("(a+b)*bb(a+b)*") },
      { label: "at least one", answer: re("(a+b)*b(a+b)*") },
      { label: "exactly two", answer: re("a*ba*ba*") },
      { label: "something between the b's", answer: re("(a+b)*b(a+b)(a+b)*b(a+b)*") },
      { label: "b(a+b)*b", answer: re("b(a+b)*b") },
    ],
  },
  {
    id: "09",
    title: "Binary numbers divisible by 3 (ε counts as 0)",
    alphabet: ["0", "1"],
    inLanguage: (w) => w === "" || parseInt(w, 2) % 3 === 0,
    reference: dfa("r0 r1 r2", "r0", "r0 0 r0; r0 1 r1; r1 0 r2; r1 1 r0; r2 0 r1; r2 1 r2", ["0", "1"]),
    correct: [{ label: "classic regex", answer: re("(0+1(01*0)*1)*", ["0", "1"]) }],
    wrong: [
      { label: "r2 transitions swapped", answer: dfa("r0 r1 r2", "r0", "r0 0 r0; r0 1 r1; r1 0 r2; r1 1 r0; r2 0 r2; r2 1 r1", ["0", "1"]) },
      { label: "accepts remainder 1", answer: dfa("r0 r1 r2", "r1", "r0 0 r0; r0 1 r1; r1 0 r2; r1 1 r0; r2 0 r1; r2 1 r2", ["0", "1"]) },
      { label: "(0+11)*", answer: re("(0+11)*", ["0", "1"]) },
      { label: "(00+11)*", answer: re("(00+11)*", ["0", "1"]) },
      { label: "0*", answer: re("0*", ["0", "1"]) },
      { label: "r0 on 1 goes to r2", answer: dfa("r0 r1 r2", "r0", "r0 0 r0; r0 1 r2; r1 0 r2; r1 1 r0; r2 0 r1; r2 1 r2", ["0", "1"]) },
    ],
  },
  {
    id: "10",
    title: "Odd length",
    alphabet: AB,
    inLanguage: (w) => w.length % 2 === 1,
    reference: re("(a+b)((a+b)(a+b))*"),
    correct: [{ label: "pairs first", answer: re("((a+b)(a+b))*(a+b)") }],
    wrong: [
      { label: "even length", answer: re("((a+b)(a+b))*") },
      { label: "non-empty", answer: re("(a+b)(a+b)*") },
      { label: "starts with a", answer: re("a((a+b)(a+b))*") },
      { label: "length 1 mod 3", answer: re("(a+b)((a+b)(a+b)(a+b))*") },
      { label: "length 1 or 3", answer: re("(a+b)+(a+b)(a+b)(a+b)") },
    ],
  },
  {
    id: "11",
    title: "Every a is immediately followed by b",
    alphabet: AB,
    inLanguage: (w) => [...w].every((c, i) => c !== "a" || w[i + 1] === "b"),
    reference: re("(b+ab)*"),
    correct: [{ label: "b*(abb*)*", answer: re("b*(abb*)*") }],
    wrong: [
      { label: "ends in a", answer: re("(b+ab)*a") },
      { label: "ends in b (no ε)", answer: re("(a+b)*b") },
      { label: "(ab)*", answer: re("(ab)*") },
      { label: "b*(ab)*", answer: re("b*(ab)*") },
      { label: "(b+abb)*", answer: re("(b+abb)*") },
    ],
  },
  {
    id: "12",
    title: "Second-to-last symbol is a",
    alphabet: AB,
    inLanguage: (w) => w.length >= 2 && w[w.length - 2] === "a",
    reference: re("(a+b)*a(a+b)"),
    correct: [{ label: "last-two-symbols DFA", answer: dfa("FF FT TF TT", "TF TT", "FF a FT; FF b FF; FT a TT; FT b TF; TF a FT; TF b FF; TT a TT; TT b TF") }],
    wrong: [
      { label: "last is a", answer: re("(a+b)*a") },
      { label: "ends in ab", answer: re("(a+b)*ab") },
      { label: "first is a", answer: re("a(a+b)*") },
      { label: "third-to-last", answer: re("(a+b)*a(a+b)(a+b)") },
      { label: "ends in aa", answer: re("(a+b)*aa") },
    ],
  },
  {
    id: "13",
    title: "Number of a's is 1 mod 3",
    alphabet: AB,
    inLanguage: (w) => count(w, "a") % 3 === 1,
    reference: re("b*ab*(ab*ab*ab*)*"),
    correct: [{ label: "mod-3 DFA", answer: dfa("m0 m1 m2", "m1", "m0 a m1; m1 a m2; m2 a m0; m0 b m0; m1 b m1; m2 b m2") }],
    wrong: [
      { label: "exactly one", answer: re("b*ab*") },
      { label: "DFA accepts 2 mod 3", answer: dfa("m0 m1 m2", "m2", "m0 a m1; m1 a m2; m2 a m0; m0 b m0; m1 b m1; m2 b m2") },
      { label: "no b's between later a's", answer: re("b*a(aaa)*b*") },
      { label: "ends in a", answer: re("(a+b)*a") },
      { label: "a(b+aaa)*", answer: re("a(b+aaa)*") },
    ],
  },
  {
    id: "14",
    title: "Does not contain bb",
    alphabet: AB,
    inLanguage: (w) => !w.includes("bb"),
    reference: re("(a+ba)*(ε+b)"),
    correct: [{ label: "DFA with dead state", answer: dfa("x y d", "x y", "x a x; x b y; y a x; y b d; d a d; d b d") }],
    wrong: [
      { label: "cannot end in b", answer: re("(a+ba)*") },
      { label: "(a+ab)*", answer: re("(a+ab)*") },
      { label: "a*(ba)*(ε+b)", answer: re("a*(ba)*(ε+b)") },
      { label: "everything", answer: re("(a+b)*") },
      { label: "(ab+ba)*", answer: re("(ab+ba)*") },
    ],
  },
  {
    id: "15",
    title: "Third symbol from the end is b (NFA)",
    alphabet: AB,
    inLanguage: (w) => w.length >= 3 && w[w.length - 3] === "b",
    reference: nfa("p q r s", "s", "p a p; p b p; p b q; q a r; q b r; r a s; r b s"),
    correct: [{ label: "regex", answer: re("(a+b)*b(a+b)(a+b)") }],
    wrong: [
      { label: "NFA: q to r only on a", answer: nfa("p q r s", "s", "p a p; p b p; p b q; q a r; r a s; r b s") },
      { label: "NFA guesses on a", answer: nfa("p q r s", "s", "p a p; p b p; p a q; q a r; q b r; r a s; r b s") },
      { label: "second from the end", answer: re("(a+b)*b(a+b)") },
      { label: "exactly length 3", answer: re("b(a+b)(a+b)") },
      { label: "some b at least 3 from the end", answer: re("(a+b)*b(a+b)*(a+b)(a+b)") },
    ],
  },
  {
    id: "16",
    title: "Non-empty, starts and ends with the same symbol",
    alphabet: AB,
    inLanguage: (w) => w.length > 0 && w[0] === w[w.length - 1],
    reference: re("a+b+a(a+b)*a+b(a+b)*b"),
    correct: [{ label: "DFA", answer: dfa("s A1 A2 B1 B2", "A1 B1", "s a A1; s b B1; A1 a A1; A1 b A2; A2 a A1; A2 b A2; B1 b B1; B1 a B2; B2 b B1; B2 a B2") }],
    wrong: [
      { label: "forgets single letters", answer: re("a(a+b)*a+b(a+b)*b") },
      { label: "everything", answer: re("(a+b)*") },
      { label: "only a…a", answer: re("a(a+b)*a") },
      { label: "includes ε", answer: re("ε+a+b+a(a+b)*a+b(a+b)*b") },
      { label: "different ends", answer: re("a+b+a(a+b)*b+b(a+b)*a") },
    ],
  },
  {
    id: "17",
    title: "Exactly one occurrence of ab",
    alphabet: AB,
    inLanguage: (w) => occurrences(w, "ab") === 1,
    reference: re("b*aa*bb*a*"),
    correct: [{ label: "b*a*abb*a*", answer: re("b*a*abb*a*") }],
    wrong: [
      { label: "missing the a", answer: re("b*a*bb*a*") },
      { label: "at least one", answer: re("(a+b)*ab(a+b)*") },
      { label: "single a before b", answer: re("b*abb*a*") },
      { label: "no trailing a's", answer: re("b*aa*bb*") },
      { label: "only ab", answer: re("ab") },
    ],
  },
  {
    id: "18",
    title: "Even number of a's and odd number of b's",
    alphabet: AB,
    inLanguage: (w) => count(w, "a") % 2 === 0 && count(w, "b") % 2 === 1,
    reference: dfa("EE EO OE OO", "EO", "EE a OE; EE b EO; EO a OO; EO b EE; OE a EE; OE b OO; OO a EO; OO b OE"),
    correct: [{ label: "renamed and reordered DFA", answer: dfa("p s r q", "q", "p b q; q b p; r b s; s b r; p a r; r a p; q a s; s a q") }],
    wrong: [
      { label: "accepts EE", answer: dfa("EE EO OE OO", "EE", "EE a OE; EE b EO; EO a OO; EO b EE; OE a EE; OE b OO; OO a EO; OO b OE") },
      { label: "accepts OO", answer: dfa("EE EO OE OO", "OO", "EE a OE; EE b EO; EO a OO; EO b EE; OE a EE; OE b OO; OO a EO; OO b OE") },
      { label: "b does not flip in OE", answer: dfa("EE EO OE OO", "EO", "EE a OE; EE b EO; EO a OO; EO b EE; OE a EE; OE b OE; OO a EO; OO b OE") },
      { label: "only b's", answer: re("b(bb)*") },
      { label: "just odd b's", answer: dfa("EE EO OE OO", "EO OO", "EE a OE; EE b EO; EO a OO; EO b EE; OE a EE; OE b OO; OO a EO; OO b OE") },
    ],
  },
  {
    id: "19",
    title: "aⁿbⁿ (grammar)",
    alphabet: AB,
    inLanguage: (w) => /^a*b*$/.test(w) && count(w, "a") === count(w, "b"),
    reference: cfg("S -> aSb | ε"),
    correct: [{ label: "two nonterminals", answer: cfg("S -> aTb | ε\nT -> aTb | ε") }],
    wrong: [
      { label: "no ε", answer: cfg("S -> aSb | ab") },
      { label: "a*b*", answer: cfg("S -> aS | Sb | ε") },
      { label: "aⁿb²ⁿ", answer: cfg("S -> aSbb | ε") },
      { label: "extra ba", answer: cfg("S -> aSb | ba | ε") },
      { label: "even n only", answer: cfg("S -> aaSbb | ε") },
    ],
  },
  {
    id: "20",
    title: "Balanced brackets, a = open, b = close (grammar)",
    alphabet: AB,
    inLanguage: (w) => {
      let depth = 0;
      for (const c of w) if ((depth += c === "a" ? 1 : -1) < 0) return false;
      return depth === 0;
    },
    reference: cfg("S -> aSbS | ε"),
    correct: [{ label: "S -> SS | aSb | ε", answer: cfg("S -> SS | aSb | ε") }],
    wrong: [
      { label: "no concatenation", answer: cfg("S -> aSb | ε") },
      { label: "either order", answer: cfg("S -> aSbS | bSaS | ε") },
      { label: "anything", answer: cfg("S -> aS | bS | ε") },
      { label: "no ε", answer: cfg("S -> aSb | SS | ab") },
      { label: "(ab)*", answer: cfg("S -> abS | ε") },
    ],
  },
];
