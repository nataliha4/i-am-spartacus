const OPTIONS = [
  { value: "morning", icon: "☀️", label: "Mornings" },
  { value: "evening", icon: "🌒", label: "Evenings" },
  { value: "both", icon: "🌓", label: "Both" },
];

export default function WeighInSwitch({ value, onChange }) {
  return (
    <div
      role="group"
      aria-label="Which weigh-ins to show"
      style={{
        display: "flex",
        gap: "4px",
        background: "#ececec",
        borderRadius: "10px",
        padding: "3px",
      }}
    >
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.label}
          title={option.label}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          style={{
            width: "40px",
            height: "34px",
            border: 0,
            padding: 0,
            borderRadius: "8px",
            background: value === option.value ? "#333" : "transparent",
            fontSize: "17px",
            cursor: "pointer",
          }}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}
