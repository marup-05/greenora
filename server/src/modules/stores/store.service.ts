import { Types, type QueryFilter } from "mongoose";
import {
  StoreModel,
  type Store,
  type StoreDocument,
} from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import {
  findAuthUserById,
  findAuthUsersByIds,
  setAuthUserStoreId,
  type AuthUserRecord,
} from "../../utils/auth-users.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { escapeRegex, generateUniqueSlug } from "../../utils/slug.js";
import type {
  AdminStoreListQuery,
  CreateStoreInput,
  StoreListQuery,
  CreateManagerStoreInput,
  UpdateManagerStoreInput,
  UpdateStoreInput,
} from "./store.validation.js";

const DEFAULT_MANAGER_STORE_ADDRESS = "Address to be updated by manager";
const pendingManagerStoreCreations = new Set<string>();

function buildStoreSearchFilter(search?: string): QueryFilter<Store> {
  if (!search) {
    return {};
  }

  const pattern = new RegExp(escapeRegex(search), "i");
  return {
    $or: [{ name: pattern }, { address: pattern }, { description: pattern }],
  };
}

async function attachManagers<T extends { managerId?: unknown }>(
  stores: T[],
): Promise<Array<T & { manager: AuthUserRecord | null }>> {
  const ids = stores
    .map((store) => (store.managerId ? String(store.managerId) : ""))
    .filter(Boolean);

  const managers = await findAuthUsersByIds(ids);

  return stores.map((store) => ({
    ...store,
    manager: store.managerId
      ? managers.get(String(store.managerId)) ?? null
      : null,
  }));
}

async function assertAssignableManager(
  managerId: string,
  excludeStoreId?: string,
): Promise<AuthUserRecord> {
  const user = await findAuthUserById(managerId);

  if (!user) {
    throw new AppError(
      400,
      "INVALID_MANAGER",
      "Assigned manager account was not found",
    );
  }

  if (user.role !== "MANAGER") {
    throw new AppError(
      400,
      "INVALID_MANAGER",
      "The selected account is not a store manager",
    );
  }

  if (!user.isActive) {
    throw new AppError(
      400,
      "INVALID_MANAGER",
      "The selected manager account is deactivated",
    );
  }

  const conflictFilter: QueryFilter<Store> = {
    managerId: new Types.ObjectId(managerId),
  };

  if (excludeStoreId) {
    conflictFilter._id = { $ne: new Types.ObjectId(excludeStoreId) };
  }

  const alreadyAssigned = await StoreModel.exists(conflictFilter);
  if (alreadyAssigned) {
    throw new AppError(
      409,
      "MANAGER_ALREADY_ASSIGNED",
      "This manager is already assigned to another store",
    );
  }

  return user;
}

async function clearUserStoreIfMatches(
  userId: string,
  storeId: string,
): Promise<void> {
  const user = await findAuthUserById(userId);
  if (user && user.storeId === storeId) {
    await setAuthUserStoreId(userId, null);
  }
}

async function nextStoreSlug(name: string, excludeId?: string): Promise<string> {
  return generateUniqueSlug(name, async (slug) => {
    const filter: QueryFilter<Store> = { slug };
    if (excludeId) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return Boolean(await StoreModel.exists(filter));
  });
}

