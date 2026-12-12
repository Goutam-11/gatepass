import { useEffect, useState } from "react";

export type TypewriterProps = {
  /** Words to cycle through, in order. A single word renders statically. */
  words: readonly string[];
  /** ms per typed character. */
  typeMs?: number;
  /** ms per deleted character. */
  deleteMs?: number;
  /** ms a complete word is held. */
  holdMs?: number;
  /** Extra class for the inline slot (the hero paints it in script ink). */
  className?: string;
};

const TYPE_MS = 70;
const DELETE_MS = 40;
const HOLD_MS = 1800;

/**
 * Types one word at a time: type, hold, delete, next. It is pure decoration —
 * the slot is aria-hidden and the caller must supply the stable accessible
 * name — so the rotation never announces itself or steals focus. One word (or
 * `prefers-reduced-motion`) renders the first word and starts no timers.
 */
export function Typewriter({
  words,
  typeMs = TYPE_MS,
  deleteMs = DELETE_MS,
  holdMs = HOLD_MS,
  className,
}: TypewriterProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"typing" | "deleting">("typing");

  const animate = !reduced && words.length > 1;
  const wordsKey = words.join("\u0001");
  const word = words.length === 0 ? "" : (words[index % words.length] ?? "");

  useEffect(() => {
    if (!animate) {
      return;
    }

    let delay: number;
    let step: () => void;

    if (phase === "typing") {
      if (text.length < word.length) {
        delay = typeMs;
        step = () => setText(word.slice(0, text.length + 1));
      } else {
        delay = holdMs;
        step = () => setPhase("deleting");
      }
    } else if (text.length > 0) {
      delay = deleteMs;
      step = () => setText(word.slice(0, text.length - 1));
    } else {
      delay = typeMs;
      step = () => {
        setIndex((current) => (current + 1) % words.length);
        setPhase("typing");
      };
    }

    const timer = setTimeout(step, delay);
    return () => clearTimeout(timer);
  }, [
    animate,
    text,
    phase,
    index,
    word,
    wordsKey,
    words.length,
    typeMs,
    deleteMs,
    holdMs,
  ]);

  return (
    <span data-testid="typewriter" aria-hidden="true" className={className}>
      {animate ? text : (words[0] ?? "")}
    </span>
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
