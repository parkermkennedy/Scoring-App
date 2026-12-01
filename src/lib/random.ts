export const randomInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

export const rollDie = () => randomInt(1, 6);

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Card = { rank: string; suit: Suit };

export const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const RANK_NAME: Record<string, string> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export const isRed = (card: Card) => card.suit === 'hearts' || card.suit === 'diamonds';
export const cardName = (card: Card) => `${RANK_NAME[card.rank] ?? card.rank} of ${card.suit}`;

/** A freshly shuffled 52-card deck (Fisher-Yates). */
export function shuffledDeck(): Card[] {
  const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
