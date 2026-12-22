import { Types } from "mongoose";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import {
  findAuthUserById,
  listAuthUsers,
  revokeAuthUserSessions,
  updateAuthUserAccount,
  type AuthUserRole,
} from "../../utils/auth-users.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import type {
  AdminUserListQuery,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
} from "./user.validation.js";

export async function listAdminUsers(query: AdminUserListQuery) {
  const { users, totalItems } = await listAuthUsers({
    page: query.page,
    limit: query.limit,
    role: query.role,
    search: query.search,
    isActive:
      query.isActive === undefined ? undefined : query.isActive === "true",
  });

  const storeIds = Array.from(
    new Set(
      users
        .map((user) => user.storeId)
        .filter((id): id is string => Boolean(id && Types.ObjectId.isValid(id))),
    ),
  ).map((id) => new Types.ObjectId(id));

  const storeMap = new Map<
    string,
    { id: string; name: string; slug: string; status: string }
  >();

  if (storeIds.length > 0) {
    const stores = await StoreModel.find({ _id: { $in: storeIds } })
      .select({ name: 1, slug: 1, status: 1 })
      .lean();

    for (const store of stores) {
      const id = store._id.toString();
      storeMap.set(id, {
        id,
        name: store.name,
        slug: store.slug,
        status: store.status,
      });
    }
  }

  const items = users.map((user) => ({
    ...user,
    store: user.storeId ? (storeMap.get(user.storeId) ?? null) : null,
  }));

  return {
    items,
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function updateUserRole(
  actorId: string,
  targetId: string,
  role: AuthUserRole,
) {
  if (actorId === targetId) {
    throw new AppError(
      400,
      "SELF_ROLE_CHANGE_FORBIDDEN",
      "Administrators cannot change their own role",
    );
  }

  const user = await findAuthUserById(targetId);
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  if (user.role === role) {
    return { user };
  }

  // A non-manager account cannot remain assigned as a store's manager.
  if (role !== "MANAGER") {
    await StoreModel.updateMany(
      { managerId: new Types.ObjectId(targetId) },
      { $set: { managerId: null } },
    );
  }

  const updated = await updateAuthUserAccount(targetId, {
    role,
    storeId: null,
  });

  if (!updated) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  return { user: updated };
}

export async function updateUserStatus(
  actorId: string,
  targetId: string,
  input: UpdateUserStatusInput,
) {
  if (actorId === targetId && !input.isActive) {
    throw new AppError(
      400,
      "SELF_DEACTIVATION_FORBIDDEN",
      "Administrators cannot deactivate their own account",
    );
  }

  const user = await findAuthUserById(targetId);
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  if (user.isActive === input.isActive) {
    return { user };
  }

  const updated = await updateAuthUserAccount(targetId, {
    isActive: input.isActive,
  });

  if (!updated) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  if (!input.isActive) {
    await revokeAuthUserSessions(targetId);
  }

  return { user: updated };
}

export type { UpdateUserRoleInput };
