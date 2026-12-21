import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

export const STORE_STATUSES = ["PENDING", "ACTIVE", "INACTIVE"] as const;
export type StoreStatus = (typeof STORE_STATUSES)[number];

const storeSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Store name is required"],
      trim: true,
      minlength: [2, "Store name must be at least 2 characters"],
      maxlength: [100, "Store name must be at most 100 characters"],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description must be at most 1000 characters"],
      default: "",
    },
    address: {
      type: String,
      required: [true, "Store address is required"],
      trim: true,
      maxlength: [250, "Address must be at most 250 characters"],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, "Phone must be at most 30 characters"],
      default: null,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: null,
    },
    managerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: STORE_STATUSES,
        message: "Invalid store status",
      },
      default: "ACTIVE",
      index: true,
    },
  },
  { timestamps: true },
);

storeSchema.index({ managerId: 1 }, { sparse: true });

export type Store = InferSchemaType<typeof storeSchema>;
export type StoreDocument = HydratedDocument<Store>;

export const StoreModel = model("Store", storeSchema);
