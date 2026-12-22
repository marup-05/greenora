import crypto from "node:crypto";
import Stripe from "stripe";
import { Types } from "mongoose";
import { env } from "../../config/env.js";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { CartModel } from "../../models/cart.model.js";
import { CheckoutGroupModel } from "../../models/checkout-group.model.js";
import { OrderModel } from "../../models/order.model.js";
import { PaymentModel } from "../../models/payment.model.js";
import { ProductModel } from "../../models/product.model.js";
import { StoreModel } from "../../models/store.model.js";
import { TransactionModel } from "../../models/transaction.model.js";
import { AppError } from "../../utils/app-error.js";
import type { CreateCheckoutInput } from "./checkout.validation.js";

const DEFAULT_CURRENCY = "BDT";

function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function generateOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `GRN-${date}-${suffix}`;
}

function generateTransactionId(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `GRN-TXN-${date}-${suffix}`;
}

let stripeClient: Stripe | null = null;

function getStripeClient(): Stripe {
  if (!env.stripeSecretKey) {
    throw new AppError(
      503,
      "STRIPE_NOT_CONFIGURED",
      "Stripe payments are not configured on this server yet. Please set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.",
    );
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}

async function restoreItemsStock(
  reservations: Array<{ productId: Types.ObjectId; quantity: number }>,
): Promise<void> {
  for (const item of reservations) {
    await ProductModel.updateOne(
      { _id: item.productId },
      { $inc: { stock: item.quantity } },
    );
  }
}

export async function createCheckout(
  user: AuthenticatedUser,
  input: CreateCheckoutInput,
) {
  // Validate Stripe is configured BEFORE reserving stock or writing orders.
  const stripe = getStripeClient();

  const customerId = new Types.ObjectId(user.id);

  // Deduplicate requested items by productId (sum quantities).
  const qtyByProductId = new Map<string, number>();
  for (const item of input.items) {
    const prev = qtyByProductId.get(item.productId) ?? 0;
    const next = prev + item.quantity;
    if (next > 99) {
      throw new AppError(
        400,
        "QUANTITY_LIMIT_EXCEEDED",
        "Maximum quantity per product is 99.",
      );
    }
    qtyByProductId.set(item.productId, next);
  }

  const productObjectIds = Array.from(qtyByProductId.keys()).map(
    (id) => new Types.ObjectId(id),
  );

  // Load authoritative products & stores strictly from MongoDB `greenora`.
  const products = await ProductModel.find({
    _id: { $in: productObjectIds },
    isActive: true,
  }).lean();

  if (products.length !== productObjectIds.length) {
    throw new AppError(
      400,
      "PRODUCT_UNAVAILABLE",
      "One or more products in your cart are no longer available.",
    );
  }

  const storeObjectIds = Array.from(
    new Set(products.map((p) => p.storeId.toString())),
  ).map((id) => new Types.ObjectId(id));

  const stores = await StoreModel.find({
    _id: { $in: storeObjectIds },
    status: "ACTIVE",
  })
    .select({ name: 1, slug: 1 })
    .lean();

  const storeMap = new Map(stores.map((s) => [s._id.toString(), s]));
  if (storeMap.size !== storeObjectIds.length) {
    throw new AppError(
      400,
      "STORE_UNAVAILABLE",
      "One or more stores in your cart are currently unavailable.",
    );
  }

  // Group items by storeId and compute ALL prices server-side.
  interface PreparedOrderItem {
    productId: Types.ObjectId;
    productNameSnapshot: string;
    imageUrlSnapshot: string;
    unitSnapshot: string;
    unitPrice: number;
    discountPercent: number;
    quantity: number;
    lineTotal: number;
  }

  const itemsByStore = new Map<
    string,
    {
      storeId: Types.ObjectId;
      storeName: string;
      items: PreparedOrderItem[];
      subtotal: number;
      discountTotal: number;
      total: number;
    }
  >();

  const reservations: Array<{ productId: Types.ObjectId; quantity: number }> = [];

  for (const product of products) {
    const prodIdStr = product._id.toString();
    const quantity = qtyByProductId.get(prodIdStr) ?? 0;

    if (quantity <= 0 || product.stock < quantity) {
      throw new AppError(
        409,
        "INSUFFICIENT_STOCK",
        `Insufficient stock for "${product.name}". Available: ${product.stock}.`,
      );
    }

    const basePrice = roundCurrency(product.price);
    const discountPercent = Math.min(90, Math.max(0, product.discountPercent ?? 0));
    const effectiveUnitPrice = roundCurrency(
      basePrice * (1 - discountPercent / 100),
    );
    const regularLine = roundCurrency(basePrice * quantity);
    const lineTotal = roundCurrency(effectiveUnitPrice * quantity);
    const lineDiscount = roundCurrency(Math.max(0, regularLine - lineTotal));

    const storeIdStr = product.storeId.toString();
    const store = storeMap.get(storeIdStr)!;
    const group = itemsByStore.get(storeIdStr) ?? {
      storeId: product.storeId,
      storeName: store.name,
      items: [],
      subtotal: 0,
      discountTotal: 0,
      total: 0,
    };

    group.items.push({
      productId: product._id,
      productNameSnapshot: product.name,
      imageUrlSnapshot: product.imageUrl,
      unitSnapshot: product.unit,
      unitPrice: basePrice,
      discountPercent,
      quantity,
      lineTotal,
    });
    group.subtotal = roundCurrency(group.subtotal + regularLine);
    group.discountTotal = roundCurrency(group.discountTotal + lineDiscount);
    group.total = roundCurrency(group.total + lineTotal);

    itemsByStore.set(storeIdStr, group);
  }

  // Reserve stock atomically per product, rolling back if any fails.
  try {
    for (const group of itemsByStore.values()) {
      for (const item of group.items) {
        const reserved = await ProductModel.findOneAndUpdate(
          {
            _id: item.productId,
            isActive: true,
            stock: { $gte: item.quantity },
          },
          { $inc: { stock: -item.quantity } },
          { new: true },
        ).lean();

        if (!reserved) {
          throw new AppError(
            409,
            "INSUFFICIENT_STOCK",
            `Insufficient stock for "${item.productNameSnapshot}". Please refresh your cart.`,
          );
        }

        reservations.push({
          productId: item.productId,
          quantity: item.quantity,
        });
      }
    }
  } catch (error) {
    await restoreItemsStock(reservations);
    throw error;
  }

  const deliveryFee = 0;
  const grandTotal = roundCurrency(
    Array.from(itemsByStore.values()).reduce((sum, g) => sum + g.total, 0) +
      deliveryFee,
  );

  const deliveryInfo = {
    name: input.deliveryInfo.name,
    phone: input.deliveryInfo.phone,
    address: input.deliveryInfo.address,
    note: input.deliveryInfo.note?.trim() || null,
  };

  let checkoutGroupId: Types.ObjectId | null = null;
  let paymentId: Types.ObjectId | null = null;
  const createdOrderIds: Types.ObjectId[] = [];

  try {
    const checkoutGroup = await CheckoutGroupModel.create({
      customerId,
      orderIds: [],
      paymentMethod: "STRIPE",
      paymentId: null,
      status: "PENDING",
      deliveryFee,
      grandTotal,
      currency: DEFAULT_CURRENCY,
      deliveryInfo,
    });
    checkoutGroupId = checkoutGroup._id;

    const createdOrders = [];
    for (const group of itemsByStore.values()) {
      const order = await OrderModel.create({
        orderNumber: generateOrderNumber(),
        checkoutGroupId: checkoutGroup._id,
        customerId,
        storeId: group.storeId,
        items: group.items,
        subtotal: group.subtotal,
        discountTotal: group.discountTotal,
        total: group.total,
        orderStatus: "PENDING",
        paymentStatus: "PENDING",
        deliveryInfo,
      });
      createdOrderIds.push(order._id);
      createdOrders.push({
        id: order._id.toString(),
        orderNumber: order.orderNumber,
        storeId: group.storeId.toString(),
        storeName: group.storeName,
        total: order.total,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
      });
    }

    const transactionId = generateTransactionId();
    const payment = await PaymentModel.create({
      checkoutGroupId: checkoutGroup._id,
      customerId,
      method: "STRIPE",
      transactionId,
      amount: grandTotal,
      currency: DEFAULT_CURRENCY,
      status: "PENDING",
    });
    paymentId = payment._id;

    await CheckoutGroupModel.updateOne(
      { _id: checkoutGroup._id },
      { $set: { orderIds: createdOrderIds, paymentId: payment._id } },
    );

    await TransactionModel.create({
      paymentId: payment._id,
      checkoutGroupId: checkoutGroup._id,
      customerId,
      transactionId,
      method: "STRIPE",
      type: "PAYMENT",
      stripeObjectId: null,
      amount: grandTotal,
      status: "PENDING",
    });

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
      Array.from(itemsByStore.values()).map((group) => ({
        price_data: {
          currency: DEFAULT_CURRENCY.toLowerCase(),
          unit_amount: Math.round(group.total * 100),
          product_data: {
            name: `Greenora Order — ${group.storeName}`,
            description: `${group.items.length} item${group.items.length === 1 ? "" : "s"}`,
          },
        },
        quantity: 1,
      }));

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: checkoutGroup._id.toString(),
      customer_email: user.email,
      metadata: {
        checkoutGroupId: checkoutGroup._id.toString(),
        customerId: user.id,
        paymentId: payment._id.toString(),
        transactionId,
      },
      line_items: lineItems,
      success_url: `${env.clientUrl}/checkout/success?groupId=${checkoutGroup._id.toString()}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.clientUrl}/checkout/cancelled?groupId=${checkoutGroup._id.toString()}`,
    });

    const sessionExpiresAt = session.expires_at
      ? new Date(session.expires_at * 1000)
      : null;

    await PaymentModel.updateOne(
      { _id: payment._id },
      {
        $set: {
          stripeCheckoutSessionId: session.id,
          sessionExpiresAt,
        },
      },
    );

    return {
      checkoutGroup: {
        id: checkoutGroup._id.toString(),
        status: checkoutGroup.status,
        paymentMethod: checkoutGroup.paymentMethod,
        deliveryFee: checkoutGroup.deliveryFee,
        grandTotal: checkoutGroup.grandTotal,
        currency: checkoutGroup.currency,
        deliveryInfo: checkoutGroup.deliveryInfo,
      },
      orders: createdOrders,
      payment: {
        id: payment._id.toString(),
        transactionId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        method: payment.method,
      },
      checkoutUrl: session.url,
    };
  } catch (error) {
    // Roll back created records & reserved stock if Stripe session creation fails.
    await restoreItemsStock(reservations);
    if (createdOrderIds.length > 0) {
      await OrderModel.deleteMany({ _id: { $in: createdOrderIds } });
    }
    if (paymentId) {
      await TransactionModel.deleteMany({ paymentId });
      await PaymentModel.deleteOne({ _id: paymentId });
    }
    if (checkoutGroupId) {
      await CheckoutGroupModel.deleteOne({ _id: checkoutGroupId });
    }
    throw error;
  }
}

