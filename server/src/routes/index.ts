import { Router } from "express";
import { authStatusRouter } from "../modules/auth/auth.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { aiRouter } from "../modules/ai/ai.routes.js";
import { uploadsRouter } from "../modules/uploads/uploads.routes.js";
import { categoriesRouter, adminCategoriesRouter } from "../modules/categories/category.routes.js";
import { productsRouter, adminProductsRouter, managerProductsRouter } from "../modules/products/product.routes.js";
import { adminUsersRouter } from "../modules/users/user.routes.js";
import { adminTransactionsRouter } from "../modules/transactions/transaction.routes.js";
import { dashboardsRouter } from "../modules/dashboards/dashboard.routes.js";
import {
  customerOrdersRouter,
  managerOrdersRouter,
} from "../modules/orders/order.routes.js";
import { cartRouter } from "../modules/cart/cart.routes.js";
import { wishlistRouter } from "../modules/wishlist/wishlist.routes.js";
import {
  adminReviewsRouter,
  productReviewsRouter,
} from "../modules/reviews/review.routes.js";
import {
  checkoutsRouter,
  paymentsRouter,
} from "../modules/checkouts/checkout.routes.js";
import { managerProfileRouter } from "../modules/profile/manager-profile.routes.js";
import { profileRouter } from "../modules/profile/profile.routes.js";
import {
  storesRouter,
  adminStoresRouter,
  managerStoreRouter,
} from "../modules/stores/store.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/uploads", uploadsRouter);
apiRouter.use("/stores", storesRouter);
apiRouter.use("/manager/store", managerStoreRouter);
apiRouter.use("/profile", profileRouter);
apiRouter.use("/manager/profile", managerProfileRouter);
apiRouter.use("/manager/products", managerProductsRouter);
apiRouter.use("/manager/orders", managerOrdersRouter);
apiRouter.use("/dashboards", dashboardsRouter);
apiRouter.use("/admin/stores", adminStoresRouter);
apiRouter.use("/categories", categoriesRouter);
apiRouter.use("/admin/categories", adminCategoriesRouter);
apiRouter.use("/products/:productId/reviews", productReviewsRouter);
apiRouter.use("/products", productsRouter);
apiRouter.use("/admin/products", adminProductsRouter);
apiRouter.use("/admin/reviews", adminReviewsRouter);
apiRouter.use("/admin/users", adminUsersRouter);
apiRouter.use("/admin/transactions", adminTransactionsRouter);
apiRouter.use("/orders", customerOrdersRouter);
apiRouter.use("/cart", cartRouter);
apiRouter.use("/wishlist", wishlistRouter);
apiRouter.use("/checkouts", checkoutsRouter);
apiRouter.use("/payments", paymentsRouter);
apiRouter.use("/", authStatusRouter);
