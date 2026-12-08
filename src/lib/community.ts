// Lớp truy cập dữ liệu Cộng đồng / Hồ sơ / Phòng học (Phase 4).
// Mọi quyền được kiểm soát bởi Row Level Security trên Supabase (xem 0006_phase4.sql);
// ở đây chỉ gói các truy vấn cho gọn và xử lý lỗi thân thiện.

import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

export class CommunityError extends Error {
  missingSetup: boolean;
  constructor(message: string, missingSetup = false) {
    super(message);
    this.missingSetup = missingSetup;
  }
}

function sb(): SupabaseClient {
  const c = getSupabase();
  if (!c) throw new CommunityError("Chưa cấu hình Supabase");
  return c;
}

function fail(e: { code?: string; message?: string } | null): never {
  const msg = e?.message ?? "Lỗi không xác định";
  const missing =
    e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST202" || e?.code === "42883" || /does not exist|could not find the (table|function)/i.test(msg);
  if (missing) throw new CommunityError("Cần chạy supabase/migrations/0006_phase4.sql trong Supabase SQL Editor.", true);
  if (/permission denied/i.test(msg)) throw new CommunityError("Supabase chưa cấp quyền. Hãy chạy 0005_grants.sql và 0006_phase4.sql.", true);
  throw new CommunityError(msg);
}

