/**
 * Generic side marker component for player strips.
 * Shows only generic White/Black side markers — never Pokemon avatars or player images.
 * Works in both classic and pokemon displays with no Pokemon artwork.
 */
export function PlayerStrip({
  color,
}: {
  color: "w" | "b";
}): JSX.Element {
  const sideLabel = color === "w" ? "White" : "Black";
  const bgColor = color === "w" ? "bg-zinc-100" : "bg-black";
  const textColor = color === "w" ? "text-black" : "text-white";

  return (
    <div className={`flex items-center gap-3 px-4 py-2 rounded-md ${bgColor}`}>
      {/* Side marker — generic only, no Pokemon art */}
      <span
        className={`w-6 h-6 flex items-center justify-center text-xs font-bold rounded border ${
          color === "w"
            ? "border-zinc-300 bg-white text-black"
            : "border-zinc-600 bg-black text-white"
        }`}
        data-side={color}
        aria-label={`Side: ${sideLabel}`}
      >
        {color.toUpperCase()}
      </span>
      <span className={`text-sm font-medium ${textColor}`}>
        {sideLabel}
      </span>
    </div>
  );
}
