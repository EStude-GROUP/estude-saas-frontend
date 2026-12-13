// Keep difficult cards in the session, with a bounded number of repetitions.
export function advanceFlashcardQueue<T extends { id: string }>(cards: T[], attempts: Record<string, number>, rating: 1 | 2 | 3 | 4) {
  const current = cards[0];
  const count = (attempts[current.id] ?? 0) + 1;
  const nextAttempts = { ...attempts, [current.id]: count };
  const remaining = cards.slice(1);
  const repeat = rating <= 2 && count < 3;
  if (repeat) remaining.splice(Math.min(rating === 1 ? 2 : 5, remaining.length), 0, current);
  return { cards: remaining, attempts: nextAttempts, completed: !repeat };
}