export async function getCheckoutGroupForCustomer(
  user: AuthenticatedUser,
  groupId: string,
) {
  const customerId = new Types.ObjectId(user.id);
  const group = await CheckoutGroupModel.findOne({
    _id: new Types.ObjectId(groupId),
    customerId,
  })
    .select("-__v")
    .lean();

  if (!group) {
    throw new AppError(404, "CHECKOUT_NOT_FOUND", "Checkout not found");
  }

  const [orders, payment] = await Promise.all([
    OrderModel.find({ checkoutGroupId: group._id })
      .select("-__v")
      .sort({ createdAt: 1 })
      .lean(),
    PaymentModel.findOne({ checkoutGroupId: group._id })
      .select("-__v -stripeCheckoutSessionId")
      .lean(),
  ]);

  const storeIds = Array.from(
    new Set(orders.map((o) => o.storeId.toString())),
  ).map((id) => new Types.ObjectId(id));
  const stores = await StoreModel.find({ _id: { $in: storeIds } })
    .select({ name: 1, slug: 1 })
    .lean();
  const storeMap = new Map(stores.map((s) => [s._id.toString(), s]));

  return {
    checkoutGroup: {
      id: group._id.toString(),
      status: group.status,
      paymentMethod: group.paymentMethod,
      deliveryFee: group.deliveryFee,
      grandTotal: group.grandTotal,
      currency: group.currency,
      deliveryInfo: group.deliveryInfo,
      createdAt: group.createdAt.toISOString(),
    },
    orders: orders.map((order) => {
      const store = storeMap.get(order.storeId.toString());
      return {
        id: order._id.toString(),
        orderNumber: order.orderNumber,
        storeId: order.storeId.toString(),
        storeName: store?.name ?? "Store",
        total: order.total,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        itemCount: order.items.length,
      };
    }),
    payment: payment
      ? {
          id: payment._id.toString(),
          transactionId: payment.transactionId,
          amount: payment.amount,
          currency: payment.currency,
          method: payment.method,
          status: payment.status,
          paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
          failureReason: payment.failureReason ?? null,
        }
      : null,
  };
}

