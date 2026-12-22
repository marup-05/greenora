import { z } from "zod";

const dashboardDaysSchema = z
  .union([z.literal("7"), z.literal("30"), z.literal("90"), z.literal(7), z.literal(30), z.literal(90)])
  .default(30)
  .transform((value) => Number(value) as 7 | 30 | 90);

export const managerDashboardQuerySchema = z.object({
  days: dashboardDaysSchema,
});

export const adminDashboardQuerySchema = z.object({
  days: dashboardDaysSchema,
});

export type ManagerDashboardQuery = z.infer<
  typeof managerDashboardQuerySchema
>;
export type AdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;
export type DashboardDays = ManagerDashboardQuery["days"];
