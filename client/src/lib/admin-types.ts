import type {
  OrderStatus,
  PaginationMeta,
  StoreStatus,
} from "./manager-types";

export type DashboardDays = 7 | 30 | 90;

export interface AdminDashboard {
  range: {
    days: DashboardDays;
    from: string;
    to: string;
  };
  kpis: {
    totalCustomers: number;
    totalManagers: number;
    totalAdmins: number;
    totalUsers: number;
    totalStores: number;
    totalProducts: number;
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    verifiedRevenue: number;
    revenueInRange: number;
  };
  revenueSource: "payments" | "orders";
  ordersByStatus: Record<OrderStatus, number>;
  revenueSeries: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
}

export interface AdminManagerStore {
  id: string;
  name: string;
  slug: string;
  status: StoreStatus;
}

export interface AdminManagerItem {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string | null;
  isActive: boolean;
  storeId: string | null;
  store: AdminManagerStore | null;
}

export type TransactionStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUND_PENDING"
  | "REFUNDED";

export interface AdminTransactionItem {
  id: string;
  transactionId: string;
  checkoutGroupId: string;
  orderNumber: string;
  orderNumbers: string[];
  isMultiStore: boolean;
  customer: {
    id: string;
    name: string | null;
    email: string | null;
  };
  amount: number;
  currency: string;
  method: string | null;
  paymentStatus: TransactionStatus;
  source: "payment" | "order";
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}