async function run<T>(p: PromiseLike<{ data: T; error: { code?: string; message?: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) fail(error);
  return data as NonNullable<T>;
}

/** Như run() nhưng cho phép kết quả rỗng (maybeSingle) */
async function runMaybe<T>(p: PromiseLike<{ data: T; error: { code?: string; message?: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) fail(error);
  return data;
}

export function publicUrl(bucket: "avatars" | "community", path: string | null | undefined): string | null {
  if (!path) return null;
  return sb().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// ---------------------------------------------------------------- Hồ sơ

export interface ProfileCard {
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  isPublic: boolean;
  showOnLeaderboard: boolean;
}

export interface PublicStats {
  totalFocusSeconds?: number;
  streak?: number;
  longestStreak?: number;
  trees?: number;
  sessions?: number;
  achievements?: string[];
  garden?: { theme: string; objects: { id: string; kind: "tree" | "decor"; ref: string; x: number; y: number }[] };
}

export interface ProfileDetails {
  userId: string;
  bio: string;
  goal: string;
  subjects: string[];
  coverPath: string | null;
  stats: PublicStats;
}

const CARD_COLS = "user_id, username, display_name, avatar_path, is_public, show_on_leaderboard";

type CardRow = { user_id: string; username: string; display_name: string; avatar_path: string | null; is_public: boolean; show_on_leaderboard: boolean };
const toCard = (r: CardRow): ProfileCard => ({
  userId: r.user_id,
  username: r.username,
  displayName: r.display_name || r.username,
  avatarPath: r.avatar_path,
  isPublic: r.is_public,
  showOnLeaderboard: r.show_on_leaderboard,
});

type DetailRow = { user_id: string; bio: string; goal: string; subjects: string[]; cover_path: string | null; stats: PublicStats };
const toDetails = (r: DetailRow): ProfileDetails => ({
  userId: r.user_id,
  bio: r.bio,
  goal: r.goal,
  subjects: r.subjects ?? [],
  coverPath: r.cover_path,
  stats: r.stats ?? {},
});

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, "")
    .slice(0, 18);
}

/** Lấy (hoặc tạo lần đầu) hồ sơ công khai của tôi */
export async function ensureMyProfile(userId: string, name: string, avatarPath: string | null): Promise<ProfileCard> {
  const existing = await runMaybe(sb().from("public_profiles").select(CARD_COLS).eq("user_id", userId).maybeSingle<CardRow>());
  if (existing) return toCard(existing);
  let base = slugify(name);
  if (base.length < 3) base = `planmi${base}`;
  for (let i = 0; i < 6; i++) {
    const username = i === 0 ? base : `${base.slice(0, 18)}${Math.floor(Math.random() * 9000 + 1000)}`;
    const { data, error } = await sb()
      .from("public_profiles")
      .insert({ user_id: userId, username, display_name: name.slice(0, 60), avatar_path: avatarPath })
      .select(CARD_COLS)
      .single<CardRow>();
    if (!error && data) {
      await sb().from("profile_details").insert({ user_id: userId });
      return toCard(data);
    }
    if (error?.code !== "23505") fail(error);
  }
  throw new CommunityError("Không tạo được tên người dùng, thử lại nhé");
}

export async function updateMyCard(userId: string, patch: Partial<Pick<ProfileCard, "username" | "displayName" | "avatarPath" | "isPublic" | "showOnLeaderboard">>) {
  const row: Record<string, unknown> = {};
  if (patch.username !== undefined) row.username = patch.username;
  if (patch.displayName !== undefined) row.display_name = patch.displayName;
  if (patch.avatarPath !== undefined) row.avatar_path = patch.avatarPath;
  if (patch.isPublic !== undefined) row.is_public = patch.isPublic;
  if (patch.showOnLeaderboard !== undefined) row.show_on_leaderboard = patch.showOnLeaderboard;
  const { error } = await sb().from("public_profiles").update(row).eq("user_id", userId);
  if (error?.code === "23505") throw new CommunityError("Tên người dùng này đã có người dùng");
  if (error?.code === "23514") throw new CommunityError("Tên người dùng chỉ gồm chữ thường không dấu, số, dấu _ hoặc . (3–24 ký tự)");
  if (error) fail(error);
}

export async function updateMyDetails(userId: string, patch: Partial<Omit<ProfileDetails, "userId">>) {
  const row: Record<string, unknown> = { user_id: userId };
  if (patch.bio !== undefined) row.bio = patch.bio;
  if (patch.goal !== undefined) row.goal = patch.goal;
  if (patch.subjects !== undefined) row.subjects = patch.subjects;
  if (patch.coverPath !== undefined) row.cover_path = patch.coverPath;
  if (patch.stats !== undefined) row.stats = patch.stats;
  await run(sb().from("profile_details").upsert(row, { onConflict: "user_id" }));
}

export async function getProfileByUsername(username: string) {
  const card = await runMaybe(sb().from("public_profiles").select(CARD_COLS).eq("username", username).maybeSingle<CardRow>());
  if (!card) return null;
  return loadProfile(toCard(card));
}

export async function getProfileById(userId: string) {
  const card = await runMaybe(sb().from("public_profiles").select(CARD_COLS).eq("user_id", userId).maybeSingle<CardRow>());
  if (!card) return null;
  return loadProfile(toCard(card));
}

async function loadProfile(card: ProfileCard) {
  const [details, followers, following] = await Promise.all([
    runMaybe(sb().from("profile_details").select("user_id, bio, goal, subjects, cover_path, stats").eq("user_id", card.userId).maybeSingle<DetailRow>()),
    run(sb().from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", card.userId).then((r) => ({ data: r.count ?? 0, error: r.error }))),
    run(sb().from("follows").select("followee_id", { count: "exact", head: true }).eq("follower_id", card.userId).then((r) => ({ data: r.count ?? 0, error: r.error }))),
  ]);
  return { card, details: details ? toDetails(details) : null, followers, following };
}

export async function getCards(ids: string[]): Promise<Map<string, ProfileCard>> {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return new Map();
  const rows = await run(sb().from("public_profiles").select(CARD_COLS).in("user_id", uniq).returns<CardRow[]>());
  return new Map(rows.map((r) => [r.user_id, toCard(r)]));
}

export interface PersonResult {
  card: ProfileCard;
  details: ProfileDetails;
}

/** Tìm bạn học: chỉ hồ sơ công khai (RLS tự lọc) */
export async function searchPeople(q: string, subject: string): Promise<PersonResult[]> {
  let query = sb()
    .from("profile_details")
    .select(`user_id, bio, goal, subjects, cover_path, stats, p:public_profiles!inner(${CARD_COLS})`)
    .eq("p.is_public", true)
    .limit(40);
  if (subject) query = query.contains("subjects", [subject]);
  if (q.trim()) {
    const t = q.trim().replace(/[%,()]/g, " ");
    query = query.or(`goal.ilike.%${t}%,bio.ilike.%${t}%`, {}).limit(40);
  }
  const rows = await run(query.returns<(DetailRow & { p: CardRow })[]>());
  let res = rows.map((r) => ({ card: toCard(r.p), details: toDetails(r) }));
  // Tìm theo tên: chạy thêm một truy vấn và gộp
  if (q.trim()) {
    const t = q.trim().replace(/[%,()]/g, " ");
    const byName = await run(
      sb()
        .from("public_profiles")
        .select(`${CARD_COLS}, d:profile_details(user_id, bio, goal, subjects, cover_path, stats)`)
        .eq("is_public", true)
        .or(`username.ilike.%${t}%,display_name.ilike.%${t}%`)
        .limit(40)
        .returns<(CardRow & { d: DetailRow | DetailRow[] | null })[]>(),
    );
    const seen = new Set(res.map((r) => r.card.userId));
    for (const r of byName) {
      const d = Array.isArray(r.d) ? r.d[0] : r.d;
      if (!d || seen.has(r.user_id)) continue;
      if (subject && !(d.subjects ?? []).includes(subject)) continue;
      res.push({ card: toCard(r), details: toDetails(d) });
    }
    res = res.slice(0, 40);
  }
  return res;
}

// ---------------------------------------------------------------- Theo dõi / chặn / báo cáo

export async function myFollowing(userId: string): Promise<Set<string>> {
  const rows = await run(sb().from("follows").select("followee_id").eq("follower_id", userId).returns<{ followee_id: string }[]>());
  return new Set(rows.map((r) => r.followee_id));
}

export async function follow(targetId: string) {
  const { error } = await sb().from("follows").insert({ followee_id: targetId });
  if (error && error.code !== "23505") fail(error);
}

export async function unfollow(userId: string, targetId: string) {
  await run(sb().from("follows").delete().eq("follower_id", userId).eq("followee_id", targetId));
}

export async function listFollows(userId: string, kind: "followers" | "following"): Promise<ProfileCard[]> {
  const col = kind === "followers" ? "followee_id" : "follower_id";
  const other = kind === "followers" ? "follower_id" : "followee_id";
  const rows = await run(sb().from("follows").select(other).eq(col, userId).limit(200).returns<Record<string, string>[]>());
  const cards = await getCards(rows.map((r) => r[other]));
  return [...cards.values()];
}

export async function myBlocks(userId: string): Promise<Set<string>> {
  const rows = await run(sb().from("blocks").select("blocked_id").eq("blocker_id", userId).returns<{ blocked_id: string }[]>());
  return new Set(rows.map((r) => r.blocked_id));
}

export async function block(userId: string, targetId: string) {
  const { error } = await sb().from("blocks").insert({ blocked_id: targetId });
  if (error && error.code !== "23505") fail(error);
  // bỏ theo dõi hai chiều
  await sb().from("follows").delete().eq("follower_id", userId).eq("followee_id", targetId);
  await sb().from("follows").delete().eq("follower_id", targetId).eq("followee_id", userId);
}

export async function unblock(userId: string, targetId: string) {
  await run(sb().from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", targetId));
}

export async function report(targetType: "post" | "comment" | "user" | "group" | "room", targetId: string, reason: string) {
  const { error } = await sb().from("reports").insert({ target_type: targetType, target_id: targetId, reason });
  if (error && error.code !== "23505") fail(error);
}

// ---------------------------------------------------------------- Ảnh

/** Cắt/thu nhỏ ảnh trước khi tải lên. square = cắt vuông (avatar), ngược lại giữ tỉ lệ */
export async function shrinkImage(file: Blob, maxSide: number, square = false): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  let sx = 0,
    sy = 0,
    sw = bmp.width,
    sh = bmp.height;
  if (square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const webp = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.88));
  if (webp && webp.type === "image/webp") return webp;
  return (await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88)))!;
}

