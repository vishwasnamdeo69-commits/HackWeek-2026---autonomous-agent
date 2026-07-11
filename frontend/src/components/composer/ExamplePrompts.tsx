export const EXAMPLE_PROMPTS = [
  "Compare iPhone 15 prices on Amazon and Flipkart",
  "Search GitHub for browser automation repositories",
  "Search weather in Delhi",
  "Fill a demo contact form",
  "Search best gaming laptop under ₹80,000",
];

export function ExamplePrompts({ onSelect }: { onSelect: (prompt: string) => void }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {EXAMPLE_PROMPTS.map((prompt) => (
        <button key={prompt} type="button" onClick={() => onSelect(prompt)} className="chip">
          {prompt}
        </button>
      ))}
    </div>
  );
}