export async function createOrReuseStripeSession(
  user: AuthenticatedUser,
  checkoutGroupId: string,
) {
  const stripe = getStripeClient();
  const customerId = new Types.ObjectId(user.id);

  const group = await CheckoutGroupModel.findOne({
    _id: new Types.ObjectId(checkoutGroupId),
    customerId,
  }).lean();

  if (!group) {
    throw new AppError(404, "CHECKOUT_NOT_FOUND", "Checkout not found");
  }

  if (group.paymentMethod !== "STRIPE" || group.status !== "PENDING") {
    throw new AppError(
      400,
      "CHECKOUT_NOT_PAYABLE",
      "This checkout is not eligible for Stripe payment.",
    );
  }

  const payment = await PaymentModel.findOne({ checkoutGroupId: group._id })
    .select("+stripeCheckoutSessionId")
    .lean();

  if (!payment || payment.status !== "PENDING") {
    throw new AppError(
      400,
      "PAYMENT_NOT_PENDING",
      "Payment is no longer pending.",
    );
  }

  if (
    payment.stripeCheckoutSessionId &&
    payment.sessionExpiresAt &&
    payment.sessionExpiresAt.getTime() > Date.now() + 60_000
  ) {
    const existing = await stripe.checkout.sessions.retrieve(
      payment.stripeCheckoutSessionId,
    );
    if (existing.status === "open" && existing.url) {
      return {
        checkoutUrl: existing.url,
        sessionId: existing.id,
        expiresAt: payment.sessionExpiresAt.toISOString(),
      };
    }
  }

  const orders = await OrderModel.find({ checkoutGroupId: group._id }).lean();
  const storeIds = Array.from(
    new Set(orders.map((o) => o.storeId.toString())),
  ).map((id) => new Types.ObjectId(id));
  const stores = await StoreModel.find({ _id: { $in: storeIds } })
    .select({ name: 1 })
    .lean();
  const storeMap = new Map(stores.map((s) => [s._id.toString(), s.name]));

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = orders.map(
    (order) => ({
      price_data: {
        currency: group.currency.toLowerCase(),
        unit_amount: Math.round(order.total * 100),
        product_data: {
          name: `Greenora Order — ${storeMap.get(order.storeId.toString()) ?? "Store"}`,
          description: `${order.items.length} item${order.items.length === 1 ? "" : "s"}`,
        },
      },
      quantity: 1,
    }),
  );

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: group._id.toString(),
    customer_email: user.email,
    metadata: {
      checkoutGroupId: group._id.toString(),
      customerId: user.id,
      paymentId: payment._id.toString(),
      transactionId: payment.transactionId,
    },
    line_items: lineItems,
    success_url: `${env.clientUrl}/checkout/success?groupId=${group._id.toString()}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}/checkout/cancelled?groupId=${group._id.toString()}`,
  });

  const expiresAt = session.expires_at
    ? new Date(session.expires_at * 1000)
    : null;

  await PaymentModel.updateOne(
    { _id: payment._id },
    { $set: { stripeCheckoutSessionId: session.id, sessionExpiresAt: expiresAt } },
  );

  return {
    checkoutUrl: session.url,
    sessionId: session.id,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  };
}

