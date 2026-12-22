"use client";
import { supabase, ensureSession } from "./supabase";
import { shiftMonth } from "./dates";
import type {
  AdminMessage, Group, GroupHoro, GroupMemberDay, HoroProfile, IncomeMonth, Me, Message, PayPosition, PayRate, Profession, Shift, StreakState, WorkEntry, GameRun, GameState,
} from "./types";

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

export type ShiftFields = Omit<Shift, "date">;

export async function getMe(): Promise<Me> {
  const uid = await ensureSession();
  const sb = supabase();
  const full = await sb.from("profiles").select("id,name,picture,is_admin,position_code,profession_code,start_date,workplace,picture_custom").eq("id", uid).single();
  if (!full.error) return full.data as Me;
  // Migration 20261111000000 not applied yet: fall back so the app still opens.
  const basic = await sb.from("profiles").select("id,name,picture").eq("id", uid).single();
  fail(basic.error);
  return { ...(basic.data as { id: string; name: string; picture: string | null }), is_admin: false, position_code: null, profession_code: null, start_date: null, workplace: null, picture_custom: false };
}

export async function listShifts(month: string): Promise<Shift[]> {
  await ensureSession();
  const [y, m] = month.split("-").map(Number);
  const [ny, nm] = shiftMonth(y, m, 1);
  const next = `${ny}-${String(nm).padStart(2, "0")}-01`;
  const { data, error } = await supabase()
    .from("shifts")
    .select("date,label,hours,pay,color,note")
    .gte("date", `${month}-01`)
    .lt("date", next)
    .order("date");
  fail(error);
  return (data ?? []) as Shift[];
}

export async function saveShifts(dates: string[], f: ShiftFields): Promise<void> {
  const uid = await ensureSession();
  const rows = dates.map((date) => ({ user_id: uid, date, ...f }));
  const { error } = await supabase().from("shifts").upsert(rows, { onConflict: "user_id,date" });
  fail(error);
}

export async function deleteShifts(dates: string[]): Promise<void> {
  await ensureSession();
  const { error } = await supabase().from("shifts").delete().in("date", dates);
  fail(error);
}

export async function getIncome(year: number): Promise<IncomeMonth[]> {
  await ensureSession();
  const { data, error } = await supabase().rpc("income_year", { p_year: year });
  fail(error);
  return (data ?? []) as IncomeMonth[];
}

export async function listGroups(): Promise<Group[]> {
  await ensureSession();
  const { data, error } = await supabase().rpc("my_groups");
  fail(error);
  return (data ?? []) as Group[];
}

export async function createGroup(name: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("create_group", { p_name: name });
  fail(error);
}

export async function joinGroup(code: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("join_group", { p_code: code });
  fail(error);
}

export async function leaveGroup(id: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("leave_group", { p_id: id });
  fail(error);
}

export type GroupDetailData = {
  group: { id: string; name: string; invite_code: string; is_owner: boolean };
  members: GroupMemberDay[];
};

export async function getGroupDay(id: string, date: string): Promise<GroupDetailData> {
  const uid = await ensureSession();
  const sb = supabase();
  const [g, d] = await Promise.all([
    sb.from("groups").select("id,name,invite_code,owner_id").eq("id", id).single(),
    sb.rpc("group_day", { p_id: id, p_date: date }),
  ]);
  fail(g.error);
  fail(d.error);
  const row = g.data as { id: string; name: string; invite_code: string; owner_id: string };
  return {
    group: { id: row.id, name: row.name, invite_code: row.invite_code, is_owner: row.owner_id === uid },
    members: (d.data ?? []) as GroupMemberDay[],
  };
}

export async function deleteMyAccount(): Promise<void> {
  const uid = await ensureSession();
  await pruneAvatars(uid).catch(() => {}); // storage objects are not removed by the DB cascade
  const { error } = await supabase().rpc("delete_my_account");
  fail(error);
  await supabase().auth.signOut();
}

