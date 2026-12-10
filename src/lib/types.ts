/** `color` is an index into the avatar palette, given out in turn so players at a table look distinct. */
export type Player = { id: string; name: string; color?: number };

export type GameKind = 'wizard' | 'hearts' | 'cribbage' | 'gin' | 'spades' | 'euchre' | 'custom';
export type BuiltInKind = Exclude<GameKind, 'custom'>;

export type WizardRules = {
  /** Points for an exact bid, before the per-trick bonus. */
  exactBase: number;
  perTrick: number;
  /** Points lost per trick over or under the bid. */
  missPerTrick: number;
  /** House rule: the bids may not add up to the number of tricks available. */
  noEvenBids: boolean;
};

export type HeartsRules = {
  /** Default "play to" score for new games. */
  target: number;
  /** 'add' gives everyone else 26; 'subtract' takes 26 off the shooter. */
  moon: 'add' | 'subtract';
  /** The jack of diamonds takes 10 off whoever wins it. */
  jackOfDiamonds: boolean;
  /** Landing exactly on the target drops the player back to half of it. */
  resetOnExact: boolean;
};

export type CribbageRules = { target: number };

export type GinRules = {
  target: number;
  /** Most deadwood a player may knock with. */
  knockLimit: number;
  ginBonus: number;
  bigGinBonus: number;
  allowBigGin: boolean;
  undercutBonus: number;
  /** Points per hand won, added when the game ends. */
  boxBonus: number;
  gameBonus: number;
  /** A shutout doubles the game bonus. */
  shutoutDoubles: boolean;
};

export type SpadesRules = {
  target: number;
  /** Points won or lost on a nil bid. */
  nilBonus: number;
  allowBlindNil: boolean;
  blindNilBonus: number;
  /** Overtricks ("bags") a team can collect before the penalty lands. */
  bagLimit: number;
  bagPenalty: number;
};

export type EuchreRules = {
  target: number;
  /** Makers take all five tricks. */
  marchPoints: number;
  /** A lone maker takes all five tricks. */
  lonerPoints: number;
  /** Defenders' points when the makers take fewer than three tricks. */
  euchrePoints: number;
};

export type HouseRules = {
  wizard: WizardRules;
  hearts: HeartsRules;
  cribbage: CribbageRules;
  gin: GinRules;
  spades: SpadesRules;
  euchre: EuchreRules;
};

export type EndCondition =
  | { type: 'target'; value: number }
  | { type: 'rounds'; value: number }
  | { type: 'open' };

export type CustomRules = {
  highWins: boolean;
  end: EndCondition;
  quickAdds: number[];
  /** Whether games from this template show and rotate a dealer. Missing means yes. */
  trackDealer?: boolean;
  /** A reminder shown for each round in turn, e.g. "5 cards · 5s wild". */
  roundLabels?: string[];
};

export type GameDef = {
  id: string;
  name: string;
  kind: GameKind;
  builtIn: boolean;
  minPlayers: number;
  maxPlayers: number;
  blurb: string;
  /** For preloaded round-total games: how to count a round, shown with the scoring summary. */
  notes?: string[];
  /** Mark and colour for the catalog, when the game should not use its kind's default. */
  look?: { glyph: string; color: string };
  custom?: CustomRules;
};

export type WizardRound = { bids: number[]; tricks: number[] | null };
/** `rules` is a snapshot taken when the game started; games saved before house rules existed have none. */
export type WizardState = { kind: 'wizard'; rounds: WizardRound[]; rules?: WizardRules };

/** Each round stores the points each player actually took (before any moon adjustment). */
export type HeartsState = {
  kind: 'hearts';
  target: number;
  rounds: number[][];
  /** Who took the jack of diamonds each round, when that rule is on. Lines up with `rounds`. */
  jacks?: (number | null)[];
  rules?: HeartsRules;
};

export type Peg = { player: number; points: number };
/** `dealer` counts how many times the deal has been passed on, since cribbage has no rounds to count. */
export type CribbageState = { kind: 'cribbage'; target: number; dealer: number; pegs: Peg[] };

export type GinHandType = 'knock' | 'gin' | 'bigGin';
export type GinHand = {
  knocker: number;
  type: GinHandType;
  knockerDeadwood: number;
  opponentDeadwood: number;
};
export type GinState = { kind: 'gin'; target: number; hands: GinHand[]; rules?: GinRules };

/** `bids` of 0 are nil bids; `blind` marks which of those were made blind. */
export type SpadesRound = { bids: number[]; blind: boolean[]; tricks: number[] | null };
export type SpadesState = { kind: 'spades'; target: number; rounds: SpadesRound[]; rules?: SpadesRules };

/** `makers` is the team (0 or 1) that called trump; `tricks` is how many of the five they took. */
export type EuchreHand = { makers: number; alone: boolean; tricks: number };
export type EuchreState = { kind: 'euchre'; target: number; hands: EuchreHand[]; rules?: EuchreRules };

export type CustomState = { kind: 'custom'; rules: CustomRules; rounds: number[][] };

export type GameState = WizardState | HeartsState | CribbageState | GinState | SpadesState | EuchreState | CustomState;

export type Session = {
  id: string;
  gameId: string;
  /** Snapshot of who is playing, in seat order. */
  players: Player[];
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
  endedManually: boolean;
  /**
   * Dealer tracking, or null when the game has no dealer. The deal starts at seat `first` and
   * moves one seat per round; `adjust` is the correction applied when the user marks a dealer by hand.
   */
  dealer: { first: number; adjust: number } | null;
  state: GameState;
};

export type ThemeChoice = 'system' | 'light' | 'dark';

/** How big the app's text is drawn, on top of the phone's own text size. */
export type TextSize = 'standard' | 'large' | 'larger';

export type Settings = {
  theme: ThemeChoice;
  /** Stop the phone dimming or locking while a game is open. */
  keepAwake: boolean;
  /** Vibration feedback. */
  haptics: boolean;
  /** Confetti, count-ups, tumbling dice and other motion. */
  animations: boolean;
  /** How the home screen lays out the games. */
  homeView: 'tiles' | 'list';
  textSize: TextSize;
};

export type Data = {
  players: Player[];
  templates: GameDef[];
  sessions: Session[];
  /** The user's changes to the built-in games' rules. Anything missing uses the standard rule. */
  houseRules?: Partial<HouseRules>;
  /** The user's changes to the preloaded round-total games (Five Crowns and the like), by game id. */
  presetRules?: Record<string, CustomRules>;
  /** The user's order for the home screen's games, by game id. Games not listed yet follow at the end. */
  gameOrder?: string[];
  /** App preferences. Anything missing uses its default. */
  settings?: Partial<Settings>;
};