export async function uploadCommunityImage(userId: string, blob: Blob, prefix: string): Promise<string> {
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await sb().storage.from("community").upload(path, blob, { contentType: blob.type });
  if (error) {
    if (/bucket not found/i.test(error.message)) throw new CommunityError("Cần chạy 0006_phase4.sql để bật kho ảnh cộng đồng.", true);
    throw new CommunityError(error.message);
  }
  return path;
}

export async function removeCommunityImage(path: string | null) {
  if (path) await sb().storage.from("community").remove([path]);
}

// ---------------------------------------------------------------- Bài viết

export type PostKind = "text" | "focus" | "achievement" | "streak" | "garden";

export interface Post {
  id: string;
  userId: string;
  kind: PostKind;
  body: string;
  imagePath: string | null;
  meta: Record<string, unknown>;
  groupId: string | null;
  createdAt: string;
  author: ProfileCard | null;
  likeCount: number;
  commentCount: number;
  liked: boolean;
  saved: boolean;
}

type PostRow = {
  id: string;
  user_id: string;
  kind: PostKind;
  body: string;
  image_path: string | null;
  meta: Record<string, unknown>;
  group_id: string | null;
  created_at: string;
  author: CardRow | null;
  post_likes: { count: number }[];
  post_comments: { count: number }[];
};