async function failOrCancelCheckoutGroup(
  checkoutGroupId: Types.ObjectId,
  paymentTargetStatus: "FAILED" | "CANCELLED" | "EXPIRED",
  orderPaymentStatus: "FAILED" | "CANCELLED",
  failureReason: string,
  stripeEventId: string | null = null,
  stripeObjectId: string | null = null,
) {
  const payment = await PaymentModel.findOneAndUpdate(
    { checkoutGroupId, status: "PENDING" },
    {
      $set: {
        status: paymentTargetStatus,
        failureReason,
        ...(stripeEventId ? { stripeEventId } : {}),
      },
    },
    { new: true },
  ).lean();

  if (!payment) {
    return false;
  }

  await CheckoutGroupModel.updateOne(
    { _id: checkoutGroupId, status: "PENDING" },
    {
      $set: {
        status: paymentTargetStatus === "CANCELLED" ? "CANCELLED" : "FAILED",
      },
    },
  );

  const orders = await OrderModel.find({
    checkoutGroupId,
    orderStatus: "PENDING",
  }).lean();

  for (const order of orders) {
    const updated = await OrderModel.findOneAndUpdate(
      { _id: order._id, orderStatus: "PENDING" },
      {
        $set: {
          orderStatus: "CANCELLED",
          paymentStatus: orderPaymentStatus,
          cancelledAt: new Date(),
          cancelReason: failureReason,
        },
      },
    );

    if (updated) {
      await restoreItemsStock(
        order.items.map((item) => ({
          productId: new Types.ObjectId(item.productId.toString()),
          quantity: item.quantity,
        })),
      );
    }
  }

  await TransactionModel.create({
    paymentId: payment._id,
    checkoutGroupId,
    customerId: payment.customerId,
    transactionId: payment.transactionId,
    method: payment.method,
    type: "PAYMENT",
    stripeObjectId,
    amount: payment.amount,
    status: paymentTargetStatus,
  });

  return true;
}

