"use client";

/**
 * A coach line that fades in word by word. Short lines only: it is speech, so
 * the rhythm reads naturally, and the words are already there for a screen
 * reader.
 */
export default function Words({ text, step = 55 }: { text: string; step?: number }) {
  return (
    <span className="words">
      {text.split(" ").map((word, i) => (
        <span key={`${word}-${i}`} className="word" style={{ animationDelay: `${i * step}ms` }}>
          {word}
          {i < text.split(" ").length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}