const POST_COLS = `id, user_id, kind, body, image_path, meta, group_id, created_at, author:public_profiles!posts_user_id_fkey(${CARD_COLS}), post_likes(count), post_comments(count)`;

export const PAGE_SIZE = 15;

export async function listPosts(opts: {
  me: string;
  scope: "all" | "following" | "saved" | "group" | "user";
  groupId?: string;
  userId?: string;
  q?: string;
  before?: string;
}): Promise<Post[]> {
  let query = sb().from("posts").select(POST_COLS).order("created_at", { ascending: false }).limit(PAGE_SIZE);
  if (opts.scope === "group" && opts.groupId) query = query.eq("group_id", opts.groupId);
  else if (opts.scope === "user" && opts.userId) query = query.eq("user_id", opts.userId).is("group_id", null);
  else query = query.is("group_id", null);
  if (opts.scope === "following") {
    const ids = [...(await myFollowing(opts.me))];
    if (!ids.length) return [];
    query = query.in("user_id", ids);
  }
  if (opts.scope === "saved") {
    const rows = await run(sb().from("post_saves").select("post_id").eq("user_id", opts.me).returns<{ post_id: string }[]>());
    if (!rows.length) return [];
    query = sb().from("posts").select(POST_COLS).in("id", rows.map((r) => r.post_id)).order("created_at", { ascending: false }).limit(PAGE_SIZE);
  }
  if (opts.q?.trim()) query = query.ilike("body", `%${opts.q.trim().replace(/[%_]/g, " ")}%`);
  if (opts.before) query = query.lt("created_at", opts.before);
  const rows = await run(query.returns<PostRow[]>());
  return hydratePosts(opts.me, rows);
}

async function hydratePosts(me: string, rows: PostRow[]): Promise<Post[]> {
  const ids = rows.map((r) => r.id);
  const [likes, saves] = ids.length
    ? await Promise.all([
        run(sb().from("post_likes").select("post_id").eq("user_id", me).in("post_id", ids).returns<{ post_id: string }[]>()),
        run(sb().from("post_saves").select("post_id").eq("user_id", me).in("post_id", ids).returns<{ post_id: string }[]>()),
      ])
    : [[], []];
  const liked = new Set(likes.map((l) => l.post_id));
  const saved = new Set(saves.map((l) => l.post_id));
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    kind: r.kind,
    body: r.body,
    imagePath: r.image_path,
    meta: r.meta ?? {},
    groupId: r.group_id,
    createdAt: r.created_at,
    author: r.author ? toCard(r.author) : null,
    likeCount: r.post_likes?.[0]?.count ?? 0,
    commentCount: r.post_comments?.[0]?.count ?? 0,
    liked: liked.has(r.id),
    saved: saved.has(r.id),
  }));
}

export async function getPost(me: string, id: string): Promise<Post | null> {
  const rows = await run(sb().from("posts").select(POST_COLS).eq("id", id).returns<PostRow[]>());
  if (!rows.length) return null;
  return (await hydratePosts(me, rows))[0];
}

