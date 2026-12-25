import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const wishlistItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product is required"],
    },
  },
  { _id: false },
);

const wishlistSchema = new Schema(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: [true, "Customer is required"],
      unique: true,
    },
    items: {
      type: [wishlistItemSchema],
      default: [],
    },
  },
  { timestamps: true },
);

export type WishlistItem = InferSchemaType<typeof wishlistItemSchema>;
export type Wishlist = InferSchemaType<typeof wishlistSchema>;
export type WishlistDocument = HydratedDocument<Wishlist>;

export const WishlistModel = model("Wishlist", wishlistSchema);