export async function cancelPendingCheckoutForCustomer(
  user: AuthenticatedUser,
  groupId: string,
) {
  const customerId = new Types.ObjectId(user.id);
  const group = await CheckoutGroupModel.findOne({
    _id: new Types.ObjectId(groupId),
    customerId,
  }).lean();

  if (!group) {
    throw new AppError(404, "CHECKOUT_NOT_FOUND", "Checkout not found");
  }

  await failOrCancelCheckoutGroup(
    group._id,
    "CANCELLED",
    "CANCELLED",
    "Checkout cancelled by customer",
  );

  return getCheckoutGroupForCustomer(user, groupId);
}

export async function handleStripeWebhookEvent(
  rawBody: Buffer,
  signature: string | undefined,
) {
  if (!env.stripeWebhookSecret) {
    throw new AppError(
      503,
      "STRIPE_WEBHOOK_NOT_CONFIGURED",
      "Stripe webhook secret is not configured.",
    );
  }
  if (!signature) {
    throw new AppError(
      400,
      "MISSING_STRIPE_SIGNATURE",
      "Missing Stripe-Signature header.",
    );
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.stripeWebhookSecret,
    );
  } catch {
    throw new AppError(
      400,
      "INVALID_STRIPE_SIGNATURE",
      "Invalid Stripe webhook signature.",
    );
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const isPaid =
      event.type === "checkout.session.async_payment_succeeded" ||
      session.payment_status === "paid";

    if (!isPaid) {
      return { received: true, handled: "awaiting_async_payment" };
    }

    const groupIdStr =
      session.metadata?.checkoutGroupId || session.client_reference_id;
    if (!groupIdStr || !Types.ObjectId.isValid(groupIdStr)) {
      return { received: true, handled: "missing_group_id" };
    }

    const checkoutGroupId = new Types.ObjectId(groupIdStr);
    const payment = await PaymentModel.findOne({ checkoutGroupId }).lean();
    if (!payment || payment.status !== "PENDING") {
      return { received: true, handled: "already_processed" };
    }

    const expectedAmount = Math.round(payment.amount * 100);
    if (
      typeof session.amount_total !== "number" ||
      session.amount_total !== expectedAmount
    ) {
      return { received: true, handled: "amount_mismatch" };
    }

    if (
      typeof session.currency !== "string" ||
      session.currency.toLowerCase() !== payment.currency.toLowerCase()
    ) {
      return { received: true, handled: "currency_mismatch" };
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;

    const updatedPayment = await PaymentModel.findOneAndUpdate(
      { _id: payment._id, status: "PENDING" },
      {
        $set: {
          status: "PAID",
          paidAt: new Date(),
          stripeEventId: event.id,
          ...(paymentIntentId
            ? { stripePaymentIntentId: paymentIntentId }
            : {}),
        },
      },
      { new: true },
    ).lean();

    if (!updatedPayment) {
      return { received: true, handled: "already_processed" };
    }

    await CheckoutGroupModel.updateOne(
      { _id: checkoutGroupId },
      { $set: { status: "CONFIRMED" } },
    );

    await OrderModel.updateMany(
      { checkoutGroupId },
      { $set: { paymentStatus: "PAID" } },
    );

    await TransactionModel.create({
      paymentId: payment._id,
      checkoutGroupId,
      customerId: payment.customerId,
      transactionId: payment.transactionId,
      method: "STRIPE",
      type: "PAYMENT",
      stripeObjectId: paymentIntentId ?? session.id,
      amount: payment.amount,
      status: "PAID",
    });

    await CartModel.updateOne(
      { customerId: payment.customerId },
      { $set: { items: [] } },
    );

    return { received: true, handled: "paid" };
  }

  if (event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const groupIdStr =
      session.metadata?.checkoutGroupId || session.client_reference_id;
    if (groupIdStr && Types.ObjectId.isValid(groupIdStr)) {
      await failOrCancelCheckoutGroup(
        new Types.ObjectId(groupIdStr),
        "FAILED",
        "FAILED",
        "ASYNC_PAYMENT_FAILED",
        event.id,
        session.id,
      );
    }
    return { received: true, handled: "failed" };
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const groupIdStr =
      session.metadata?.checkoutGroupId || session.client_reference_id;
    if (groupIdStr && Types.ObjectId.isValid(groupIdStr)) {
      await failOrCancelCheckoutGroup(
        new Types.ObjectId(groupIdStr),
        "EXPIRED",
        "CANCELLED",
        "SESSION_EXPIRED",
        event.id,
        session.id,
      );
    }
    return { received: true, handled: "expired" };
  }

  return { received: true, handled: "ignored" };
}
