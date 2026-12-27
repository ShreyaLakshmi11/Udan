"use client";

/**
 * The bottom bar: five tabs, nothing else. Workouts is where the session starts;
 * Plan is the week; Diet is what to eat around it; Progress is what she has
 * done; Profile is her setup.
 */
export type Tab = "workouts" | "plan" | "diet" | "progress" | "profile";

function WorkoutsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="1.6" y="9.4" width="2.2" height="5.2" rx="1.1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="4.6" y="7.6" width="2.8" height="8.8" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7.4 12h9.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="16.6" y="7.6" width="2.8" height="8.8" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="20.2" y="9.4" width="2.2" height="5.2" rx="1.1" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function PlanIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4.6" width="18" height="16.4" rx="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 9.4h18M8 3v3.4M16 3v3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7.4 13h3M13.6 13h3M7.4 17h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ProgressIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.4 20h17.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6 20v-5.2M11 20V9.4M16 20v-8M21 20V5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function DietIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.4 10.6h15.2a7.6 7.6 0 0 1-15.2 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M2.8 19.4h18.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M8.6 7.2c0-1.2 1-1.6 1-2.8M12.4 7.2c0-1.6 1.2-2 1.2-3.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.4" r="3.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.8 20.4c.9-3.5 3.7-5.4 7.2-5.4s6.3 1.9 7.2 5.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const TABS: { id: Tab; label: string; icon: () => React.ReactElement }[] = [
  { id: "workouts", label: "Workouts", icon: WorkoutsIcon },
  { id: "plan", label: "Plan", icon: PlanIcon },
  { id: "diet", label: "Diet", icon: DietIcon },
  { id: "progress", label: "Progress", icon: ProgressIcon },
  { id: "profile", label: "Profile", icon: ProfileIcon },
];

export default function TabBar({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="Sections">
      {TABS.map((t) => {
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-current={value === t.id ? "page" : undefined}
          >
            <Icon />
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