// ------------------------------------------------------------------ pay presets
export type PayConfig = { positions: PayPosition[]; rates: PayRate[] };
let payConfigCache: Promise<PayConfig> | null = null;
export function getPayConfig(force = false): Promise<PayConfig> {
  if (!payConfigCache || force) {
    payConfigCache = (async () => {
      await ensureSession();
      const sb = supabase();
      const [p, r] = await Promise.all([
        sb.from("pay_positions").select("code,name,sort").order("sort"),
        sb.from("pay_rates").select("position_code,shift,pay,per_hours,note"),
      ]);
      fail(p.error);
      fail(r.error);
      return { positions: (p.data ?? []) as PayPosition[], rates: (r.data ?? []) as PayRate[] };
    })();
    payConfigCache.catch(() => { payConfigCache = null; });
  }
  return payConfigCache;
}

/** The signed-in user's position and the rate for each shift name. Empty when no position is set. */
export async function getMyPay(): Promise<{ position: PayPosition | null; rates: Record<string, PayRate> }> {
  const [me, cfg] = await Promise.all([getMe(), getPayConfig()]);
  const position = cfg.positions.find((x) => x.code === me.position_code) ?? null;
  const rates: Record<string, PayRate> = {};
  if (position) for (const r of cfg.rates) if (r.position_code === position.code) rates[r.shift] = r;
  return { position, rates };
}

export async function setMyWorkplace(text: string | null): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("set_my_workplace", { p_text: text });
  fail(error);
}

// ------------------------------------------------------------------ work history
export type WorkEntryInput = Omit<WorkEntry, "id">;

export async function listWorkHistory(): Promise<WorkEntry[]> {
  await ensureSession();
  const { data, error } = await supabase().from("work_history").select("id,org,role,start_date,end_date").order("start_date", { ascending: false });
  fail(error);
  return (data ?? []) as WorkEntry[];
}

export async function saveWorkEntry(id: string | null, e: WorkEntryInput): Promise<void> {
  await ensureSession();
  const sb = supabase();
  const { error } = id ? await sb.from("work_history").update(e).eq("id", id) : await sb.from("work_history").insert(e);
  fail(error);
}

export async function deleteWorkEntry(id: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().from("work_history").delete().eq("id", id);
  fail(error);
}

// ------------------------------------------------------------------ avatar
async function pruneAvatars(uid: string, keepName?: string): Promise<void> {
  const bucket = supabase().storage.from("avatars");
  const { data } = await bucket.list(uid, { limit: 100 });
  const old = (data ?? []).filter((f) => f.name !== keepName).map((f) => `${uid}/${f.name}`);
  if (old.length) await bucket.remove(old);
}

/** Uploads an already-resized JPEG, makes it the profile photo and deletes the previous ones. */
export async function uploadAvatar(blob: Blob): Promise<string> {
  const uid = await ensureSession();
  const sb = supabase();
  const name = `${crypto.randomUUID().replace(/-/g, "")}.jpg`;
  const path = `${uid}/${name}`;
  const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  fail(up.error);
  const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const { error } = await sb.rpc("set_my_avatar", { p_url: url });
  if (error) { await sb.storage.from("avatars").remove([path]).catch(() => {}); fail(error); }
  await pruneAvatars(uid, name).catch(() => {});
  return url;
}

/** Back to the LINE profile photo. */
export async function removeAvatar(): Promise<void> {
  const uid = await ensureSession();
  const { error } = await supabase().rpc("set_my_avatar", { p_url: null });
  fail(error);
  await pruneAvatars(uid).catch(() => {});
}

let professionsCache: Promise<Profession[]> | null = null;
export function getProfessions(): Promise<Profession[]> {
  professionsCache ??= (async () => {
    await ensureSession();
    const { data, error } = await supabase().from("professions").select("code,name,grp,pay_position,sort").order("sort");
    fail(error);
    return (data ?? []) as Profession[];
  })().catch((e) => { professionsCache = null; throw e; });
  return professionsCache;
}

