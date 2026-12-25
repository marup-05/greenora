import type { PaginationMeta } from "./manager-types";

export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface ProductReview {
  id: string;
  productId: string;
  rating: number;
  comment: string;
  customer: {
    name: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface OwnProductReview {
  id: string;
  productId: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewSummary {
  averageRating: number;
  totalReviews: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export interface ProductReviewListResult {
  items: ProductReview[];
  summary: ReviewSummary;
  meta: PaginationMeta;
}

export interface ProductReviewEligibility {
  hasPurchased: boolean;
  canReview: boolean;
}

export interface MyProductReviewResult {
  review: OwnProductReview | null;
  eligibility: ProductReviewEligibility;
}

export interface AdminReviewItem {
  id: string;
  productId: string;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
  } | null;
  customer: {
    id: string;
    name: string | null;
    email: string | null;
  };
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
