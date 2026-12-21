import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  createStoreForManager,
  createStore,
  getAdminStoreById,
  getManagerStore,
  getPublicStoreById,
  listAdminStores,
  listPublicStores,
  updateManagerStore,
  updateStore,
} from "./store.service.js";
import {
  adminStoreListQuerySchema,
  createManagerStoreSchema,
  createStoreSchema,
  storeIdParamSchema,
  storeListQuerySchema,
  updateManagerStoreSchema,
  updateStoreSchema,
} from "./store.validation.js";

export async function listStoresHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    storeListQuerySchema,
    req.query,
    "Invalid store query parameters",
  );
  const data = await listPublicStores(query);
  res.status(200).json({ success: true, data });
}

export async function getStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(storeIdParamSchema, req.params, "Invalid store id");
  const store = await getPublicStoreById(id);
  res.status(200).json({ success: true, data: { store } });
}

export async function listAdminStoresHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminStoreListQuerySchema,
    req.query,
    "Invalid store query parameters",
  );
  const data = await listAdminStores(query);
  res.status(200).json({ success: true, data });
}

export async function getAdminStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(storeIdParamSchema, req.params, "Invalid store id");
  const store = await getAdminStoreById(id);
  res.status(200).json({ success: true, data: { store } });
}

export async function createStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(createStoreSchema, req.body);
  const { store } = await createStore(input);
  res.status(201).json({
    success: true,
    message: "Store created successfully",
    data: { store },
  });
}

export async function updateStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(storeIdParamSchema, req.params, "Invalid store id");
  const input = parseInput(updateStoreSchema, req.body);
  const { store } = await updateStore(id, input);
  res.status(200).json({
    success: true,
    message: "Store updated successfully",
    data: { store },
  });
}

export async function createManagerStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const user = req.auth!.user;
  const input = parseInput(
    createManagerStoreSchema,
    req.body,
    "Invalid store details",
  );
  const { store } = await createStoreForManager(user.id, input);
  res.status(201).json({
    success: true,
    message: "Store created successfully",
    data: { store },
  });
}

export async function getManagerStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const user = req.auth!.user;
  const store = await getManagerStore(user.id, user.storeId);
  res.status(200).json({ success: true, data: { store } });
}

export async function updateManagerStoreHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const user = req.auth!.user;
  const input = parseInput(updateManagerStoreSchema, req.body);
  const store = await updateManagerStore(user.id, user.storeId, input);
  res.status(200).json({
    success: true,
    message: "Store updated successfully",
    data: { store },
  });
}