/** Saves profession + start date. position=null lets the server pick the profession's default pay group. */
export async function setMyWork(profession: string | null, start: string | null, position: string | null): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("set_my_work", { p_profession: profession, p_start: start, p_position: position });
  fail(error);
}

export async function setMyPosition(code: string | null): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("set_my_position", { p_code: code });
  fail(error);
}

export async function adminSaveRate(position: string, shift: string, pay: number, perHours: number, note: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("admin_save_rate", { p_position: position, p_shift: shift, p_pay: pay, p_per_hours: perHours, p_note: note });
  fail(error);
  await getPayConfig(true);
}

export async function adminDeleteRate(position: string, shift: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("admin_delete_rate", { p_position: position, p_shift: shift });
  fail(error);
  await getPayConfig(true);
}

// ------------------------------------------------------------------ contact admin
export async function sendMessage(body: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("send_message", { p_body: body });
  fail(error);
}

export async function listMyMessages(): Promise<Message[]> {
  const uid = await ensureSession();
  const { data, error } = await supabase().from("messages").select("id,body,reply,created_at,replied_at")
    .eq("user_id", uid).order("created_at", { ascending: false }).limit(20);
  fail(error);
  return (data ?? []) as Message[];
}

export async function adminListMessages(): Promise<AdminMessage[]> {
  await ensureSession();
  const { data, error } = await supabase().rpc("admin_list_messages");
  fail(error);
  return (data ?? []) as AdminMessage[];
}

export async function adminReply(id: string, reply: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("admin_reply", { p_id: id, p_reply: reply });
  fail(error);
}

export async function adminDeleteMessage(id: string): Promise<void> {
  await ensureSession();
  const { error } = await supabase().rpc("admin_delete_message", { p_id: id });
  fail(error);
}

// ------------------------------------------------------------------ horoscope
export async function getHoroProfile(): Promise<HoroProfile | null> {
  const uid = await ensureSession();
  const { data, error } = await supabase().from("horoscope_profiles").select("birth_date,birth_time,share_with_groups")
    .eq("user_id", uid).maybeSingle();
  fail(error);
  if (!data) return null;
  const row = data as { birth_date: string; birth_time: string | null; share_with_groups: boolean };
  return { ...row, birth_time: row.birth_time ? row.birth_time.slice(0, 5) : null };
}

