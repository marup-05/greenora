import mongoose, { Types } from "mongoose";
import { AppError } from "./app-error.js";
import { escapeRegex } from "./slug.js";                    

export const AUTH_USER_ROLES = ["CUSTOMER", "MANAGER", "ADMIN"] as const;
export type AuthUserRole = (typeof AUTH_USER_ROLES)[number];
                            
export interface AuthUserRecord {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string | null;
  isActive: boolean;
  storeId: string | null;
}

interface RawAuthUser {
  _id: unknown;
  name?: unknown;
  email?: unknown;
  image?: unknown;
  role?: unknown;
  isActive?: unknown;
  storeId?: unknown;
}

function getUsersCollection() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready.",
    );
  }

  // Better Auth is configured against the "greenora" database
  // (see server/src/config/auth.ts). Always read/write the same database.
  return mongoose.connection.getClient().db("greenora").collection("user");
}

function toAuthUserRecord(doc: RawAuthUser): AuthUserRecord {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : null,
    email: typeof doc.email === "string" ? doc.email : null,
    image: typeof doc.image === "string" ? doc.image : null,
    role: typeof doc.role === "string" ? doc.role : null,
    isActive: doc.isActive !== false,
    storeId:
      typeof doc.storeId === "string" && doc.storeId.trim()
        ? doc.storeId
        : null,
  };
}

export async function findAuthUserById(
  id: string,
): Promise<AuthUserRecord | null> {
  if (!Types.ObjectId.isValid(id)) {
    return null;
  }

  const doc = (await getUsersCollection().findOne({
    _id: new Types.ObjectId(id),
  })) as RawAuthUser | null;

  return doc ? toAuthUserRecord(doc) : null;
}

export async function findAuthUsersByIds(
  ids: string[],
): Promise<Map<string, AuthUserRecord>> {
  const validIds = Array.from(
    new Set(ids.filter((id) => Types.ObjectId.isValid(id))),
  ).map((id) => new Types.ObjectId(id));

  const result = new Map<string, AuthUserRecord>();

  if (validIds.length === 0) {
    return result;
  }

  const docs = (await getUsersCollection()
    .find({ _id: { $in: validIds } })
    .toArray()) as unknown as RawAuthUser[];

  for (const doc of docs) {
    const record = toAuthUserRecord(doc);
    result.set(record.id, record);
  }

  return result;
}

export async function setAuthUserStoreId(
  userId: string,
  storeId: string | null,
): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) {
    return;
  }

  await getUsersCollection().updateOne(
    { _id: new Types.ObjectId(userId) },
    { $set: { storeId, updatedAt: new Date() } },
  );
}

export interface ListAuthUsersParams {
  page: number;
  limit: number;
  role?: AuthUserRole;
  isActive?: boolean;
  search?: string;
}

export interface ListAuthUsersResult {
  users: AuthUserRecord[];
  totalItems: number;
}

export async function listAuthUsers(
  params: ListAuthUsersParams,
): Promise<ListAuthUsersResult> {
  const filter: Record<string, unknown> = {};

  if (params.role) {
    filter.role = params.role;
  }

  if (params.isActive === true) {
    filter.isActive = { $ne: false };
  } else if (params.isActive === false) {
    filter.isActive = false;
  }

  if (params.search) {
    const pattern = new RegExp(escapeRegex(params.search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const collection = getUsersCollection();
  const skip = (params.page - 1) * params.limit;

  const [docs, totalItems] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  return {
    users: (docs as unknown as RawAuthUser[]).map(toAuthUserRecord),
    totalItems,
  };
}

export interface AuthUserAccountUpdates {
  role?: AuthUserRole;
  isActive?: boolean;
  storeId?: string | null;
}

export interface AuthUserProfileUpdates {
  name?: string;
  image?: string | null;
}

export async function updateAuthUserProfile(
  userId: string,
  updates: AuthUserProfileUpdates,
): Promise<AuthUserRecord | null> {
  if (!Types.ObjectId.isValid(userId)) {
    return null;
  }

  const $set: Record<string, unknown> = { updatedAt: new Date() };

  if (updates.name !== undefined) $set.name = updates.name;
  if (updates.image !== undefined) $set.image = updates.image;

  const doc = await getUsersCollection().findOneAndUpdate(
    { _id: new Types.ObjectId(userId) },
    { $set },
    { returnDocument: "after" },
  );

  return doc ? toAuthUserRecord(doc as RawAuthUser) : null;
}

function getSessionsCollection() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database connection is not ready.",
    );
  }

  return mongoose.connection.getClient().db("greenora").collection("session");
}

export async function countAuthUsersByRole(): Promise<{
  totalUsers: number;
  customers: number;
  managers: number;
  admins: number;
}> {
  const results = await getUsersCollection()
    .aggregate<{ _id: string | null; count: number }>([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ])
    .toArray();

  let customers = 0;
  let managers = 0;
  let admins = 0;
  let totalUsers = 0;

  for (const row of results) {
    const count = Number(row.count ?? 0);
    totalUsers += count;
    if (row._id === "CUSTOMER") customers = count;
    else if (row._id === "MANAGER") managers = count;
    else if (row._id === "ADMIN") admins = count;
  }

  return { totalUsers, customers, managers, admins };
}

export async function revokeAuthUserSessions(userId: string): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) {
    return;
  }

  await getSessionsCollection().deleteMany({
    $or: [{ userId }, { userId: new Types.ObjectId(userId) }],
  });
}

export async function updateAuthUserAccount(
  userId: string,
  updates: AuthUserAccountUpdates,
): Promise<AuthUserRecord | null> {
  if (!Types.ObjectId.isValid(userId)) {
    return null;
  }

  const $set: Record<string, unknown> = { updatedAt: new Date() };

  if (updates.role !== undefined) $set.role = updates.role;
  if (updates.isActive !== undefined) $set.isActive = updates.isActive;
  if (updates.storeId !== undefined) $set.storeId = updates.storeId;

  const doc = await getUsersCollection().findOneAndUpdate(
    { _id: new Types.ObjectId(userId) },
    { $set },
    { returnDocument: "after" },
  );

  return doc ? toAuthUserRecord(doc as unknown as RawAuthUser) : null;
}
