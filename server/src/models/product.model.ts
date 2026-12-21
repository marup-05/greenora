import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      minlength: [2, "Product name must be at least 2 characters"],
      maxlength: [140, "Product name must be at most 140 characters"],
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
      required: [true, "Product description is required"],
      trim: true,
      maxlength: [2000, "Description must be at most 2000 characters"],
    },
    tags: {
      type: [String],
      default: [],
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: [true, "Product category is required"],
      index: true,
    },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: "Store",
      required: [true, "Product store is required"],
      index: true,
    },
    imageUrl: {
      type: String,
      required: [true, "Product image URL is required"],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, "Product price is required"],
      min: [0.01, "Price must be greater than 0"],
      max: [10000000, "Price is too large"],
    },
    discountPercent: {
      type: Number,
      default: 0,
      min: [0, "Discount cannot be negative"],
      max: [90, "Discount cannot exceed 90%"],
    },
    effectivePrice: {
      type: Number,
      required: true,
      min: [0, "Effective price cannot be negative"],
    },
    unit: {
      type: String,
      required: [true, "Product unit is required"],
      trim: true,
      maxlength: [30, "Unit must be at most 30 characters"],
    },
    stock: {
      type: Number,
      required: [true, "Stock quantity is required"],
      min: [0, "Stock cannot be negative"],
      default: 0,
      validate: {
        validator: (value: number) => Number.isInteger(value),
        message: "Stock must be a whole number",
      },
    },
    lowStockThreshold: {
      type: Number,
      default: 5,
      min: [0, "Low stock threshold cannot be negative"],
      validate: {
        validator: (value: number) => Number.isInteger(value),
        message: "Low stock threshold must be a whole number",
      },
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true },
);

productSchema.pre("validate", function computeEffectivePrice() {
  const basePrice = typeof this.price === "number" ? this.price : 0;
  const discount =
    typeof this.discountPercent === "number" ? this.discountPercent : 0;

  this.effectivePrice = roundCurrency(basePrice * (1 - discount / 100));
});

productSchema.index({ isActive: 1, categoryId: 1, effectivePrice: 1 });
productSchema.index({ isActive: 1, storeId: 1, createdAt: -1 });
productSchema.index({ isActive: 1, stock: 1 });
productSchema.index({ name: "text", description: "text", tags: "text" });

export type Product = InferSchemaType<typeof productSchema>;
export type ProductDocument = HydratedDocument<Product>;

export const ProductModel = model("Product", productSchema);