export async function createPost(me: string, input: { kind: PostKind; body: string; image?: Blob | null; meta?: Record<string, unknown>; groupId?: string | null }): Promise<Post> {
  let imagePath: string | null = null;
  if (input.image) imagePath = await uploadCommunityImage(me, input.image, "post");
  const { data, error } = await sb()
    .from("posts")
    .insert({ kind: input.kind, body: input.body.trim(), image_path: imagePath, meta: input.meta ?? {}, group_id: input.groupId ?? null })
    .select(POST_COLS)
    .single<PostRow>();
  if (error) {
    await removeCommunityImage(imagePath);
    fail(error);
  }
  return (await hydratePosts(me, [data!]))[0];
}

export async function deletePost(post: Post) {
  await run(sb().from("posts").delete().eq("id", post.id));
  await removeCommunityImage(post.imagePath).catch(() => {});
}

export async function setLike(postId: string, me: string, on: boolean) {
  if (on) {
    const { error } = await sb().from("post_likes").insert({ post_id: postId });
    if (error && error.code !== "23505") fail(error);
  } else await run(sb().from("post_likes").delete().eq("post_id", postId).eq("user_id", me));
}

export async function setSave(postId: string, me: string, on: boolean) {
  if (on) {
    const { error } = await sb().from("post_saves").insert({ post_id: postId });
    if (error && error.code !== "23505") fail(error);
  } else await run(sb().from("post_saves").delete().eq("post_id", postId).eq("user_id", me));
}

export interface Comment {
  id: string;
  postId: string;
  userId: string;
  body: string;
  createdAt: string;
  author: ProfileCard | null;
}

type CommentRow = { id: string; post_id: string; user_id: string; body: string; created_at: string; author: CardRow | null };
const COMMENT_COLS = `id, post_id, user_id, body, created_at, author:public_profiles!post_comments_user_id_fkey(${CARD_COLS})`;
const toComment = (r: CommentRow): Comment => ({ id: r.id, postId: r.post_id, userId: r.user_id, body: r.body, createdAt: r.created_at, author: r.author ? toCard(r.author) : null });

export async function listComments(postId: string): Promise<Comment[]> {
  const rows = await run(sb().from("post_comments").select(COMMENT_COLS).eq("post_id", postId).order("created_at").limit(200).returns<CommentRow[]>());
  return rows.map(toComment);
}

export async function addComment(postId: string, body: string): Promise<Comment> {
  const row = await run(sb().from("post_comments").insert({ post_id: postId, body: body.trim() }).select(COMMENT_COLS).single<CommentRow>());
  return toComment(row);
}

export async function deleteComment(id: string) {
  await run(sb().from("post_comments").delete().eq("id", id));
}

// ---------------------------------------------------------------- Nhóm học tập

export interface StudyGroup {
  id: string;
  name: string;
  description: string;
  subject: string;
  ownerId: string;
  isPublic: boolean;
  createdAt: string;
  memberCount: number;
  isMember: boolean;
}

const GROUP_COLS = "id, name, description, subject, owner_id, is_public, created_at, group_members(count)";
type GroupRow = { id: string; name: string; description: string; subject: string; owner_id: string; is_public: boolean; created_at: string; group_members: { count: number }[] };

async function hydrateGroups(me: string, rows: GroupRow[]): Promise<StudyGroup[]> {
  const ids = rows.map((r) => r.id);
  const mine = ids.length
    ? new Set((await run(sb().from("group_members").select("group_id").eq("user_id", me).in("group_id", ids).returns<{ group_id: string }[]>())).map((r) => r.group_id))
    : new Set<string>();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    subject: r.subject,
    ownerId: r.owner_id,
    isPublic: r.is_public,
    createdAt: r.created_at,
    memberCount: r.group_members?.[0]?.count ?? 0,
    isMember: mine.has(r.id),
  }));
}

export async function listGroups(me: string, q = ""): Promise<StudyGroup[]> {
  let query = sb().from("study_groups").select(GROUP_COLS).order("created_at", { ascending: false }).limit(60);
  if (q.trim()) {
    const t = q.trim().replace(/[%,()]/g, " ");
    query = query.or(`name.ilike.%${t}%,subject.ilike.%${t}%,description.ilike.%${t}%`);
  }
  return hydrateGroups(me, await run(query.returns<GroupRow[]>()));
}

export async function getGroup(me: string, id: string): Promise<StudyGroup | null> {
  const rows = await run(sb().from("study_groups").select(GROUP_COLS).eq("id", id).returns<GroupRow[]>());
  return rows.length ? (await hydrateGroups(me, rows))[0] : null;
}