export async function listPublicStores(query: StoreListQuery) {
  const filter: QueryFilter<Store> = {
    status: "ACTIVE",
    ...buildStoreSearchFilter(query.search),
  };

  const skip = (query.page - 1) * query.limit;

  const [items, totalItems] = await Promise.all([
    StoreModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .lean(),
    StoreModel.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function getPublicStoreById(id: string) {
  const store = await StoreModel.findOne({ _id: id, status: "ACTIVE" })
    .select("-__v")
    .lean();

  if (!store) {
    throw new AppError(404, "STORE_NOT_FOUND", "Store not found");
  }

  return store;
}

export async function listAdminStores(query: AdminStoreListQuery) {
  const filter: QueryFilter<Store> = {
    ...(query.status ? { status: query.status } : {}),
    ...buildStoreSearchFilter(query.search),
  };

  const skip = (query.page - 1) * query.limit;

  const [stores, totalItems] = await Promise.all([
    StoreModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .lean(),
    StoreModel.countDocuments(filter),
  ]);

  return {
    items: await attachManagers(stores),
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function getAdminStoreById(id: string) {
  const store = await StoreModel.findById(id).select("-__v").lean();

  if (!store) {
    throw new AppError(404, "STORE_NOT_FOUND", "Store not found");
  }

  const [withManager] = await attachManagers([store]);
  return withManager;
}

export async function createStore(input: CreateStoreInput) {
  const manager = input.managerId
    ? await assertAssignableManager(input.managerId)
    : null;

  const slug = await nextStoreSlug(input.name);

  const store = await StoreModel.create({
    name: input.name,
    slug,
    description: input.description ?? "",
    address: input.address,
    phone: input.phone ?? null,
    imageUrl: input.imageUrl ?? null,
    managerId: manager ? new Types.ObjectId(manager.id) : null,
    status: input.status ?? "ACTIVE",
  });

  if (manager) {
    try {
      await setAuthUserStoreId(manager.id, store._id.toString());
    } catch (error) {
      await StoreModel.deleteOne({ _id: store._id });
      throw error;
    }
  }

  return { store: await getAdminStoreById(store._id.toString()) };
}

export async function updateStore(id: string, input: UpdateStoreInput) {
  const store = await StoreModel.findById(id);
  if (!store) {
    throw new AppError(404, "STORE_NOT_FOUND", "Store not found");
  }

  const previousManagerId = store.managerId ? String(store.managerId) : null;
  let nextManagerId: string | null = previousManagerId;

  if (input.managerId !== undefined) {
    if (input.managerId === null) {
      nextManagerId = null;
    } else {
      const manager = await assertAssignableManager(input.managerId, id);
      nextManagerId = manager.id;
    }
  }

  if (input.name !== undefined && input.name !== store.name) {
    store.name = input.name;
    store.slug = await nextStoreSlug(input.name, id);
  }
  if (input.description !== undefined) store.description = input.description;
  if (input.address !== undefined) store.address = input.address;
  if (input.phone !== undefined) store.phone = input.phone;
  if (input.imageUrl !== undefined) store.imageUrl = input.imageUrl;
  if (input.status !== undefined) store.status = input.status;
  if (input.managerId !== undefined) {
    store.managerId = nextManagerId
      ? new Types.ObjectId(nextManagerId)
      : null;
  }

  await store.save();

  const storeId = store._id.toString();

  if (nextManagerId !== previousManagerId) {
    if (previousManagerId) {
      await clearUserStoreIfMatches(previousManagerId, storeId);
    }
    if (nextManagerId) {
      await setAuthUserStoreId(nextManagerId, storeId);
    }
  } else if (nextManagerId) {
    await setAuthUserStoreId(nextManagerId, storeId);
  }

  return { store: await getAdminStoreById(storeId) };
}

export async function getAssignedStoreForManager(
  userId: string,
  storeId: string | null,
  requireActive = false,
): Promise<StoreDocument> {
  if (!storeId || !Types.ObjectId.isValid(storeId)) {
    throw new AppError(
      403,
      "NO_ASSIGNED_STORE",
      "An assigned store is required for manager access",
    );
  }

  const store = await StoreModel.findById(storeId);
  if (!store) {
    throw new AppError(
      403,
      "NO_ASSIGNED_STORE",
      "An assigned store is required for manager access",
    );
  }

  if (!store.managerId || String(store.managerId) !== userId) {
    throw new AppError(
      403,
      "STORE_ACCESS_DENIED",
      "This store is not assigned to your account",
    );
  }

  if (requireActive && store.status !== "ACTIVE") {
    throw new AppError(
      403,
      "STORE_NOT_ACTIVE",
      "Your store must be active to manage products",
    );
  }

  return store;
}

export async function getManagerStore(
  userId: string,
  storeId: string | null,
) {
  const store = await getAssignedStoreForManager(userId, storeId);
  return store.toObject({ versionKey: false });
}

export async function createStoreForManager(
  userId: string,
  input: CreateManagerStoreInput,
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError(403, "FORBIDDEN", "Only managers can create a store");
  }

  if (pendingManagerStoreCreations.has(userId)) {
    throw new AppError(
      409,
      "STORE_CREATION_IN_PROGRESS",
      "Your store is already being created. Please wait a moment.",
    );
  }

  pendingManagerStoreCreations.add(userId);

  try {
    const user = await findAuthUserById(userId);

    if (!user || user.role !== "MANAGER" || !user.isActive) {
      throw new AppError(403, "FORBIDDEN", "Only managers can create a store");
    }

    if (user.storeId) {
      throw new AppError(
        409,
        "MANAGER_ALREADY_HAS_STORE",
        "Your account is already linked to a store",
      );
    }

    const existingStore = await StoreModel.exists({
      managerId: new Types.ObjectId(userId),
    });
    if (existingStore) {
      throw new AppError(
        409,
        "MANAGER_ALREADY_HAS_STORE",
        "You already have a store",
      );
    }

    const duplicateName = await StoreModel.exists({
      name: new RegExp(`^${escapeRegex(input.name)}$`, "i"),
    });
    if (duplicateName) {
      throw new AppError(
        409,
        "DUPLICATE_STORE",
        "A store with this name already exists",
      );
    }

    const slug = await nextStoreSlug(input.name);

    let store: StoreDocument;
    try {
      store = await StoreModel.create({
        name: input.name,
        slug,
        description: input.description ?? "",
        address: input.address ?? DEFAULT_MANAGER_STORE_ADDRESS,
        phone: input.phone ?? null,
        imageUrl: input.imageUrl ?? null,
        managerId: new Types.ObjectId(userId),
        status: "ACTIVE",
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000
      ) {
        throw new AppError(
          409,
          "DUPLICATE_STORE",
          "A store with this name already exists",
        );
      }
      throw error;
    }

    const storeId = store._id.toString();

    try {
      await setAuthUserStoreId(userId, storeId);
    } catch (error) {
      await StoreModel.deleteOne({ _id: store._id });
      throw error;
    }

    return { store: await getManagerStore(userId, storeId) };
  } finally {
    pendingManagerStoreCreations.delete(userId);
  }
}

export async function updateManagerStore(
  userId: string,
  storeId: string | null,
  input: UpdateManagerStoreInput,
) {
  const store = await getAssignedStoreForManager(userId, storeId);

  if (input.name !== undefined && input.name !== store.name) {
    store.name = input.name;
    store.slug = await nextStoreSlug(input.name, store._id.toString());
  }
  if (input.description !== undefined) store.description = input.description;
  if (input.address !== undefined) store.address = input.address;
  if (input.phone !== undefined) store.phone = input.phone;
  if (input.imageUrl !== undefined) store.imageUrl = input.imageUrl;

  await store.save();

  return store.toObject({ versionKey: false });
}
