export type Shift = {
  date: string;
  label: string;
  hours: number;
  pay: number;
  color: string;
  note: string;
};

export type Me = { id: string; name: string; picture: string | null; is_admin: boolean; position_code: string | null; profession_code: string | null; start_date: string | null; workplace: string | null; picture_custom: boolean };
export type WorkEntry = { id: string; org: string; role: string; start_date: string; end_date: string | null };
export type Profession = { code: string; name: string; grp: string; pay_position: string; sort: number };

export type PayPosition = { code: string; name: string; sort: number };
export type PayRate = { position_code: string; shift: string; pay: number; per_hours: number; note: string };

export type Message = { id: string; body: string; reply: string | null; created_at: string; replied_at: string | null };
export type AdminMessage = Message & { user_id: string; name: string; picture: string | null };

export type HoroProfile = { birth_date: string; birth_time: string | null; share_with_groups: boolean };
export type GroupHoro = { id: string; name: string; picture: string | null; birth_date: string };

export type Group = { id: string; name: string; invite_code: string; is_owner: boolean; member_count: number };

export type GroupMemberDay = {
  id: string;
  name: string;
  picture: string | null;
  label: string | null;
  color: string | null;
  hours: number | null;
};

/** Daily check-in streak, as returned by my_streak() / check_in(). `today` is the SERVER's Thai date. */
export type StreakState = {
  today: string;
  checked_today: boolean;
  current: number;
  best: number;
  total: number;
  recent: string[];
  newly?: boolean;
  milestone?: number | null;
};

/** Mage Quest (skill-card battles), as returned by game_state() / game_start() / game_finish() / game_pick() / game_upgrade(). */
export type GameEnergy = { allowance: number; used: number; left: number; bonus: boolean; tarot?: boolean; admin?: boolean };
export type GameResult = {
  win: boolean; outcome: string; stars: 0 | 1 | 2 | 3; score: number; coins: number; hp: number; maxhp: number; turns: number;
  stage: number; class: string; new_best: boolean; first_clear: boolean; reward: string[]; run_id: string;
};
export type GameReward = { run_id: string; class: string; stage: number; offer: string[] };
export type GameState = {
  today: string;
  energy: GameEnergy;
  profile: { total_score: number; cleared: number; runs: number; best_run: number; stars: number; coins: number };
  stages: { stage: number; stars: number; best: number }[];
  classes: { class: string; xp: number; runs: number; clears: number }[];
  cards: Record<string, number>; // card level overrides (missing = Lv.1)
  owned: string[]; // unlocked extra cards
  reward: GameReward | null; // a won fight whose reward card is still unclaimed
  result?: GameResult;
};
export type GameRun = { run_id: string; class: string; stage: number; seed: number; state: GameState };

export type IncomeMonth = { month: string; shifts: number; hours: number; pay: number };

export const PRESETS: Pick<Shift, "label" | "hours" | "color">[] = [
  { label: "เช้า", hours: 8, color: "#f5b82e" },
  { label: "บ่าย", hours: 8, color: "#e8603c" },
  { label: "ดึก", hours: 8, color: "#2b3a67" },
  { label: "OT", hours: 4, color: "#1f9d8a" },
  { label: "หยุด", hours: 0, color: "#c5cdc9" },
];
