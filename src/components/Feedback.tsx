import type { SubmitOutcome } from "../lib/api";

export function Feedback({ outcome }: { outcome: SubmitOutcome }) {
  const tone = outcome.result?.correct ? "good" : outcome.saved ? "warn" : "bad";
  return (
    <section className={`feedback ${tone}`} aria-live="polite">
      <h3>{outcome.result?.correct ? "Correct!" : outcome.saved ? "Not quite" : "Could not grade this answer"}</h3>
      <ul>
        {outcome.feedback.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
