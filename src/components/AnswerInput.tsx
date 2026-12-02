"use client";

import { AutomatonEditor } from "../editor/AutomatonEditor";
import type { Answer } from "../lib/answer";

type Props = {
  type: string;
  alphabet: readonly string[];
  answer: Answer;
  onChange: (answer: Answer) => void;
};

/** The right input for an answer type: the drawing editor, a regex field, or grammar rules. */
export function AnswerInput({ type, alphabet, answer, onChange }: Props) {
  const set = (patch: Partial<Answer>) => onChange({ ...answer, ...patch });
  const insert = (s: string) => set(type === "cfg" ? { productions: answer.productions + s } : { regex: answer.regex + s });

  if (type === "dfa" || type === "nfa") {
    const draft = { ...answer.draft, alphabet, type: type as "dfa" | "nfa" };
    return <AutomatonEditor draft={draft} onChange={(d) => set({ draft: d })} />;
  }
  return (
    <div className="stack">
      {type === "regex" ? (
        <label>
          <span>
            Regular expression — union <code>+</code> or <code>|</code>, star <code>*</code>, <code>ε</code>, <code>∅</code>
          </span>
          <input className="mono" value={answer.regex} onChange={(e) => set({ regex: e.target.value })} placeholder="(a+b)*abb" />
        </label>
      ) : (
        <>
          <label>
            Start symbol
            <input className="mono short" value={answer.cfgStart} onChange={(e) => set({ cfgStart: e.target.value })} maxLength={1} />
          </label>
          <label>
            <span>
              Productions — one per line, e.g. <code>S -&gt; aSb | ε</code>. Nonterminals are single characters not in the alphabet.
            </span>
            <textarea rows={8} value={answer.productions} onChange={(e) => set({ productions: e.target.value })} placeholder={"S -> aSb | ε"} />
          </label>
        </>
      )}
      <div className="row">
        {["ε", "∅"].map((s) => (
          <button key={s} type="button" aria-label={`Insert ${s}`} onClick={() => insert(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
