import type {
  OrderPaymentStatus,
  OrderStatus,
  PaginationMeta,
} from "./manager-types";

export interface CustomerOrderStore {
  id: string;
  name: string;
  slug: string;
}

export interface CustomerRecentOrder {
  id: string;
  orderNumber: string;
  store: CustomerOrderStore;
  itemCount: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  createdAt: string;
}

export interface CustomerDashboard {
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
  };
  recentOrders: CustomerRecentOrder[];
}

export interface CustomerOrderItem {
  productId: string;
  productNameSnapshot: string;
  imageUrlSnapshot: string;
  unitSnapshot: string;
  unitPrice: number;
  discountPercent: number;
  quantity: number;
  lineTotal: number;
}

export interface CustomerOrder {
  id: string;
  _id: string;
  orderNumber: string;
  checkoutGroupId: string;
  store: CustomerOrderStore;
  items: CustomerOrderItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  deliveryInfo: {
    name: string;
    phone: string;
    address: string;
    note?: string | null;
  };
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrdersResponse {
  items: CustomerOrder[];
  meta: PaginationMeta;
}

export interface CheckoutOrderSummary {
  id: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  itemCount?: number;
}

export interface CheckoutPaymentSummary {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  paidAt?: string | null;
  failureReason?: string | null;
}

export interface CheckoutResponse {
  checkoutGroup: {
    id: string;
    status: string;
    paymentMethod: string;
    deliveryFee: number;
    grandTotal: number;
    currency: string;
    deliveryInfo: {
      name: string;
      phone: string;
      address: string;
      note?: string | null;
    };
    createdAt?: string;
  };
  orders: CheckoutOrderSummary[];
  payment: CheckoutPaymentSummary | null;
  checkoutUrl?: string | null;
}
