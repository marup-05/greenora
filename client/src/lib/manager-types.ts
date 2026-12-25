export type UserRole = "CUSTOMER" | "MANAGER" | "ADMIN";

export interface ManagerProfileUser {
  id: string;
  name: string;
  email: string;
  image: string | null;                        
  role: UserRole;                     
  isActive: boolean;                         
  storeId: string | null;
}

export interface ManagerStoreSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string | null;
  imageUrl: string | null;
  status: StoreStatus;
}                          

export interface ManagerProfileResponse {
  user: ManagerProfileUser;
  store: ManagerStoreSummary | null;
}                       

export type StoreStatus = "PENDING" | "ACTIVE" | "INACTIVE";
export type DashboardDays = 7 | 30 | 90;

export interface Store {
  _id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string | null;
  imageUrl: string | null;
  managerId: string | null;
  status: StoreStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

export interface Product {
  _id: string;
  name: string;
  slug: string;
  description: string;
  tags: string[];
  categoryId: string | Category;
  storeId: string | Store;
  imageUrl: string;
  price: number;
  discountPercent: number;
  effectivePrice: number;
  unit: string;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  category?: Category | null;
  store?: Store | null;
  averageRating?: number;
  reviewCount?: number;
}

export interface PaginationMeta {
  currentPage: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta & { totalProducts?: number };
}

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export type OrderPaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "REFUND_PENDING"
  | "REFUNDED";

export interface OrderItem {
  productId: string;
  productNameSnapshot: string;
  imageUrlSnapshot: string;
  unitSnapshot: string;
  unitPrice: number;
  discountPercent: number;
  quantity: number;
  lineTotal: number;
}

export interface DeliveryInfo {
  name: string;
  phone: string;
  address: string;
  note?: string | null;
}

export interface Order {
  _id: string;
  orderNumber: string;
  checkoutGroupId: string;
  customerId: string;
  storeId: string;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  deliveryInfo: DeliveryInfo;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardOrder {
  orderId: string;
  orderNumber: string;
  customerId: string;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  deliveryInfo: DeliveryInfo;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardTopProduct {
  productId: string;
  name: string;
  imageUrl: string;
  unit: string;
  quantitySold: number;
  revenue: number;
  orderCount: number;
}

export interface DashboardInventoryProduct {
  productId: string;
  name: string;
  imageUrl: string;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  effectivePrice: number;
  isActive: boolean;
}

export interface ManagerDashboard {
  range: {
    days: DashboardDays;
    from: string;
    to: string;
  };
  store: {
    id: string;
    name: string;
    slug: string;
    status: StoreStatus;
  };
  kpis: {
    totalProducts: number;
    activeProducts: number;
    inactiveProducts: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalStockUnits: number;
    inventoryValue: number;
    totalOrders: number;
    pendingOrders: number;
    ordersByStatus: Record<OrderStatus, number>;
    paymentsByStatus: Record<
      OrderPaymentStatus,
      { count: number; amount: number }
    >;
    ordersInRange: number;
    pendingOrdersInRange: number;
    storeRevenue: number;
    paidOrders: number;
    paidUnits: number;
    lifetimeRevenue: number;
    totalPaidOrders: number;
  };
  revenueSeries: Array<{ date: string; revenue: number; orders: number }>;
  topProducts: DashboardTopProduct[];
  recentOrders: DashboardOrder[];
  lowStockProducts: DashboardInventoryProduct[];
  outOfStockProducts: DashboardInventoryProduct[];
}