export async function createGroup(input: { name: string; description: string; subject: string; isPublic: boolean }): Promise<string> {
  // Tạo id ở trình duyệt để không cần đọc lại hàng (bảng có cột mã mời bị ẩn)
  const id = crypto.randomUUID();
  await run(sb().from("study_groups").insert({ id, name: input.name.trim(), description: input.description.trim(), subject: input.subject.trim(), is_public: input.isPublic }));
  return id;
}

export async function deleteGroup(id: string) {
  await run(sb().from("study_groups").delete().eq("id", id));
}

export async function joinGroup(id: string) {
  const { error } = await sb().from("group_members").insert({ group_id: id });
  if (error && error.code !== "23505") fail(error);
}

export async function leaveGroup(id: string, userId: string) {
  await run(sb().from("group_members").delete().eq("group_id", id).eq("user_id", userId));
}

export async function joinGroupByCode(code: string): Promise<string> {
  return run(sb().rpc("join_group_by_code", { code: code.trim() }));
}

export async function inviteCode(kind: "group" | "room", id: string): Promise<string | null> {
  return run(sb().rpc("my_invite_code", { kind, target: id }));
}

export async function groupMembers(id: string): Promise<(ProfileCard & { role: string })[]> {
  const rows = await run(sb().from("group_members").select("user_id, role").eq("group_id", id).limit(300).returns<{ user_id: string; role: string }[]>());
  const cards = await getCards(rows.map((r) => r.user_id));
  return rows.filter((r) => cards.has(r.user_id)).map((r) => ({ ...cards.get(r.user_id)!, role: r.role }));
}

// ---------------------------------------------------------------- Thử thách

export interface Challenge {
  id: string;
  title: string;
  description: string;
  days: 7 | 21 | 30;
  dailyMinutes: number;
  startDate: string;
  createdBy: string;
  groupId: string | null;
  memberCount: number;
  joined: boolean;
}

type ChallengeRow = { id: string; title: string; description: string; days: 7 | 21 | 30; daily_minutes: number; start_date: string; created_by: string; group_id: string | null; challenge_members: { count: number }[] };

export async function listChallenges(me: string, groupId?: string | null): Promise<Challenge[]> {
  let query = sb()
    .from("challenges")
    .select("id, title, description, days, daily_minutes, start_date, created_by, group_id, challenge_members(count)")
    .order("start_date", { ascending: false })
    .limit(60);
  query = groupId ? query.eq("group_id", groupId) : query.is("group_id", null);
  const rows = await run(query.returns<ChallengeRow[]>());
  const ids = rows.map((r) => r.id);
  const joined = ids.length
    ? new Set((await run(sb().from("challenge_members").select("challenge_id").eq("user_id", me).in("challenge_id", ids).returns<{ challenge_id: string }[]>())).map((r) => r.challenge_id))
    : new Set<string>();
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    days: r.days,
    dailyMinutes: r.daily_minutes,
    startDate: r.start_date,
    createdBy: r.created_by,
    groupId: r.group_id,
    memberCount: r.challenge_members?.[0]?.count ?? 0,
    joined: joined.has(r.id),
  }));
}

export async function createChallenge(input: { title: string; description: string; days: number; dailyMinutes: number; startDate: string; groupId?: string | null }) {
  const row = await run(
    sb()
      .from("challenges")
      .insert({ title: input.title.trim(), description: input.description.trim(), days: input.days, daily_minutes: input.dailyMinutes, start_date: input.startDate, group_id: input.groupId ?? null })
      .select("id")
      .single<{ id: string }>(),
  );
  await joinChallenge(row.id);
  return row.id;
}

export async function joinChallenge(id: string) {
  const { error } = await sb().from("challenge_members").insert({ challenge_id: id });
  if (error && error.code !== "23505") fail(error);
}

export async function leaveChallenge(id: string, me: string) {
  await run(sb().from("challenge_members").delete().eq("challenge_id", id).eq("user_id", me));
}

export async function deleteChallenge(id: string) {
  await run(sb().from("challenges").delete().eq("id", id));
}

