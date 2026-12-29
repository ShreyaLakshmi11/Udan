"use client";

/**
 * The evening reminder, as a card that comes up over whatever tab she is on.
 *
 * It is deliberately a pop-up and not a banner: the point is to interrupt a
 * scroll and put one obvious thing in front of her, with three ways out that
 * are all one tap. "Later" moves it half an hour; "Not today" ends it until
 * tomorrow, which is also what the first tab's nudge does.
 */
export default function ReminderPopup({
  open,
  name,
  title,
  left,
  canEnable,
  onStart,
  onLater,
  onDismiss,
  onEnable,
}: {
  open: boolean;
  name: string;
  /** Today's focus: "Pull", "Legs", "Full body". */
  title: string;
  /** Sets still to do today. */
  left: number;
  /** True when the phone could still be asked for notification permission. */
  canEnable: boolean;
  onStart: () => void;
  onLater: () => void;
  onDismiss: () => void;
  onEnable: () => void;
}) {
  if (!open) return null;

  const who = name.trim() ? `${name.trim()}, ` : "";
  const what = title ? `${left} ${left === 1 ? "set" : "sets"} of ${title} are still on today.` : "Today's session is still open.";

  return (
    <div className="reminder-scrim" role="dialog" aria-modal="true" aria-label="Training reminder">
      <div className="reminder">
        <p className="reminder-kicker">Udan · reminder</p>
        <h2 className="reminder-title">{who}time to train</h2>
        <p className="reminder-body">{what} Ten minutes counts.</p>

        <button type="button" className="btn btn-primary reminder-main" onClick={onStart}>
          Start training
        </button>
        <div className="reminder-row">
          <button type="button" className="btn btn-secondary" onClick={onLater}>
            Later
          </button>
          <button type="button" className="btn btn-ghost" onClick={onDismiss}>
            Not today
          </button>
        </div>

        {canEnable && (
          <button type="button" className="link-btn reminder-enable" onClick={onEnable}>
            Turn on phone notifications
          </button>
        )}
      </div>
    </div>
  );
}