export async function saveHoroProfile(p: HoroProfile): Promise<void> {
  const uid = await ensureSession();
  const { error } = await supabase().from("horoscope_profiles").upsert(
    { user_id: uid, birth_date: p.birth_date, birth_time: p.birth_time, share_with_groups: p.share_with_groups, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  fail(error);
}

export async function deleteHoroProfile(): Promise<void> {
  const uid = await ensureSession();
  const { error } = await supabase().from("horoscope_profiles").delete().eq("user_id", uid);
  fail(error);
}

export async function getGroupHoroscopes(id: string): Promise<GroupHoro[]> {
  await ensureSession();
  const { data, error } = await supabase().rpc("group_horoscopes", { p_id: id });
  fail(error);
  return (data ?? []) as GroupHoro[];
}

// ------------------------------------------------------------------ check-in streak
function toStreak(d: unknown): StreakState {
  const o = (d ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    today: typeof o.today === "string" ? o.today : "",
    checked_today: o.checked_today === true,
    current: n(o.current),
    best: n(o.best),
    total: n(o.total),
    recent: Array.isArray(o.recent) ? o.recent.filter((x): x is string => typeof x === "string") : [],
    newly: o.newly === true,
    milestone: typeof o.milestone === "number" ? o.milestone : null,
  };
}

/** The signed-in user's streak, or null when migration 20261126000000 is not applied yet (the app still opens). */
export async function getStreak(): Promise<StreakState | null> {
  await ensureSession();
  const { data, error } = await supabase().rpc("my_streak");
  if (error) {
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) return null;
    throw new Error(error.message);
  }
  const s = toStreak(data);
  return s.today ? s : null;
}

/** Checks in for today. The server picks the date (Thai time) and ignores repeats. */
export async function checkIn(): Promise<StreakState> {
  await ensureSession();
  const { data, error } = await supabase().rpc("check_in");
  fail(error);
  return toStreak(data);
}

// ------------------------------------------------------------------ Mage Quest
const GAME_ERRORS: Record<string, string> = {
  no_energy: "พลังเวทวันนี้หมดแล้ว กลับมาใหม่พรุ่งนี้ หรือเช็กอินรายวันเพื่อรับเพิ่ม",
  stage_locked: "ด่านนี้ยังไม่เปิด ผ่านด่านก่อนหน้าก่อนนะ",
  run_expired: "รอบนี้ผ่านไปนานเกินไป ผลไม่ถูกบันทึก",
  invalid_run: "บันทึกผลรอบนี้ไม่ได้ (ข้อมูลไม่ผ่านการตรวจ)",
  invalid_pick: "เลือกการ์ดไม่ถูกต้อง",
  not_enough_coins: "ผลึกเวทไม่พอ",
  max_level: "การ์ดใบนี้เลเวลสูงสุดแล้ว",
  invalid_card: "อัปเกรดการ์ดใบนี้ไม่ได้",
  not_authenticated: "เซสชันหมดอายุ ออกจากระบบแล้วเข้าใหม่อีกครั้ง",
};
function gameError(e: { message: string }): Error {
  const key = Object.keys(GAME_ERRORS).find((k) => e.message.includes(k));
  return new Error(key ? GAME_ERRORS[key] : e.message);
}
const missingFn = (e: { code?: string; message: string }) => e.code === "PGRST202" || /could not find the function/i.test(e.message);

/** null when the game migration is not applied yet. */
export async function getGameState(): Promise<GameState | null> {
  await ensureSession();
  const { data, error } = await supabase().rpc("game_state");
  if (error) { if (missingFn(error)) return null; throw gameError(error); }
  const s = data as GameState;
  return s && s.cards ? s : null; // an old (rune game) state has no card collection: treat as not set up
}

/** Call when a tarot card is opened: +2 plays, once per Thai day (the server enforces the once). */
export async function gameBless(): Promise<void> {
  const { error } = await supabase().rpc("game_bless");
  if (error) throw new Error(error.message);
}

/** Admin only (the server checks): +5 plays for today. */
export async function gameAdminEnergy(): Promise<void> {
  const { error } = await supabase().rpc("game_admin_energy");
  if (error) throw gameError(error);
}

export async function gameStart(cls: string, stage: number): Promise<GameRun> {
  await ensureSession();
  const { data, error } = await supabase().rpc("game_start", { p_class: cls, p_stage: stage });
  if (error) throw gameError(error);
  return data as GameRun;
}

/** log: [boon pick, then card slots / -1 for end turn]. The server replays it with the same seed and decides the result. */
export async function gameFinish(runId: string, log: number[]): Promise<GameState> {
  await ensureSession();
  const { data, error } = await supabase().rpc("game_finish", { p_run: runId, p_reactions: log });
  if (error) throw gameError(error);
  return data as GameState;
}

/** pick: index into the offered cards, or -1 to skip for coins. */
export async function gamePick(runId: string, pick: number): Promise<GameState> {
  await ensureSession();
  const { data, error } = await supabase().rpc("game_pick", { p_run: runId, p_pick: pick });
  if (error) throw gameError(error);
  return data as GameState;
}

export async function gameUpgrade(card: string): Promise<GameState> {
  await ensureSession();
  const { data, error } = await supabase().rpc("game_upgrade", { p_card: card });
  if (error) throw gameError(error);
  return data as GameState;
}