export async function challengeBoard(id: string): Promise<{ card: ProfileCard; daysDone: number; todaySeconds: number }[]> {
  const rows = (await run(sb().rpc("challenge_board", { cid: id }))) as unknown as { user_id: string; days_done: number; today_seconds: number }[];
  const cards = await getCards(rows.map((r) => r.user_id));
  return rows
    .filter((r) => cards.has(r.user_id))
    .map((r) => ({ card: cards.get(r.user_id)!, daysDone: r.days_done, todaySeconds: Number(r.today_seconds) }))
    .sort((a, b) => b.daysDone - a.daysDone || b.todaySeconds - a.todaySeconds);
}

// ---------------------------------------------------------------- Bảng xếp hạng

export async function leaderboard(since: string): Promise<{ card: ProfileCard; seconds: number }[]> {
  const rows = (await run(sb().rpc("leaderboard", { since }))) as unknown as { user_id: string; seconds: number }[];
  const cards = await getCards(rows.map((r) => r.user_id));
  return rows.filter((r) => cards.has(r.user_id)).map((r) => ({ card: cards.get(r.user_id)!, seconds: Number(r.seconds) }));
}

// ---------------------------------------------------------------- Phòng học chung

export interface Room {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  isPublic: boolean;
  focusMinutes: number;
  breakMinutes: number;
  goalText: string;
  goalMinutes: number;
  anyoneControls: boolean;
  maxMembers: number;
  timerPhase: "idle" | "focus" | "break";
  timerEndsAt: string | null;
  timerPausedMs: number | null;
  timerRound: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface RoomMember {
  roomId: string;
  userId: string;
  status: "idle" | "focusing" | "break" | "away";
  statusText: string;
  joinedAt: string;
  lastSeen: string;
}

const ROOM_COLS =
  "id, name, description, owner_id, is_public, focus_minutes, break_minutes, goal_text, goal_minutes, anyone_controls, max_members, timer_phase, timer_ends_at, timer_paused_ms, timer_round, created_at, last_active_at";

type RoomRow = {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  is_public: boolean;
  focus_minutes: number;
  break_minutes: number;
  goal_text: string;
  goal_minutes: number;
  anyone_controls: boolean;
  max_members: number;
  timer_phase: Room["timerPhase"];
  timer_ends_at: string | null;
  timer_paused_ms: number | null;
  timer_round: number;
  created_at: string;
  last_active_at: string;
};

export const toRoom = (r: RoomRow): Room => ({
  id: r.id,
  name: r.name,
  description: r.description,
  ownerId: r.owner_id,
  isPublic: r.is_public,
  focusMinutes: r.focus_minutes,
  breakMinutes: r.break_minutes,
  goalText: r.goal_text,
  goalMinutes: r.goal_minutes,
  anyoneControls: r.anyone_controls,
  maxMembers: r.max_members,
  timerPhase: r.timer_phase,
  timerEndsAt: r.timer_ends_at,
  timerPausedMs: r.timer_paused_ms,
  timerRound: r.timer_round,
  createdAt: r.created_at,
  lastActiveAt: r.last_active_at,
});

type MemberRow = { room_id: string; user_id: string; status: RoomMember["status"]; status_text: string; joined_at: string; last_seen: string };
export const toMember = (r: MemberRow): RoomMember => ({ roomId: r.room_id, userId: r.user_id, status: r.status, statusText: r.status_text, joinedAt: r.joined_at, lastSeen: r.last_seen });

/** Thành viên được coi là đang online nếu có tín hiệu trong 75 giây gần nhất */
export const ONLINE_MS = 75_000;
export const isOnline = (m: RoomMember, now = Date.now()) => now - new Date(m.lastSeen).getTime() < ONLINE_MS && m.status !== "away";

export async function listRooms(me: string): Promise<{ room: Room; online: number; members: number; isMember: boolean }[]> {
  const rooms = (await run(sb().from("study_rooms").select(ROOM_COLS).order("last_active_at", { ascending: false }).limit(60).returns<RoomRow[]>())).map(toRoom);
  if (!rooms.length) return [];
  const members = (
    await run(sb().from("room_members").select("room_id, user_id, status, status_text, joined_at, last_seen").in("room_id", rooms.map((r) => r.id)).returns<MemberRow[]>())
  ).map(toMember);
  const now = Date.now();
  return rooms.map((room) => {
    const ms = members.filter((m) => m.roomId === room.id);
    return { room, members: ms.length, online: ms.filter((m) => isOnline(m, now)).length, isMember: ms.some((m) => m.userId === me) };
  });
}

export async function getRoom(id: string): Promise<Room | null> {
  const rows = await run(sb().from("study_rooms").select(ROOM_COLS).eq("id", id).returns<RoomRow[]>());
  return rows.length ? toRoom(rows[0]) : null;
}

export async function roomMembers(id: string): Promise<RoomMember[]> {
  return (await run(sb().from("room_members").select("room_id, user_id, status, status_text, joined_at, last_seen").eq("room_id", id).returns<MemberRow[]>())).map(toMember);
}

export async function createRoom(input: { name: string; description: string; isPublic: boolean; focusMinutes: number; breakMinutes: number; goalText: string; goalMinutes: number }): Promise<string> {
  const id = crypto.randomUUID();
  await run(
    sb().from("study_rooms").insert({
      id,
      name: input.name.trim(),
      description: input.description.trim(),
      is_public: input.isPublic,
      focus_minutes: input.focusMinutes,
      break_minutes: input.breakMinutes,
      goal_text: input.goalText.trim(),
      goal_minutes: input.goalMinutes,
    }),
  );
  return id;
}

export async function updateRoom(id: string, patch: Partial<Pick<Room, "name" | "description" | "isPublic" | "focusMinutes" | "breakMinutes" | "goalText" | "goalMinutes" | "anyoneControls">>) {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name.trim();
  if (patch.description !== undefined) row.description = patch.description.trim();
  if (patch.isPublic !== undefined) row.is_public = patch.isPublic;
  if (patch.focusMinutes !== undefined) row.focus_minutes = patch.focusMinutes;
  if (patch.breakMinutes !== undefined) row.break_minutes = patch.breakMinutes;
  if (patch.goalText !== undefined) row.goal_text = patch.goalText.trim();
  if (patch.goalMinutes !== undefined) row.goal_minutes = patch.goalMinutes;
  if (patch.anyoneControls !== undefined) row.anyone_controls = patch.anyoneControls;
  await run(sb().from("study_rooms").update(row).eq("id", id));
}

export async function deleteRoom(id: string) {
  await run(sb().from("study_rooms").delete().eq("id", id));
}

export async function joinRoom(id: string) {
  const { error } = await sb().from("room_members").insert({ room_id: id });
  if (error && error.code !== "23505") fail(error);
}

export async function joinRoomByCode(code: string): Promise<string> {
  return run(sb().rpc("join_room_by_code", { code: code.trim() }));
}

export async function leaveRoom(id: string, userId: string) {
  await run(sb().from("room_members").delete().eq("room_id", id).eq("user_id", userId));
}

export async function roomHeartbeat(id: string, userId: string, status: RoomMember["status"], statusText: string) {
  await sb().from("room_members").update({ status, status_text: statusText.slice(0, 80) }).eq("room_id", id).eq("user_id", userId);
}

export async function roomTimer(id: string, action: "start" | "pause" | "resume" | "reset" | "advance", expectedRound?: number): Promise<Room> {
  const row = await run(sb().rpc("room_timer", { rid: id, action, expected_round: expectedRound ?? null }).single<RoomRow>());
  return toRoom(row);
}

export async function roomStats(id: string, since: string): Promise<{ userId: string; totalSeconds: number; todaySeconds: number }[]> {
  const rows = (await run(sb().rpc("room_stats", { rid: id, since }))) as unknown as { user_id: string; total_seconds: number; today_seconds: number }[];
  return rows.map((r) => ({ userId: r.user_id, totalSeconds: Number(r.total_seconds), todaySeconds: Number(r.today_seconds) }));
}

export function subscribeRoom(id: string, onChange: () => void): () => void {
  const client = sb();
  const ch = client
    .channel(`room:${id}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "study_rooms", filter: `id=eq.${id}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${id}` }, onChange)
    .subscribe();
  return () => {
    void client.removeChannel(ch);
  };
}
