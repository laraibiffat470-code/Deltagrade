# Evaluation 1: deliberately wrong submissions

- Exercises: 20; references matching their definition: 20/20
- Wrong submissions caught: 105/105
- Counterexamples genuine: 105/105; proven shortest (shortlex-first): 105/105
- Correct alternative answers accepted: 21/21
- Words checked by brute force for the shortest-counterexample proofs: 778

Proof method: for each counterexample w, an independent membership check (JavaScript RegExp for regexes, direct
state simulation for DFAs/NFAs, the exercise's own definition for the reference) confirms the answer is wrong on w
and right on every word that comes before w in shortlex order. Grammar answers use the grader's bounded generator
(length ≤ 8) for membership.

| # | Exercise | Wrong answer | Caught | Counterexample | Genuine | Shortest |
|---|---|---|---|---|---|---|
| 01 | Even number of a's | forgot b's: (aa)* | yes | `b` | yes | yes |
| 01 | Even number of a's | no trailing b's: b*(ab*a)* | yes | `aab` | yes | yes |
| 01 | Even number of a's | DFA accepts the odd state | yes | `ε` | yes | yes |
| 01 | Even number of a's | DFA: b in O goes to E | yes | `ab` | yes | yes |
| 01 | Even number of a's | everything: (a+b)* | yes | `a` | yes | yes |
| 01 | Even number of a's | only b's: b* | yes | `aa` | yes | yes |
| 02 | Ends in abb | ends in ab | yes | `ab` | yes | yes |
| 02 | Ends in abb | contains abb | yes | `abba` | yes | yes |
| 02 | Ends in abb | a*b*abb | yes | `baabb` | yes | yes |
| 02 | Ends in abb | DFA restarts after 'aba' | yes | `ababb` | yes | yes |
| 02 | Ends in abb | only abb | yes | `aabb` | yes | yes |
| 02 | Ends in abb | needs a symbol before abb | yes | `abb` | yes | yes |
| 03 | Contains aba | contains ab | yes | `ab` | yes | yes |
| 03 | Contains aba | starts with aba | yes | `aaba` | yes | yes |
| 03 | Contains aba | ends with aba | yes | `abaa` | yes | yes |
| 03 | Contains aba | contains abba | yes | `aba` | yes | yes |
| 03 | Contains aba | prefix without aa | yes | `aaba` | yes | yes |
| 03 | Contains aba | subsequence a..b..a | yes | `abba` | yes | yes |
| 04 | Starts with a and ends with b | starts with a | yes | `a` | yes | yes |
| 04 | Starts with a and ends with b | ends with b | yes | `b` | yes | yes |
| 04 | Starts with a and ends with b | ends with ab | yes | `abb` | yes | yes |
| 04 | Starts with a and ends with b | misses ab | yes | `ab` | yes | yes |
| 04 | Starts with a and ends with b | ab* | yes | `a` | yes | yes |
| 05 | Length divisible by 3 | no empty word | yes | `ε` | yes | yes |
| 05 | Length divisible by 3 | even length | yes | `aa` | yes | yes |
| 05 | Length divisible by 3 | (aaa+bbb)* | yes | `aab` | yes | yes |
| 05 | Length divisible by 3 | exactly 3 | yes | `ε` | yes | yes |
| 05 | Length divisible by 3 | length 1 mod 3 | yes | `ε` | yes | yes |
| 05 | Length divisible by 3 | DFA accepts state 1 | yes | `ε` | yes | yes |
| 06 | No two consecutive a's | cannot end in a | yes | `a` | yes | yes |
| 06 | No two consecutive a's | must end in a | yes | `ε` | yes | yes |
| 06 | No two consecutive a's | everything | yes | `aa` | yes | yes |
| 06 | No two consecutive a's | b*(ab)* | yes | `a` | yes | yes |
| 06 | No two consecutive a's | (b+ba)*(ε+a) | yes | `ab` | yes | yes |
| 07 | Exactly two a's | must end in a | yes | `aab` | yes | yes |
| 07 | Exactly two a's | at least two | yes | `aaa` | yes | yes |
| 07 | Exactly two a's | adjacent a's only | yes | `aba` | yes | yes |
| 07 | Exactly two a's | exactly three | yes | `aa` | yes | yes |
| 07 | Exactly two a's | ab*a | yes | `aab` | yes | yes |
| 08 | At least two b's | contains bb | yes | `bab` | yes | yes |
| 08 | At least two b's | at least one | yes | `b` | yes | yes |
| 08 | At least two b's | exactly two | yes | `bbb` | yes | yes |
| 08 | At least two b's | something between the b's | yes | `bb` | yes | yes |
| 08 | At least two b's | b(a+b)*b | yes | `abb` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | r2 transitions swapped | yes | `1001` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | accepts remainder 1 | yes | `ε` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | (0+11)* | yes | `1001` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | (00+11)* | yes | `0` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | 0* | yes | `11` | yes | yes |
| 09 | Binary numbers divisible by 3 (ε counts as 0) | r0 on 1 goes to r2 | yes | `11` | yes | yes |
| 10 | Odd length | even length | yes | `ε` | yes | yes |
| 10 | Odd length | non-empty | yes | `aa` | yes | yes |
| 10 | Odd length | starts with a | yes | `b` | yes | yes |
| 10 | Odd length | length 1 mod 3 | yes | `aaa` | yes | yes |
| 10 | Odd length | length 1 or 3 | yes | `aaaaa` | yes | yes |
| 11 | Every a is immediately followed by b | ends in a | yes | `ε` | yes | yes |
| 11 | Every a is immediately followed by b | ends in b (no ε) | yes | `ε` | yes | yes |
| 11 | Every a is immediately followed by b | (ab)* | yes | `b` | yes | yes |
| 11 | Every a is immediately followed by b | b*(ab)* | yes | `abb` | yes | yes |
| 11 | Every a is immediately followed by b | (b+abb)* | yes | `ab` | yes | yes |
| 12 | Second-to-last symbol is a | last is a | yes | `a` | yes | yes |
| 12 | Second-to-last symbol is a | ends in ab | yes | `aa` | yes | yes |
| 12 | Second-to-last symbol is a | first is a | yes | `a` | yes | yes |
| 12 | Second-to-last symbol is a | third-to-last | yes | `aa` | yes | yes |
| 12 | Second-to-last symbol is a | ends in aa | yes | `ab` | yes | yes |
| 13 | Number of a's is 1 mod 3 | exactly one | yes | `aaaa` | yes | yes |
| 13 | Number of a's is 1 mod 3 | DFA accepts 2 mod 3 | yes | `a` | yes | yes |
| 13 | Number of a's is 1 mod 3 | no b's between later a's | yes | `aaaba` | yes | yes |
| 13 | Number of a's is 1 mod 3 | ends in a | yes | `aa` | yes | yes |
| 13 | Number of a's is 1 mod 3 | a(b+aaa)* | yes | `ba` | yes | yes |
| 14 | Does not contain bb | cannot end in b | yes | `b` | yes | yes |
| 14 | Does not contain bb | (a+ab)* | yes | `b` | yes | yes |
| 14 | Does not contain bb | a*(ba)*(ε+b) | yes | `baa` | yes | yes |
| 14 | Does not contain bb | everything | yes | `bb` | yes | yes |
| 14 | Does not contain bb | (ab+ba)* | yes | `a` | yes | yes |
| 15 | Third symbol from the end is b (NFA) | NFA: q to r only on a | yes | `bba` | yes | yes |
| 15 | Third symbol from the end is b (NFA) | NFA guesses on a | yes | `aaa` | yes | yes |
| 15 | Third symbol from the end is b (NFA) | second from the end | yes | `ba` | yes | yes |
| 15 | Third symbol from the end is b (NFA) | exactly length 3 | yes | `abaa` | yes | yes |
| 15 | Third symbol from the end is b (NFA) | some b at least 3 from the end | yes | `baaa` | yes | yes |
| 16 | Non-empty, starts and ends with the same symbol | forgets single letters | yes | `a` | yes | yes |
| 16 | Non-empty, starts and ends with the same symbol | everything | yes | `ε` | yes | yes |
| 16 | Non-empty, starts and ends with the same symbol | only a…a | yes | `a` | yes | yes |
| 16 | Non-empty, starts and ends with the same symbol | includes ε | yes | `ε` | yes | yes |
| 16 | Non-empty, starts and ends with the same symbol | different ends | yes | `aa` | yes | yes |
| 17 | Exactly one occurrence of ab | missing the a | yes | `b` | yes | yes |
| 17 | Exactly one occurrence of ab | at least one | yes | `abab` | yes | yes |
| 17 | Exactly one occurrence of ab | single a before b | yes | `aab` | yes | yes |
| 17 | Exactly one occurrence of ab | no trailing a's | yes | `aba` | yes | yes |
| 17 | Exactly one occurrence of ab | only ab | yes | `aab` | yes | yes |
| 18 | Even number of a's and odd number of b's | accepts EE | yes | `ε` | yes | yes |
| 18 | Even number of a's and odd number of b's | accepts OO | yes | `b` | yes | yes |
| 18 | Even number of a's and odd number of b's | b does not flip in OE | yes | `aba` | yes | yes |
| 18 | Even number of a's and odd number of b's | only b's | yes | `aab` | yes | yes |
| 18 | Even number of a's and odd number of b's | just odd b's | yes | `ab` | yes | yes |
| 19 | aⁿbⁿ (grammar) | no ε | yes | `ε` | yes | yes |
| 19 | aⁿbⁿ (grammar) | a*b* | yes | `a` | yes | yes |
| 19 | aⁿbⁿ (grammar) | aⁿb²ⁿ | yes | `ab` | yes | yes |
| 19 | aⁿbⁿ (grammar) | extra ba | yes | `ba` | yes | yes |
| 19 | aⁿbⁿ (grammar) | even n only | yes | `ab` | yes | yes |
| 20 | Balanced brackets, a = open, b = close (grammar) | no concatenation | yes | `abab` | yes | yes |
| 20 | Balanced brackets, a = open, b = close (grammar) | either order | yes | `ba` | yes | yes |
| 20 | Balanced brackets, a = open, b = close (grammar) | anything | yes | `a` | yes | yes |
| 20 | Balanced brackets, a = open, b = close (grammar) | no ε | yes | `ε` | yes | yes |
| 20 | Balanced brackets, a = open, b = close (grammar) | (ab)* | yes | `aabb` | yes | yes |
