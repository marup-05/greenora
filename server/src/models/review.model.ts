import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

export const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

const reviewSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product is required"],
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: [true, "Customer is required"],
    },
    rating: {
      type: Number,
      required: [true, "Rating is required"],
      min: [1, "Rating must be at least 1"],
      max: [5, "Rating cannot exceed 5"],
      validate: {
        validator: (value: number) => Number.isInteger(value),
        message: "Rating must be a whole number",
      },
    },
    comment: {
      type: String,
      required: [true, "Review comment is required"],
      trim: true,
      minlength: [3, "Review must be at least 3 characters"],
      maxlength: [1000, "Review must be at most 1000 characters"],
    },
    status: {
      type: String,
      enum: {
        values: REVIEW_STATUSES,
        message: "Invalid review status",
      },
      default: "PENDING",
    },
    moderatedBy: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    moderatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// One review per customer per product.
reviewSchema.index({ productId: 1, customerId: 1 }, { unique: true });
reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });
reviewSchema.index({ customerId: 1, createdAt: -1 });

export type Review = InferSchemaType<typeof reviewSchema>;
export type ReviewDocument = HydratedDocument<Review>;

export const ReviewModel = model("Review", reviewSchema);
