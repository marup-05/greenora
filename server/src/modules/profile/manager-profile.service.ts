import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import {
  findAuthUserById,
  updateAuthUserProfile,
  type AuthUserRecord,
} from "../../utils/auth-users.js";
import type { UpdateManagerProfileInput } from "./manager-profile.validation.js";

async function getAssignedStoreSummary(user: AuthUserRecord) {
  if (user.role !== "MANAGER" || !user.storeId) {
    return null;
  }

  const store = await StoreModel.findOne({
    _id: user.storeId,
    managerId: user.id,
  })
    .select("name slug description address phone imageUrl status")
    .lean();

  if (!store) {
    return null;
  }

  return {
    id: String(store._id),
    name: store.name,
    slug: store.slug,
    description: store.description,
    address: store.address,
    phone: store.phone,
    imageUrl: store.imageUrl,
    status: store.status,
  };
}

async function buildProfileResponse(user: AuthUserRecord) {
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      isActive: user.isActive,
      storeId: user.storeId,
    },
    store: await getAssignedStoreSummary(user),
  };
}

export async function getManagerProfile(user: AuthenticatedUser) {
  const record = await findAuthUserById(user.id);
  if (!record) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  return buildProfileResponse(record);
}

export async function updateManagerProfile(
  user: AuthenticatedUser,
  input: UpdateManagerProfileInput,
) {
  const existing = await findAuthUserById(user.id);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const updated = await updateAuthUserProfile(user.id, input);
  if (!updated) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  return buildProfileResponse(updated);
}
